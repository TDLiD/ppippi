// 내 위치(격자)를 서버에 올리는 로직. "정확한 좌표는 절대 전송하지 않는다" — geohash 6자리(≈1.2×0.6km)만 전송.
//
// 업로드 조건(쓰기 비용/배터리 절약):
//  - 프로필 카드가 바뀌었을 때
//  - 격자가 바뀌었고 마지막 업로드 후 MIN_INTERVAL 이 지났을 때
//  - 가만히 있어도 HEARTBEAT 주기마다 1회 (생존 신호)
//  - 탭이 숨겨져 있으면 업로드하지 않음 → 서버의 t 가 낡아지고, 다른 사용자 화면에서는 STALE_MS 후 사라짐
// 연결이 끊기면 서버가 onDisconnect 로 위치 노드를 자동 삭제한다.

import { GEO, PRESENCE, COUNTRY_LIMITS } from '../config/constants.js';
import { validCountry } from '../utils/country.js';
import { encode } from '../utils/geohash.js';

export function createPresence({ backend, store }) {
  let running = false;
  let lastG = null;
  let lastAt = 0;
  let lastCard = '';
  let busy = Promise.resolve();
  let retry = null;
  let hb = null;
  let onSig = ''; // 국가별 접속자 게시 상태(위치와 독립)
  let onAt = 0;
  let onBusy = Promise.resolve();
  const unsubs = [];
  let healAt = 0;

  function cardOf(profile) {
    const card = { n: profile.n, e: profile.e, b: profile.b || '', i: profile.i || '' };
    if (validCountry(profile.cc)) card.cc = profile.cc;
    if (profile.gd === 'm' || profile.gd === 'f') card.gd = profile.gd;
    if (profile.q) card.q = profile.q;
    if (profile.m) card.m = profile.m;
    if (profile.l) card.l = profile.l;
    if (profile.w) card.w = profile.w; // v6.2.0 배우고 싶은 언어
    if (profile.r) card.r = profile.r; // v6.2.0 그 시절 카드
    if (profile.pv === true) card.pv = true; // 전화 인증 배지(규칙이 auth.token.phone_number 로 검증)
    if (profile.s && typeof profile.sx === 'number' && profile.sx > Date.now()) { card.s = profile.s; card.sx = profile.sx; } // 만료된 상태는 올리지 않음
    return card;
  }

  /** 국가별 접속자 게시: GPS/위치 권한과 무관. 보이는 상태 + 국가 설정이 있을 때만, 하트비트로 생존 표시 */
  async function syncOnline(force = false) {
    const s = store.get();
    if (!running || !s.user || !s.profile) return;
    if (!s.visible || !validCountry(s.profile.cc)) { if (onSig) hideOnline(); return; }
    if (document.hidden && !force) return;
    const card = cardOf(s.profile);
    const sig = s.profile.cc + JSON.stringify(card);
    const now = Date.now();
    if (!(force || sig !== onSig || now - onAt >= COUNTRY_LIMITS.HEARTBEAT_MS)) return;
    onSig = sig; onAt = now;
    onBusy = onBusy.then(() => backend.publishOnline(s.user.uid, s.profile.cc, card)).catch((e) => {
      console.warn('[presence] online publish failed', e);
      onAt = 0;
    });
    await onBusy;
  }

  function hideOnline() {
    const uid = store.get().user?.uid;
    onSig = ''; onAt = 0;
    if (uid) backend.removeOnline(uid).catch((e) => console.warn('[presence] online remove failed', e));
  }

  // v6.0.2: 내 위치가 다른 사람에게 올라가고 있는지(그리고 안 올라가는 이유)를 화면에 보여 주려고 상태를 기록한다
  const pub = (st, err = '') => { const c = store.get().locPub; if (c && c.st === st && c.err === err && st !== 'ok') return; store.set({ locPub: { st, at: Date.now(), err } }); };
  async function sync(force = false) {
    syncOnline(force);
    const s = store.get();
    if (running && s.user && s.profile) { if (!s.visible) pub('ghost'); else if (!s.me) pub('nogps'); else if (s.me.source !== 'gps') pub('manual'); }
    if (!running || !s.me || !s.user || !s.profile || !s.visible) return;
    if (s.me.source !== 'gps') { if (lastG) hideLoc(); return; } // 수동 지역 선택은 '검색 중심'일 뿐, 내 실제 위치로 게시하지 않는다
    if (document.hidden && !force) return;

    const g = encode(s.me.lat, s.me.lng, GEO.STORE_PRECISION);
    const card = cardOf(s.profile);
    const sig = JSON.stringify(card);
    const now = Date.now();
    const cardChanged = sig !== lastCard;
    const moved = g !== lastG;
    const heartbeatDue = now - lastAt >= PRESENCE.HEARTBEAT_MS;
    const moveAllowed = moved && now - lastAt >= PRESENCE.MIN_INTERVAL_MS;

    if (!(force || cardChanged || heartbeatDue || moveAllowed)) {
      if (moved) { // 너무 일찍 움직임 → 허용 시점에 다시 시도
        clearTimeout(retry);
        retry = setTimeout(() => sync(), PRESENCE.MIN_INTERVAL_MS - (now - lastAt) + 50);
      }
      return;
    }
    lastG = g; lastAt = now; lastCard = sig;
    busy = busy.then(() => backend.publishLocation(s.user.uid, g, card)).then(() => pub('ok')).catch((e) => {
      console.warn('[presence] publish failed', e);
      pub('error', String(e?.code || e?.message || e).slice(0, 80));
      lastAt = 0; // 다음 기회에 재시도
    });
    await busy;
  }

  // v6.3.0: 내 노드가 서버에서 사라졌는데 나는 게시 중이라고 믿는 상태면(끊김 직후 옛 연결의 onDisconnect 가 늦게 실행된 경우) 하트비트를 기다리지 않고 바로 다시 올린다.
  // 방금 올린 직후(2초)·권한 오류로 거부될 때의 무한 재시도를 막기 위해 15초에 한 번만.
  function onSelf(kind, exists) {
    if (exists || !running || document.hidden) return;
    const now = Date.now();
    if (now - healAt < 15000) return;
    if (kind === 'online' ? (!onSig || now - onAt < 2000) : (!lastG || now - lastAt < 2000)) return;
    healAt = now;
    if (kind === 'online') { onAt = 0; onSig = ''; syncOnline(true); } else { lastAt = 0; lastCard = ''; sync(true); }
  }

  const onVisible = () => { if (!document.hidden) sync(true); }; // 숨겼다 돌아오면(백그라운드에선 하트비트가 멈춤) 즉시 다시 게시

  return {
    start() {
      if (running) return;
      running = true;
      unsubs.push(store.subscribe(['me', 'profile', 'visible'], (s, keys) => {
        if (keys.has('visible') && !s.visible) { hide(); return; }
        if (!s.me) { syncOnline(keys.has('visible')); return; } // 위치가 없어도 국가별 접속자는 게시
        sync(keys.has('visible')); // 다시 공개로 전환하면 즉시 업로드
      }));
      document.addEventListener('visibilitychange', onVisible);
      // 연결이 끊겼다 다시 붙으면 서버가 이미 내 노드를 지웠으므로 하트비트를 기다리지 않고 즉시 다시 게시한다
      if (typeof backend.onReconnect === 'function') unsubs.push(backend.onReconnect(() => { lastAt = 0; onAt = 0; lastCard = ''; onSig = ''; sync(true); }));
      hb = setInterval(() => sync(), 60 * 1000);
      const uid0 = store.get().user?.uid;
      if (uid0 && typeof backend.watchSelf === 'function') unsubs.push(backend.watchSelf(uid0, onSelf));
      sync();
    },
    stop() {
      running = false;
      clearTimeout(retry);
      clearInterval(hb);
      document.removeEventListener('visibilitychange', onVisible);
      unsubs.splice(0).forEach((u) => u());
      lastG = null; lastAt = 0; lastCard = ''; onSig = ''; onAt = 0;
    },
    hide,
  };

  function hide() { hideLoc(); hideOnline(); }

  function hideLoc() {
    const uid = store.get().user?.uid;
    lastG = null; lastAt = 0; lastCard = '';
    if (uid) backend.removeLocation(uid).catch((e) => console.warn('[presence] remove failed', e));
  }
}
