// 국가별 접속자 엔진 — 위치(GPS)와 무관하게 동작한다.
//  · scope==='country' 일 때만 폴링(읽기 비용 절약), 탭이 숨겨지면 중단, 실패 시 지수 백오프
//  · country 가 바뀌면 즉시 재조회(디바운스), 정렬/필터/프로필 변경은 재조회 없이 다시 계산
//  · 결과에는 dist 가 없다 → 카드/호환성 점수는 거리 없이 계산(compat 는 없는 항목을 제외하고 재정규화)
import { affinityScore, recentlyPassed } from './affinity.js';
import { COUNTRY_LIMITS, COUNTRY_ALL } from '../config/constants.js';
import { debounce } from '../utils/throttle.js';
import { compatibility, diversify } from './compat.js';
import { passesFilters } from './filters.js';
import { validCountry } from '../utils/country.js';
import { t } from '../i18n/index.js';
import { mergeSticky } from './sticky.js';

export function createCountryEngine({ backend, store }) {
  let running = false;
  let timer = null;
  let inflight = false;
  let again = false;
  let reqId = 0;
  let failures = 0;
  let lastRows = [];
  const missRows = new Map();
  let lastSig = '';
  const unsubs = [];
  const metrics = { queries: 0, lastRows: 0 };

  const active = () => running && store.get().scope === 'country' && store.get().user;
  const wanted = () => { const c = store.get().country; return c === COUNTRY_ALL || validCountry(c) ? c : COUNTRY_ALL; };

  /** 원본 행 → 화면용 목록. 네트워크 없이 호출 가능(정렬·필터 변경) */
  function build(now = Date.now()) {
    const cur = store.get();
    if (!cur.user) return;
    const blocked = new Set(cur.blocked);
    const myCard = { i: cur.profile?.i, l: cur.profile?.l, s: cur.profile?.s, sx: cur.profile?.sx, m: cur.profile?.m, cc: cur.profile?.cc };
    const f = { ...cur.filters, country: '' }; // 국가 범위는 상단 선택기로 이미 정해졌다
    const want = wanted();
    let list = [];
    const counts = new Map();
    const pick = want === COUNTRY_ALL ? (cur.countryPick || '') : '';
    for (const r of lastRows) {
      if (r.uid === cur.user.uid || blocked.has(r.uid)) continue;
      if (want !== COUNTRY_ALL && r.cc !== want) continue; // 국가 전환 직후 이전 응답 방어
      if (now - r.t > COUNTRY_LIMITS.STALE_MS) continue;
      const u = { uid: r.uid, cc: r.cc, gd: r.gd || '', t: r.t, n: r.n, e: r.e, b: r.b || '', q: r.q || '', m: r.m || '', i: r.i || '', l: r.l || '', s: r.s || '', sx: r.sx || 0, pv: r.pv === true }; // dist/lat/lng 없음
      if (!passesFilters(u, f, now)) continue;
      counts.set(r.cc, (counts.get(r.cc) || 0) + 1); // 국가 칩의 인원수(국가 선택 전 기준)
      if (pick && r.cc !== pick) continue;
      u.compat = compatibility(myCard, u, { radius: cur.radius, now, affinity: (o) => affinityScore(cur.aff, o) });
      if (recentlyPassed(cur.aff, u.uid, now)) u.compat = { ...u.compat, score: Math.max(0, u.compat.score - 25) }; // 최근 패스한 사람은 추천 순서에서 뒤로
      list.push(u);
    }
    const byRecent = (a, b) => b.t - a.t || (a.uid < b.uid ? -1 : 1);
    const sort = cur.sort;
    if (sort === 'recommended') {
      list.sort((a, b) => b.compat.score - a.compat.score || byRecent(a, b));
      list = diversify(list, (u) => String(u.i).split(',')[0] || '');
    } else if (sort === 'interests') {
      list.sort((a, b) => (b.compat.parts.interests ?? -1) - (a.compat.parts.interests ?? -1) || byRecent(a, b));
    } else if (sort === 'country') {
      list.sort((a, b) => (a.cc < b.cc ? -1 : a.cc > b.cc ? 1 : 0) || byRecent(a, b));
    } else list.sort(byRecent); // recent / closest(거리 없음) → 접속 최신순
    const cArr = [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
    const cSig = cArr.map((x) => x.join(':')).join(',');
    const sig = sort + want + pick + '@' + cSig + JSON.stringify(cur.filters) + '#' + list.map((u) => `${u.uid}|${u.cc}|${u.n}|${u.e}|${u.b}|${u.q}|${u.m}|${u.i}|${u.l}|${u.s}|${u.compat.score}`).join('~');
    if (sig !== lastSig) { lastSig = sig; store.set({ countryUsers: list, countryCounts: cArr, countryStatus: 'ok', countryError: '', countryAt: now }); }
    else store.set({ countryStatus: 'ok', countryError: '', countryAt: now });
  }

  async function refresh() {
    if (!active()) return;
    if (inflight) { again = true; return; }
    inflight = true;
    const id = ++reqId;
    const want = wanted();
    store.set({ countryStatus: store.get().countryUsers.length ? 'refreshing' : 'loading' });
    try {
      const rows = await backend.queryCountry(want, COUNTRY_LIMITS.MAX_RESULTS);
      if (id !== reqId) return;
      metrics.queries++; metrics.lastRows = rows.length;
      lastRows = mergeSticky(lastRows, rows, missRows, Date.now(), { staleMs: COUNTRY_LIMITS.STALE_MS }); // v6.3.0: 연결이 순간 끊긴 접속자가 목록에서 깜빡이지 않게 짧은 유예
      build();
      failures = 0;
    } catch (e) {
      failures++;
      console.warn('[country] query failed', e);
      store.set({ countryStatus: 'error', countryError: e?.message || t('ctry.err') });
    } finally {
      inflight = false;
      if (again) { again = false; queueMicrotask(refresh); }
    }
  }

  function schedule(delay) {
    clearTimeout(timer);
    if (!running) return;
    const base = Math.min(4 * 60 * 1000, COUNTRY_LIMITS.POLL_MS * 2 ** failures);
    timer = setTimeout(async () => { if (!document.hidden) await refresh(); schedule(); }, delay ?? base * (0.85 + Math.random() * 0.3));
  }
  const refreshSoon = debounce(() => { lastRows = []; missRows.clear(); refresh().then(() => schedule()); }, 150);
  const onVisible = () => { if (!document.hidden && active()) refresh().then(() => schedule()); };

  return {
    metrics,
    start() {
      if (running) return;
      running = true;
      unsubs.push(
        store.subscribe(['scope', 'country', 'blocked'], (s, keys) => {
          if (keys.has('blocked') && !keys.has('scope') && !keys.has('country')) { build(); return; }
          if (s.scope === 'country') { store.set({ countryUsers: [], countryStatus: 'loading' }); lastSig = ''; refreshSoon(); }
        }),
        store.subscribe(['sort', 'filters', 'profile', 'countryPick'], () => { if (active() && lastRows.length) build(); }),
      );
      document.addEventListener('visibilitychange', onVisible);
      schedule(0);
    },
    stop() {
      running = false;
      clearTimeout(timer);
      refreshSoon.cancel();
      document.removeEventListener('visibilitychange', onVisible);
      unsubs.splice(0).forEach((u) => u());
      lastRows = []; lastSig = ''; reqId++;
    },
    async refreshNow() { await refresh(); schedule(); },
  };
}
