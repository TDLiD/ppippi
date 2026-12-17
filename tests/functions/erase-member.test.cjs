'use strict';
const test = require('node:test'); const assert = require('node:assert/strict');
const { mkDb, mkAuth } = require('./fake.cjs');
const { run } = require('../../functions/scripts/erase-member.js');
const seed = () => ({ users: { u1: { n: 'tester', u: 'tester' }, a1: { n: 'adm' } }, usernames: { tester: 'u1' }, friends: { u1: { u2: true }, u2: { u1: true } }, adminRoster: { a1: { id: 'admin', role: 'super' } } });
const mk = () => ({ db: mkDb(seed()), auth: mkAuth([{ uid: 'u1', email: 'a@x.co', customClaims: {} }, { uid: 'a1', email: 'adm@x.co', customClaims: { admin: true } }]), log: () => {} });

test('미리보기는 아무것도 지우지 않는다', async () => {
  const c = mk(); const r = await run({ ...c, email: 'a@x.co' });
  assert.equal(r.preview, true); assert.ok((await c.db.ref('users/u1').get()).exists()); assert.ok(await c.auth.getUser('u1'));
});
test('잘못된 UID 확인값은 삭제하지 않는다', async () => {
  const c = mk(); const r = await run({ ...c, email: 'a@x.co', confirm: 'zzz' });
  assert.equal(r.preview, true); assert.ok((await c.db.ref('users/u1').get()).exists());
});
test('UID 확인 시 Auth+DB 함께 삭제', async () => {
  const c = mk(); const r = await run({ ...c, email: 'a@x.co', confirm: 'u1' });
  assert.equal(r.authDeleted, true);
  assert.ok(!(await c.db.ref('users/u1').get()).exists()); assert.ok(!(await c.db.ref('usernames/tester').get()).exists());
  assert.ok(!(await c.db.ref('friends/u2/u1').get()).exists());
  await assert.rejects(c.auth.getUser('u1'));
});
test('관리자는 거부, 없는 이메일은 code 4', async () => {
  const c = mk(); assert.equal((await run({ ...c, email: 'adm@x.co', confirm: 'a1' })).code, 3);
  assert.ok(await c.auth.getUser('a1'));
  assert.equal((await run({ ...c, email: 'no@x.co' })).code, 4);
});
test('v6.14.3: 이메일 없는 게스트도 UID 로 미리보기·삭제', async () => {
  const c = { db: mkDb({ users: { g1: { n: 'guest' } } }), auth: mkAuth([{ uid: 'g1', customClaims: {} }]), log: () => {} };
  const p = await run({ ...c, uid: 'g1' }); assert.equal(p.preview, true); assert.ok((await c.db.ref('users/g1').get()).exists());
  const r = await run({ ...c, uid: 'g1', confirm: 'g1' }); assert.equal(r.authDeleted, true); assert.ok(!(await c.db.ref('users/g1').get()).exists());
  assert.equal((await run({ ...c, uid: 'nope123' })).code, 4);
});

test('v6.14.3: Auth 에는 없고 emailIdx 만 남은 고아 색인 — 미리보기 후 정리', async () => {
  const h = require('node:crypto').createHash('sha256').update('hy@x.co').digest('hex');
  const c = { db: mkDb({ emailIdx: { [h]: 'ghost1' }, accounts: { ghost1: { id: 'hyid', em: 'hy@x.co' } }, usernames: { hyid: 'ghost1' }, loginIds: { hyid: { u: 'ghost1', e: 'hy@x.co' } } }), auth: mkAuth([]), log: () => {} };
  const p = await run({ ...c, email: 'hy@x.co' }); assert.equal(p.preview, true); assert.equal(p.orphan, 'ghost1'); assert.ok((await c.db.ref(`emailIdx/${h}`).get()).exists());
  const r = await run({ ...c, email: 'hy@x.co', confirm: 'index' }); assert.equal(r.code, 0);
  for (const path of [`emailIdx/${h}`, 'accounts/ghost1', 'usernames/hyid', 'loginIds/hyid']) assert.ok(!(await c.db.ref(path).get()).exists(), path);
});
test('v6.14.3: 색인이 가리키는 계정이 Auth 에 살아 있으면 정리하지 않고 UID 안내(code 5)', async () => {
  const h = require('node:crypto').createHash('sha256').update('hy@x.co').digest('hex');
  const c = { db: mkDb({ emailIdx: { [h]: 'u9' } }), auth: mkAuth([{ uid: 'u9', email: 'other@x.co', customClaims: {} }]), log: () => {} };
  assert.equal((await run({ ...c, email: 'hy@x.co', confirm: 'index' })).code, 5); assert.ok((await c.db.ref(`emailIdx/${h}`).get()).exists());
});
