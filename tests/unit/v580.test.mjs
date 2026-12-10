// v5.8.0: 모임 후기 → 재추천 · 인증 배지 강화
import test from 'node:test'; import assert from 'node:assert/strict';
globalThis.localStorage = (() => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; })();
globalThis.document = globalThis.document || { hidden: false, documentElement: {}, addEventListener() {}, removeEventListener() {} };
const R = await import('../../src/js/services/evreview.js');
const F = await import('../../src/js/services/filters.js');
const NOW = Date.UTC(2026, 11, 10, 8, 0, 0); const H = 3600e3;
test('addReview: 1건 저장·덮어쓰기·값 보정·보관 한도', () => {
  let m = R.addReview({}, { id: 'e1', h: 'u1', i: 'cafe' }, 5, NOW);
  assert.deepEqual(m.e1, { r: 1, h: 'u1', i: 'cafe', t: NOW });
  m = R.addReview(m, { id: 'e1', h: 'u1', i: 'cafe' }, -3, NOW + 1); assert.equal(m.e1.r, -1);
  let big = {}; for (let i = 0; i < R.REVIEW.MAX_KEEP + 5; i += 1) big = R.addReview(big, { id: `e${i}` }, 1, NOW + i);
  assert.equal(Object.keys(big).length, R.REVIEW.MAX_KEEP); assert.ok(!('e0' in big)); assert.ok(`e${R.REVIEW.MAX_KEEP + 4}` in big);
});
test('pendingReviews: 참석·주최, 끝났고 7일 이내, 아직 후기 없는 것만 · 최근순', () => {
  const ended = [
    { id: 'a', my: 'ok', at: NOW - 2 * H }, { id: 'b', my: 'host', at: NOW - 5 * H }, { id: 'c', my: 'req', at: NOW - H }, { id: 'd', my: '', at: NOW - H },
    { id: 'e', my: 'ok', at: NOW - 8 * 24 * H }, { id: 'f', my: 'ok', at: NOW + H }, { id: 'g', my: 'ok', at: NOW - 3 * H },
  ];
  assert.deepEqual(R.pendingReviews(ended, { g: { r: 1 } }, NOW).map((e) => e.id), ['a', 'b']);
});
test('topicScores/hostScore/isRecommendedTopic', () => {
  let m = {}; m = R.addReview(m, { id: '1', h: 'u1', i: 'cafe' }, 1, NOW); m = R.addReview(m, { id: '2', h: 'u1', i: 'cafe' }, 1, NOW); m = R.addReview(m, { id: '3', h: 'u2', i: 'hike' }, -1, NOW);
  const s = R.topicScores(m); assert.equal(s.cafe, 2); assert.equal(s.hike, -1);
  assert.equal(R.hostScore(m, 'u1'), 1); assert.equal(R.hostScore(m, 'u2'), -1); assert.equal(R.hostScore(m, 'zz'), 0); assert.equal(R.hostScore(m, ''), 0);
  assert.equal(R.isRecommendedTopic({ i: 'cafe' }, s), true); assert.equal(R.isRecommendedTopic({ i: 'hike' }, s), false); assert.equal(R.isRecommendedTopic({}, s), false);
  assert.equal(R.hostScore(R.addReview(m, { id: '4', h: 'u1', i: 'x' }, -1, NOW), 'u1'), 1); // 좋음 2 + 별로 1 = 여전히 좋음
});
test('rankEvents: 같은 날 안에서만 좋았던 주제를 앞으로, 날짜 순서는 유지, 내가 연 모임은 가산 없음', () => {
  const day = (d, h) => Date.UTC(2026, 11, d, h) + new Date().getTimezoneOffset() * 0; // 같은 날 비교는 로컬 자정 기준이라 시각 차이만 사용
  const base = new Date(2026, 11, 12, 9).getTime();
  const list = [{ id: 'x', at: base, i: 'hike' }, { id: 'y', at: base + H, i: 'cafe' }, { id: 'z', at: base + 2 * H, i: '' }, { id: 'n', at: base + 30 * H, i: 'cafe' }];
  const m = R.addReview(R.addReview({}, { id: '1', i: 'cafe' }, 1, NOW), { id: '2', i: 'hike' }, -1, NOW);
  assert.deepEqual(R.rankEvents(list, m).map((e) => e.id), ['y', 'z', 'x', 'n']);
  assert.deepEqual(R.rankEvents(list, {}).map((e) => e.id), ['x', 'y', 'z', 'n']);
});
test('filters.verified: 전화 인증한 사람만 통과 · 기본값 판정에 포함', () => {
  assert.equal(F.DEFAULT_FILTERS.verified, false); assert.equal(F.isDefaultFilters({ ...F.DEFAULT_FILTERS, verified: true }), false);
  assert.equal(F.passesFilters({ pv: true }, { ...F.DEFAULT_FILTERS, verified: true }, NOW), true);
  assert.equal(F.passesFilters({ pv: false }, { ...F.DEFAULT_FILTERS, verified: true }, NOW), false);
  assert.equal(F.passesFilters({}, { ...F.DEFAULT_FILTERS, verified: true }, NOW), false);
  assert.equal(F.passesFilters({}, F.DEFAULT_FILTERS, NOW), true);
});
const { createStore } = await import('../../src/js/core/store.js');
const { createNearbyEngine, VERIFIED_BONUS } = await import('../../src/js/services/nearby.js');
const { encode } = await import('../../src/js/utils/geohash.js');
test('추천 정렬: 인증·좋았던 주최자는 위로, 별로였던 주최자는 뒤로 — 화면 호환성 점수는 그대로', async () => {
  const me = { lat: -6.2088, lng: 106.8456 }; const g = encode(me.lat + 0.01, me.lng);
  const rows = ['a', 'b', 'c', 'd'].map((uid) => ({ uid, g, t: Date.now(), n: uid, e: 'f01', i: 'cafe' }));
  rows[1].pv = true;
  const store = createStore({ me, user: { uid: 'me' }, blocked: [], filters: { ...F.DEFAULT_FILTERS }, sort: 'recommended', aff: { n: 0, w: {}, passed: {} }, profile: { i: 'cafe' }, nearby: [], radius: 5000, radiusAuto: null, autoRadius: true,
    evRev: { x1: { r: 1, h: 'c', i: 'cafe', t: 1 }, x2: { r: -1, h: 'd', i: 'cafe', t: 1 } } });
  const eng = createNearbyEngine({ backend: { async queryNearby() { return rows; } }, store }); eng.start();
  await new Promise((r) => setTimeout(r, 80));
  const list = store.get().nearby; const by = Object.fromEntries(list.map((u) => [u.uid, u]));
  assert.equal(list.length, 4); assert.equal(list.at(-1).uid, 'd'); // 별로였던 주최자는 맨 뒤
  assert.ok(list.findIndex((u) => u.uid === 'c') < list.findIndex((u) => u.uid === 'a')); // 좋았던 주최자는 인증 안 한 일반 사용자보다 앞
  assert.ok(list.findIndex((u) => u.uid === 'b') < list.findIndex((u) => u.uid === 'a')); // 인증한 사람은 일반 사용자보다 앞
  assert.equal(by.a.compat.score, by.b.compat.score); // 표시 점수는 가산점으로 부풀리지 않는다
  assert.ok(by.c.compat.reasons.some((x) => x.k === 'reunion')); assert.ok(by.b.compat.reasons.some((x) => x.k === 'verified'));
  assert.ok(VERIFIED_BONUS > 0); eng.stop();
});
test.after(() => setTimeout(() => process.exit(0), 100).unref());
// ── v5.8.2: 서버 뉴스 캐시 신선도 ──
const PI = await import('../../src/js/services/placeinfo.js');
test('newsFreshness: 3시간 이내만 신선, t 없음/미래값은 오래된 것으로', () => {
  const now = 1_800_000_000_000;
  assert.equal(PI.NAVER_FRESH_MS, 3 * 3600e3);
  assert.deepEqual(PI.newsFreshness({ t: now - 10 * 60e3 }, now), { fresh: true, ageMs: 10 * 60e3, newest: 0 });
  assert.equal(PI.newsFreshness({ t: now - 3 * 3600e3 }, now).fresh, true);
  assert.equal(PI.newsFreshness({ t: now - 3 * 3600e3 - 1 }, now).fresh, false);
  assert.equal(PI.newsFreshness({ t: now - 17 * 3600e3 }, now).fresh, false);
  for (const bad of [null, {}, { t: 0 }, { t: 'x' }, { t: now + 3600e3 }]) assert.equal(PI.newsFreshness(bad, now).fresh, false);
});
test('newsFreshness: 저장은 최근이어도 가장 새 기사가 12시간 넘게 오래됐으면 오래된 목록', () => {
  const now = 1_800_000_000_000;
  assert.equal(PI.newsFreshness({ t: now - 600e3, list: [{ p: now - 20 * 3600e3 }, { p: now - 30 * 3600e3 }] }, now).fresh, false);
  assert.equal(PI.newsFreshness({ t: now - 600e3, list: [{ p: now - 2 * 3600e3 }, { p: now - 30 * 3600e3 }] }, now).fresh, true);
});
