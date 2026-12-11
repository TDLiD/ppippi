// 근처 사용자 엔진 — 이 앱의 CPU/메모리/네트워크 비용이 결정되는 곳.
//
// 설계 원칙
//  1. 실시간 리스너 대신 "폴링 + 1회성 get": 리스너 9개를 상시 유지하지 않는다(메모리·대역폭 절약).
//  2. 탭이 숨겨지면 폴링 중단, 보이면 즉시 1회 갱신. 실패 시 지수 백오프 + 지터.
//  3. 동시 요청 금지(in-flight guard) + 오래된 응답 폐기(reqId).
//  4. 결과는 거리순 상위 MAX_RESULTS 만 유지. 목록이 실제로 바뀐 때만 store 를 갱신(불필요한 렌더 차단).
//  5. 프로필 카드 정보(n,e,b,i)는 위치 노드에 비정규화해 둠 → 사용자 N명당 추가 읽기 N번(N+1) 제거.

import { affinityScore, recentlyPassed } from './affinity.js';
import { LIMITS, LOC, POLL, RADII_M, COUNTRY_LIMITS } from '../config/constants.js';
import { validCountry } from '../utils/country.js';

/** 결과가 이 수보다 적으면 반경을 한 단계씩 넓혀 다시 찾는다 */
export const AUTO_MIN = 3;
import { decodeCenter } from '../utils/geohash.js';
import { haversine } from '../utils/geo.js';
import { debounce } from '../utils/throttle.js';
import { compatibility, diversify } from './compat.js';
import { passesFilters } from './filters.js';
import { hostScore, REVIEW } from './evreview.js';
import { mergeSticky } from './sticky.js';

/** 전화 인증한 사람은 '추천' 정렬에서 조금 위로(차단·필터가 아니라 가산점) */
export const VERIFIED_BONUS = 5;
import { t } from '../i18n/index.js';

export function createNearbyEngine({ backend, store }) {
  let running = false;
  let timer = null;
  let inflight = false;
  let again = false;
  let reqId = 0;
  let failures = 0;
  let lastSig = '';
  let lastManualAt = 0;
  let lastOnline = []; // v6.0.2: 같은 나라 접속자 원본(위치 없이 게시한 사람 포함)
  let lastRows = []; // 마지막으로 받은 원본 행 — 정렬/프로필 변경 시 재조회 없이 다시 계산
  let hadMe = false;
  const missRows = new Map(); const missOnl = new Map(); // v6.3.0: 조회에서 잠깐 빠진 사람의 '처음 빠진 시각'(깜빡임 방지 유예)
  const unsubs = [];

  const metrics = { lastQueryMs: 0, lastRows: 0, queries: 0 };

  const now0 = () => Date.now();

  /** 원본 행 → 화면용 목록(거리·호환성 점수·정렬). 네트워크 없이 호출 가능 */
  function build(now, rad, dry = false) {
    const cur = store.get();
    if (!cur.me || !cur.user) return 0;
    const eff = rad ?? cur.radiusAuto ?? cur.radius;
    const blocked = new Set(cur.blocked);
    const maxD = eff + LOC.CELL_SLACK_M;
    const myCard = { i: cur.profile?.i, l: cur.profile?.l, s: cur.profile?.s, sx: cur.profile?.sx, m: cur.profile?.m, cc: cur.profile?.cc };
    let list = [];
    for (const r of lastRows) {
      if (r.uid === cur.user.uid || blocked.has(r.uid)) continue;
      if (now - r.t > LIMITS.STALE_MS) continue;
      const c = decodeCenter(r.g);
      const dist = haversine(cur.me.lat, cur.me.lng, c.lat, c.lng);
      if (dist > maxD) continue;
      const u = { uid: r.uid, g: r.g, t: r.t, lat: c.lat, lng: c.lng, dist, n: r.n, e: r.e, cc: r.cc || '', gd: r.gd || '', b: r.b || '', q: r.q || '', m: r.m || '', i: r.i || '', l: r.l || '', w: r.w || '', r: r.r || '', s: r.s || '', sx: r.sx || 0, pv: r.pv === true };
      if (!passesFilters(u, cur.filters, now)) continue;
      u.compat = compatibility(myCard, u, { radius: eff, now, affinity: (o) => affinityScore(cur.aff, o) });
      // 정렬 가산점(boost): 화면에 보이는 호환성 점수는 그대로 두고 '추천' 순서에만 반영한다
      const hs = hostScore(cur.evRev || {}, u.uid); // 함께한 모임 후기: 좋았던 주최자는 다시 위로, 별로였던 사람은 뒤로
      u.boost = (hs > 0 ? REVIEW.HOST_BONUS : hs < 0 ? -REVIEW.HOST_PENALTY : 0) + (u.pv ? VERIFIED_BONUS : 0);
      const extra = [...(hs > 0 ? [{ k: 'reunion' }] : []), ...(u.pv ? [{ k: 'verified' }] : [])];
      if (extra.length) u.compat = { ...u.compat, reasons: [...extra, ...u.compat.reasons].slice(0, 5) };
      if (recentlyPassed(cur.aff, u.uid, now)) u.compat = { ...u.compat, score: Math.max(0, u.compat.score - 25) }; // 최근 패스한 사람은 추천 순서에서 뒤로
      list.push(u);
    }
    if (dry) return list.length;
    const byDist = (a, b) => a.dist - b.dist;
    const sort = cur.sort;
    if (sort === 'recommended') {
      list.sort((a, b) => (b.compat.score + (b.boost || 0)) - (a.compat.score + (a.boost || 0)) || byDist(a, b));
      list = diversify(list, (u) => String(u.i).split(',')[0] || '');
    } else if (sort === 'interests') {
      list.sort((a, b) => (b.compat.parts.interests ?? -1) - (a.compat.parts.interests ?? -1) || byDist(a, b));
    } else if (sort === 'recent') {
      list.sort((a, b) => b.t - a.t || byDist(a, b));
    } else list.sort(byDist);
    if (list.length > LIMITS.MAX_RESULTS) list.length = LIMITS.MAX_RESULTS;

    const sig = sort + JSON.stringify(cur.filters) + (cur.evRev ? Object.keys(cur.evRev).length : 0) + '#' + list.map((u) => `${u.uid}|${Math.round(u.dist / 250)}|${u.n}|${u.e}|${u.b}|${u.q}|${u.m}|${u.i}|${u.l}|${u.s}|${u.compat.score}`).join('~');
    if (sig !== lastSig) {
      lastSig = sig;
      store.set({ nearby: list, nearbyStatus: 'ok', nearbyError: '', updatedAt: now });
    } else {
      store.set({ nearbyStatus: 'ok', nearbyError: '', updatedAt: now });
    }
    return list.length;
  }

  /** v6.0.2: 같은 나라에서 접속 중이지만 위치를 올리지 않은 사람(직접 고른 지역·GPS 없음 등)은 거리 목록에 못 들어간다 → 따로 모아 '접속 중' 으로 함께 보여 준다 */
  function buildOnline(now) {
    const cur = store.get();
    if (!cur.user) return;
    // 낡은 위치 행이 '접속 중' 표시까지 가리지 않게 fresh 행만 센다
    const seen = new Set(lastRows.filter((r) => now - r.t <= LIMITS.STALE_MS).map((r) => r.uid)); const blocked = new Set(cur.blocked);
    const myCard = { i: cur.profile?.i, l: cur.profile?.l, s: cur.profile?.s, sx: cur.profile?.sx, m: cur.profile?.m, cc: cur.profile?.cc };
    const list = [];
    for (const r of lastOnline) {
      if (r.uid === cur.user.uid || blocked.has(r.uid) || seen.has(r.uid) || !validCountry(r.cc) || now - r.t > COUNTRY_LIMITS.STALE_MS) continue;
      const u = { uid: r.uid, cc: r.cc, gd: r.gd || '', t: r.t, n: r.n, e: r.e, b: r.b || '', q: r.q || '', m: r.m || '', i: r.i || '', l: r.l || '', w: r.w || '', r: r.r || '', s: r.s || '', sx: r.sx || 0, pv: r.pv === true, noLoc: true };
      // v6.0.3: 필터는 서비스에서 걸지 않는다(지도·대시보드는 지구본처럼 전부 표시, 발견 탭만 화면에서 필터)
      
      u.compat = compatibility(myCard, u, { radius: cur.radius, now, affinity: (o) => affinityScore(cur.aff, o) });
      list.push(u);
    }
    list.sort((a, b) => b.t - a.t);
    const sig = list.map((u) => `${u.uid}|${u.n}|${u.e}|${u.b}|${u.i}`).join(',');
    if (sig !== onlineSig) { onlineSig = sig; store.set({ nearOnline: list.slice(0, 30) }); }
  }
  let onlineSig = '';

  async function refresh() {
    const s = store.get();
    if (!running || !s.me || !s.user) return;
    if (inflight) { again = true; return; }
    inflight = true;
    const id = ++reqId;
    store.set({ nearbyStatus: s.nearby.length ? 'refreshing' : 'loading' });
    const t0 = performance.now();
    try {
      const myCc = s.profile?.cc;
      const [rows, onl] = await Promise.all([
        backend.queryNearby(s.me.lat, s.me.lng, s.radius),
        validCountry(myCc) && backend.queryCountry ? backend.queryCountry(myCc, 60).catch(() => null) : Promise.resolve(null),
      ]);
      if (id !== reqId) return;
      if (onl) lastOnline = mergeSticky(lastOnline, onl, missOnl, now0(), { staleMs: COUNTRY_LIMITS.STALE_MS });
      metrics.lastQueryMs = Math.round(performance.now() - t0);
      metrics.lastRows = rows.length;
      metrics.queries++;

      lastRows = mergeSticky(lastRows, rows, missRows, now0(), { staleMs: LIMITS.STALE_MS });
      // 결과가 적으면 반경을 한 단계씩 넓혀 재조회(최대 RADII_M 끝까지). 끄면 선택 반경 그대로.
      let eff = s.radius;
      if (store.get().autoRadius !== false) {
        let n = build(now0(), eff, true);
        for (const next of RADII_M.filter((r) => r > s.radius)) {
          if (n >= AUTO_MIN) break;
          const more = await backend.queryNearby(s.me.lat, s.me.lng, next);
          if (id !== reqId) return;
          lastRows = mergeSticky(lastRows, more, missRows, now0(), { staleMs: LIMITS.STALE_MS }); eff = next; metrics.queries++;
          n = build(now0(), eff, true);
        }
      }
      store.set({ radiusAuto: eff });
      build(now0(), eff);
      buildOnline(now0());
      failures = 0;
    } catch (e) {
      failures++;
      console.warn('[nearby] query failed', e);
      store.set({ nearbyStatus: 'error', nearbyError: e?.message || t('err.generic') });
    } finally {
      inflight = false;
      if (again) { again = false; queueMicrotask(refresh); }
    }
  }

  function nextDelay() {
    const base = Math.min(POLL.MAX_MS, POLL.BASE_MS * 2 ** failures);
    return base * (0.85 + Math.random() * 0.3);
  }

  function schedule(delay = nextDelay()) {
    clearTimeout(timer);
    if (!running) return;
    timer = setTimeout(async () => {
      if (!document.hidden) await refresh();
      schedule();
    }, delay);
  }

  const refreshSoon = debounce(() => refresh().then(() => schedule()), POLL.RADIUS_DEBOUNCE_MS);
  const refreshAfterMove = debounce(() => refresh().then(() => schedule()), POLL.MOVE_DEBOUNCE_MS);

  const onVisible = () => {
    if (!document.hidden && running && Date.now() - store.get().updatedAt > POLL.BASE_MS) refresh().then(() => schedule());
  };

  return {
    metrics,
    start() {
      if (running) return;
      running = true;
      hadMe = Boolean(store.get().me);
      unsubs.push(
        store.subscribe(['radius', 'blocked', 'autoRadius'], () => refreshSoon()),
        store.subscribe(['sort', 'profile', 'filters', 'evRev'], () => { if (lastRows.length) build(Date.now()); buildOnline(Date.now()); }),
        store.subscribe(['me'], (s) => {
          if (!s.me) { hadMe = false; return; }
          if (!hadMe) { hadMe = true; refresh().then(() => schedule()); } // 첫 위치 확정 → 즉시 조회
          else refreshAfterMove(); // 이후 이동은 디바운스
        }),
      );
      document.addEventListener('visibilitychange', onVisible);
      schedule(0);
    },
    stop() {
      running = false;
      clearTimeout(timer);
      refreshSoon.cancel();
      refreshAfterMove.cancel();
      document.removeEventListener('visibilitychange', onVisible);
      unsubs.splice(0).forEach((u) => u());
      lastSig = ''; onlineSig = '';
      lastRows = []; lastOnline = []; missRows.clear(); missOnl.clear();
      hadMe = false;
      reqId++;
    },
    /** 사용자 수동 새로고침(과도한 호출 방지) */
    async refreshNow() {
      const now = Date.now();
      if (now - lastManualAt < POLL.MANUAL_MIN_MS) return false;
      lastManualAt = now;
      await refresh();
      schedule();
      return true;
    },
  };
}
