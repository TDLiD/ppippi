import './_ko.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { dayKey, hash32, choose, DAILY } from '../../src/js/services/daily.js';

const mk = (n) => Array.from({ length: n }, (_, i) => ({ uid: `u${i}`, n: `n${i}`, e: 'm01', i: 'coffee', compat: { confidence: 1, score: 30 + (i * 7) % 60 } }));

test('dayKey: 로컬 날짜 YYYY-MM-DD', () => {
  assert.equal(dayKey(new Date(2026, 11, 7, 23, 59).getTime()), '2026-12-07');
  assert.equal(dayKey(new Date(2026, 0, 1, 0, 0).getTime()), '2026-01-01');
});
test('같은 날 같은 후보 → 같은 추천(결정적), 정확히 5명, 중복 없음', () => {
  const a = choose(mk(40), '2026-12-07'); const b = choose(mk(40), '2026-12-07');
  assert.deepEqual(a, b); assert.equal(a.length, DAILY.COUNT); assert.equal(new Set(a.map((x) => x.uid)).size, 5);
});
test('다른 날에는 추천이 달라질 수 있다', () => {
  const days = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10'].map((d) => choose(mk(40), d).map((x) => x.uid).join());
  assert.ok(new Set(days).size > 1);
});
test('제외 목록과 후보 부족 처리', () => {
  const c = mk(8);
  const r = choose(c, 'k', 5, new Set(['u0', 'u1', 'u2', 'u3', 'u4', 'u5']));
  assert.deepEqual(r.map((x) => x.uid).sort(), ['u6', 'u7']);
  assert.deepEqual(choose([], 'k'), []);
});
test('호환성이 높은 사람이 우선(해시 가중치는 작다)', () => {
  const c = [{ uid: 'hi', compat: { confidence: 1, score: 95 } }, ...Array.from({ length: 10 }, (_, i) => ({ uid: `lo${i}`, compat: { confidence: 1, score: 20 } }))];
  assert.equal(choose(c, 'any', 1)[0].uid, 'hi');
});
test('스냅샷은 표시용 필드만 가진다', () => {
  const s = choose([{ uid: 'x', n: 'N', e: 'f01', gd: 'f', b: 'hi', i: 'a,b', cc: 'ID', pv: true, lat: 1, lng: 2, dist: 100, compat: { confidence: 1, score: 66.4 } }], 'k')[0];
  assert.deepEqual(Object.keys(s).sort(), ['b', 'cc', 'e', 'gd', 'i', 'm', 'n', 'pv', 'q', 'sc', 'uid']);
  assert.equal(s.sc, 66); assert.equal(hash32('a'), hash32('a'));
});
