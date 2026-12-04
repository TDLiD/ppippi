// 내 위치(격자)를 서버에 올리는 로직. "정확한 좌표는 절대 전송하지 않는다" — geohash 6자리(≈1.2×0.6km)만 전송.
//
// 업로드 조건(쓰기 비용/배터리 절약):
//  - 프로필 카드가 바뀌었을 때
//  - 격자가 바뀌었고 마지막 업로드 후 MIN_INTERVAL 이 지났을 때
//  - 가만히 있어도 HEARTBEAT 주기마다 1회 (생존 신호)
//  - 탭이 숨겨져 있으면 업로드하지 않음 → 서버의 t 가 낡아지고, 다른 사용자 화면에서는 STALE_MS 후 사라짐
// 연결이 끊기면 서버가 onDisconnect 로 위치 노드를 자동 삭제한다.

import { GEO, PRESENCE } from '../config/constants.js';
import { encode } from '../utils/geohash.js';

export function createPresence({ backend, store }) {
  let running = false;
  let lastG = null;
  let lastAt = 0;
  let lastCard = '';
  let busy = Promise.resolve();
  let retry = null;
  let hb = null;
  const unsubs = [];

  function cardOf(profile) {
    const card = { n: profile.n, e: profile.e, b: profile.b || '', i: profile.i || '' };
    if (profile.l) card.l = profile.l;
    if (profile.s && typeof profile.sx === 'number' && profile.sx > Date.now()) { card.s = profile.s; card.sx = profile.sx; } // 만료된 상태는 올리지 않음
    return card;
  }

  async function sync(force = false) {
    const s = store.get();
    if (!running || !s.me || !s.user || !s.profile || !s.visible) return;
    if (s.me.source !== 'gps') { if (lastG) hide(); return; } // 수동 지역 선택은 '검색 중심'일 뿐, 내 실제 위치로 게시하지 않는다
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
    busy = busy.then(() => backend.publishLocation(s.user.uid, g, card)).catch((e) => {
      console.warn('[presence] publish failed', e);
      lastAt = 0; // 다음 기회에 재시도
    });
    await busy;
  }

  const onVisible = () => { if (!document.hidden) sync(); };

  return {
    start() {
      if (running) return;
      running = true;
      unsubs.push(store.subscribe(['me', 'profile', 'visible'], (s, keys) => {
        if (keys.has('visible') && !s.visible) { hide(); return; }
        sync(keys.has('visible')); // 다시 공개로 전환하면 즉시 업로드
      }));
      document.addEventListener('visibilitychange', onVisible);
      hb = setInterval(() => sync(), 60 * 1000);
      sync();
    },
    stop() {
      running = false;
      clearTimeout(retry);
      clearInterval(hb);
      document.removeEventListener('visibilitychange', onVisible);
      unsubs.splice(0).forEach((u) => u());
      lastG = null; lastAt = 0; lastCard = '';
    },
    hide,
  };

  function hide() {
    const uid = store.get().user?.uid;
    lastG = null; lastAt = 0; lastCard = '';
    if (uid) backend.removeLocation(uid).catch((e) => console.warn('[presence] remove failed', e));
  }
}
