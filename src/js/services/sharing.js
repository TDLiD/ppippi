// 위치 공유 엔진 (내 위치 → 친구들).
//
// 원칙
//  - 실제 GPS(source==='gps')만 공유한다. 도시 프리셋은 "내 실시간 위치"가 아니므로 절대 공유하지 않는다.
//  - 친구별 노드(shares/{친구}/{나})에 쓴다. 읽기 권한은 서버 규칙이 "그 친구 본인 + 서로 친구 + 차단 없음 + 만료 전"으로 강제.
//  - 모드: off / on(기간 있음) / paused(갱신만 멈춤, 마지막 위치는 만료까지 남음) / ghost(모든 공유 삭제 + 근처 탐색에서도 숨김)
//  - 쓰기 절약: 10초 최소 간격, 25m 이상 이동 또는 60초 하트비트일 때만. 탭이 숨겨져 있으면 쓰지 않는다(웹은 백그라운드 GPS 불가).
import { SHARE } from '../config/constants.js';
import { haversine } from '../utils/geo.js';
import { isExpired } from '../utils/freshness.js';

export function createSharing({ backend, store }) {
  let running = false;
  let last = null; // { lat, lng, at, viewers: Set }
  let expiryTimer = null;
  let busy = Promise.resolve();
  const unsubs = [];

  const viewers = () => {
    const s = store.get();
    const blocked = new Set(s.blocked);
    return s.friends.map((f) => f.uid).filter((u) => !blocked.has(u));
  };

  async function persist(share) {
    store.set({ share });
    const uid = store.get().user?.uid;
    if (uid) await backend.saveShareState(uid, share).catch((e) => console.warn('[share] state save failed', e));
  }

  function armExpiry() {
    clearTimeout(expiryTimer);
    const { m, x } = store.get().share;
    if (m !== 'on' && m !== 'paused') return;
    if (x === -1) return;
    const ms = x - Date.now();
    if (ms <= 0) { stop(); return; }
    expiryTimer = setTimeout(armExpiry, Math.min(ms + 50, 2 ** 30)); // setTimeout 상한 보호
  }

  async function sync(force = false) {
    const s = store.get();
    if (!running || s.share.m !== 'on' || !s.user) return;
    if (isExpired(s.share.x)) { stop(); return; }
    if (!s.me || s.me.source !== 'gps') return;
    if (document.hidden && !force) return;
    const vs = viewers();
    if (!vs.length) return;

    const now = Date.now();
    const known = last?.viewers ?? new Set();
    const newViewer = vs.some((v) => !known.has(v));
    const moved = !last || haversine(last.lat, last.lng, s.me.lat, s.me.lng) >= SHARE.MIN_MOVE_M;
    const heartbeat = !last || now - last.at >= SHARE.HEARTBEAT_MS;
    const minGap = !last || now - last.at >= SHARE.MIN_INTERVAL_MS;
    if (!(force || newViewer || (minGap && (moved || heartbeat)))) return;

    last = { lat: s.me.lat, lng: s.me.lng, at: now, viewers: new Set(vs) };
    const pos = { lat: s.me.lat, lng: s.me.lng, acc: s.me.acc };
    busy = busy
      .then(() => backend.publishShares(s.user.uid, vs, pos, s.share.x))
      .catch((e) => { console.warn('[share] publish failed', e); last = null; });
    await busy;
  }

  async function clearAll() {
    const s = store.get();
    const uid = s.user?.uid;
    const vs = new Set([...(last?.viewers ?? []), ...s.friends.map((f) => f.uid)]);
    last = null;
    if (uid && vs.size) await backend.clearShares(uid, [...vs]).catch((e) => console.warn('[share] clear failed', e));
  }

  async function stop() {
    clearTimeout(expiryTimer);
    await clearAll();
    await persist({ m: 'off', x: 0 });
  }

  const hb = () => sync();
  const onVisible = () => { if (!document.hidden) sync(); };

  return {
    async start() {
      if (running) return;
      running = true;
      const uid = store.get().user?.uid;
      let saved = null;
      try { saved = await backend.getShareState(uid); } catch (e) { console.warn('[share] state load failed', e); }
      if (!running) return;
      if (saved && (saved.m === 'on' || saved.m === 'paused') && !isExpired(saved.x)) store.set({ share: { m: saved.m, x: saved.x ?? 0 } });
      else if (saved?.m === 'ghost') store.set({ share: { m: 'ghost', x: 0 }, visible: false });
      else if (saved && (saved.m === 'on' || saved.m === 'paused')) await stop(); // 앱이 닫힌 사이 만료됨 → 정리
      armExpiry();
      unsubs.push(store.subscribe(['me', 'friends', 'blocked', 'share'], () => sync()));
      document.addEventListener('visibilitychange', onVisible);
      unsubs.push(() => document.removeEventListener('visibilitychange', onVisible));
      const timer = setInterval(hb, 15 * 1000);
      unsubs.push(() => clearInterval(timer));
      sync();
    },
    teardown() {
      running = false;
      clearTimeout(expiryTimer);
      unsubs.splice(0).forEach((u) => u());
      last = null;
    },
    /** key: '15m' | '1h' | '8h' | 'until' */
    async begin(x) {
      last = null;
      await persist({ m: 'on', x });
      armExpiry();
      await sync(true);
    },
    async pause() {
      if (store.get().share.m !== 'on') return;
      await persist({ m: 'paused', x: store.get().share.x });
    },
    async resume() {
      const sh = store.get().share;
      if (sh.m !== 'paused') return;
      if (isExpired(sh.x)) { await stop(); return; }
      last = null;
      await persist({ m: 'on', x: sh.x });
      await sync(true);
    },
    stop,
    async ghost(on) {
      if (on) {
        clearTimeout(expiryTimer);
        await clearAll();
        await persist({ m: 'ghost', x: 0 });
      } else {
        await persist({ m: 'off', x: 0 });
      }
    },
    /** 테스트용 */
    _syncNow: () => sync(true),
  };
}
