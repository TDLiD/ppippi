// v5.9.0: 사진 일괄 승인 스크립트(가짜 DB), 규칙 파일 구조
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); const { run } = require('../../functions/scripts/approve-existing-photos.js');
test.after(() => setTimeout(() => process.exit(0), 100).unref());
const fakeDb = (tree) => { const w = {}; const get = (p) => p.split('/').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), tree);
  return { w, ref: (p) => ({ get: async () => { const v = get(p); return { exists: () => v !== undefined, val: () => v }; }, set: async (v) => { w[p] = v; } }) }; };
test('approve-existing-photos: 사진이 있고 판정이 없는 회원만 ok 로 기록, dry-run 은 쓰지 않음', async () => {
  const tree = { users: { a: {}, b: {}, c: {}, d: {} }, photos: { a: { t: 1 }, b: { t: 1 }, c: { t: 1 } }, photoReview: { b: { s: 'removed', t: 5 } } };
  const d1 = fakeDb(tree); const r1 = await run({ db: d1, dry: true, now: () => 9, log: () => {} });
  assert.deepEqual(r1, { have: 3, wrote: 2, skip: 1 }); assert.deepEqual(d1.w, {});
  const d2 = fakeDb(tree); await run({ db: d2, now: () => 9, log: () => {} });
  assert.deepEqual(d2.w, { 'photoReview/a': { s: 'ok', by: 'migration', t: 9 }, 'photoReview/c': { s: 'ok', by: 'migration', t: 9 } }); // b(삭제 판정)는 건드리지 않는다
});
test('규칙 파일: 위치·접속자는 쿼리 제약, 사진은 게이트, 가입 시각 불변 규칙이 들어 있다', () => {
  const r = JSON.parse(readFileSync('firebase/database.rules.json', 'utf8')).rules;
  assert.match(r.locations['.read'], /query\.limitToFirst <= 60/); assert.match(r.locations['.read'], /query\.startAt\.length >= 3/);
  assert.match(r.online['.read'], /limitToLast <= 200/); assert.match(r.photos.$uid['.read'], /photoGate/);
  assert.match(r.users.$uid.c['.validate'], /newData\.val\(\) === data\.val\(\)/);
  assert.match(r.messages.$chatId.$mid.x['.validate'], /toLowerCase\(\)\.matches/);
  assert.doesNotMatch(JSON.stringify(r), /"\.read": true,\s*"\$uid"/); // 새 전체 공개 읽기가 생기지 않았는지(대략)
});
