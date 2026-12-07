// v3 단위 테스트: 호환성 엔진(설명 가능성·프라이버시·정규화), 다양성, 규칙/상수 일관성, 지역 프리셋
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

Object.defineProperty(globalThis, 'navigator', { value: { language: 'ko-KR' }, configurable: true });
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };

const { compatibility, diversify } = await import('../../src/js/services/compat.js');
const C = await import('../../src/js/config/constants.js');
const rules = JSON.parse(fs.readFileSync(new URL('../../firebase/database.rules.json', import.meta.url), 'utf8')).rules;
const NOW = 1_800_000_000_000;
const ctx = { radius: 5000, now: NOW };

test('가중치 합 = 100 (초기값)', () => {
  assert.equal(Object.values(C.COMPAT_WEIGHTS).reduce((a, b) => a + b, 0), 100);
});

test('공통 관심사가 많을수록 점수가 높다 + 이유에 개수가 나온다', () => {
  const me = { i: 'cafe,run,hike' };
  const a = compatibility(me, { i: 'cafe,run,hike', dist: 1000 }, ctx);
  const b = compatibility(me, { i: 'cafe,movie,music', dist: 1000 }, ctx);
  const c = compatibility(me, { i: 'game,art', dist: 1000 }, ctx);
  assert.ok(a.score > b.score && b.score > c.score, `${a.score} ${b.score} ${c.score}`);
  assert.deepEqual(a.reasons.find((r) => r.k === 'interest')?.n, 3);
  assert.equal(c.reasons.find((r) => r.k === 'interest'), undefined);
});

test('데이터가 없는 요소는 제외·정규화된다(0점 처리 안 함)', () => {
  const r = compatibility({ i: 'cafe' }, { i: 'cafe', dist: undefined }, ctx);
  assert.equal(r.score, 100); // 관심사만 비교 가능하고 완전 일치
  assert.ok(r.confidence > 0 && r.confidence < 1);
  const none = compatibility({}, { dist: 100 }, { radius: 1000, now: NOW });
  assert.ok(none.confidence <= 0.1 + 1e-9); // 거리만 있음
});

test('정보가 전혀 없으면 점수 0, 신뢰도 0 → UI 에서 숨김', () => {
  const r = compatibility({}, {}, ctx);
  assert.equal(r.score, 0);
  assert.equal(r.confidence, 0);
});

test('언어: 공통 언어가 있으면 이유에 나오고 점수 1', () => {
  const r = compatibility({ l: 'id,en', cc: 'ID' }, { l: 'en,ko', cc: 'ID' }, ctx);
  assert.equal(r.parts.language, 1);
  assert.ok(r.reasons.some((x) => x.k === 'language'));
  assert.equal(compatibility({ l: 'id' }, { l: 'ko' }, ctx).parts.language, 0);
});

test('활동 상태: 같은 활동 1.0, 둘 다 만날 의향이면 0.4, 만료/비공개 상태는 무시', () => {
  assert.equal(compatibility({ s: 'coffee', sx: NOW + 1000 }, { s: 'coffee', sx: NOW + 1000 }, ctx).parts.activity, 1);
  assert.equal(compatibility({ s: 'coffee', sx: NOW + 1000 }, { s: 'sport', sx: NOW + 1000 }, ctx).parts.activity, 0.4);
  assert.equal(compatibility({ s: 'coffee', sx: NOW + 1000 }, { s: 'coffee', sx: NOW - 1 }, ctx).parts.activity, undefined, '만료된 상태는 사용 안 함');
  assert.equal(compatibility({ s: 'coffee', sx: NOW + 1000 }, { s: 'na', sx: NOW + 1000 }, ctx).parts.activity, undefined, '"어려워요" 는 점수/이유에 쓰지 않음');
  assert.equal(compatibility({}, { s: 'coffee', sx: NOW + 1000 }, ctx).reasons[0].k, 'openNow');
});

test('프라이버시: 이유는 공통 항목만 — 상대의 비공통 관심사 id 가 새지 않는다', () => {
  const r = compatibility({ i: 'cafe' }, { i: 'cafe,art,game' }, ctx);
  const ids = r.reasons.flatMap((x) => x.ids || []);
  assert.deepEqual(ids, ['cafe']);
});

test('점수는 0..100 정수, 가까울수록 높다', () => {
  const near = compatibility({ i: 'cafe' }, { i: 'cafe', dist: 100 }, ctx);
  const far = compatibility({ i: 'cafe' }, { i: 'cafe', dist: 4900 }, ctx);
  assert.ok(near.score >= far.score);
  for (const r of [near, far]) assert.ok(Number.isInteger(r.score) && r.score >= 0 && r.score <= 100);
});

test('다양성: 점수 차가 작으면 같은 첫 관심사가 연속되지 않게 섞는다, 큰 차이는 유지', () => {
  const mk = (uid, i, score) => ({ uid, i, compat: { score } });
  const items = [mk('a', 'cafe', 90), mk('b', 'cafe', 88), mk('c', 'run', 87), mk('d', 'cafe', 40)];
  const out = diversify(items, (u) => u.i.split(',')[0]).map((x) => x.uid);
  assert.deepEqual(out, ['a', 'c', 'b', 'd']);
  const big = diversify([mk('a', 'cafe', 90), mk('b', 'cafe', 80), mk('c', 'run', 20)], (u) => u.i);
  assert.deepEqual(big.map((x) => x.uid), ['a', 'b', 'c']);
});

test('규칙: users/locations 의 l,s,sx 검증이 있고 v2 노드가 보존된다', () => {
  for (const n of [rules.users.$uid, rules.locations.$uid]) {
    assert.ok(n.l && n.s && n.sx);
    assert.match(n.l['.validate'], /\{0,4\}/); // 최대 5개 언어
  }
  assert.ok(rules.shares && rules.friends && rules.friendRequests);
  assert.equal(C.MAX_LANGS, 5);
});

test('언어/상태 상수 ↔ 규칙(코드 2자, 상태 키 소문자 2~12자) 일치', () => {
  for (const l of C.LANGUAGES) assert.match(l.id, /^[a-z]{2}$/);
  for (const s of C.STATUSES) assert.match(s.id, /^[a-z]{2,12}$/);
  assert.ok(C.STATUSES.every((s) => typeof s.open === 'boolean'));
});

test('지역 프리셋: id 유일, 자카르타 권역 좌표가 자카르타 인근(반경 80km)', () => {
  const ids = C.PRESETS.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length);
  const J = C.PRESETS.find((p) => p.id === 'jakarta');
  const km = (a, b) => Math.hypot((a.lat - b.lat) * 111, (a.lng - b.lng) * 111 * Math.cos((a.lat * Math.PI) / 180));
  for (const id of ['scbd', 'sudirman', 'kuningan', 'senopati', 'kemang', 'blokm', 'menteng', 'kelapagading', 'pik', 'cibubur', 'tangerang', 'bekasi', 'depok', 'bogor']) {
    const p = C.PRESETS.find((x) => x.id === id);
    assert.ok(p, id);
    assert.ok(km(p, J) < 80, `${id} ${km(p, J).toFixed(1)}km`);
  }
});
