'use strict';
const test = require('node:test'); const assert = require('node:assert/strict');
const { mkDb, mkAuth } = require('./fake.cjs');
const { run, findGuests } = require('../../functions/scripts/purge-guests.js');
const NOW = Date.parse('2026-12-08T00:00:00Z'); const iso = (daysAgo) => new Date(NOW - daysAgo * 86400000).toISOString();
const anon = (uid, daysAgo) => ({ uid, providerData: [], metadata: { creationTime: iso(daysAgo), lastSignInTime: iso(daysAgo), lastRefreshTime: iso(daysAgo) }, customClaims: {} });
const setup = () => {
  const auth = mkAuth([
    anon('gOld1', 90), anon('gOld2', 40), anon('gNew', 2), anon('gRegistered', 90), anon('gAdmin', 90),
    { uid: 'mem1', email: 'a@x.com', providerData: [{ providerId: 'password' }], metadata: { creationTime: iso(90), lastSignInTime: iso(90) }, customClaims: {} },
    { ...anon('gClaim', 90), customClaims: { admin: true } },
  ]);
  const db = mkDb({
    users: { gOld1: { n: 'g1', e: 'm01', u: 'g1', c: 1 }, gOld2: { n: 'g2', e: 'm01', u: 'g2', c: 1 }, gNew: { n: 'g3', e: 'm01', u: 'g3', c: 1 }, gRegistered: { n: 'r', e: 'm01', u: 'r', c: 1 }, mem1: { n: 'm', e: 'm01', u: 'm', c: 1 },
      ghost: { n: 'ghost', e: 'm01', u: 'ghost', c: NOW - 100 * 86400000 } },
    usernames: { rr: 'gRegistered', mm: 'mem1' }, accounts: { mem1: { id: 'mm', em: 'a@x.com', c: 1 } }, adminRoster: { gAdmin: { id: 'adm', role: 'admin' } },
    online: { gOld1: { cc: 'ID', t: NOW - 90 * 86400000, n: 'g1', e: 'm01' } }, locations: { gOld1: { n: 'x' } } });
  return { auth, db };
};
test('미리보기: 오래된 게스트·Auth 없는 찌꺼기만 대상, 정식 가입/관리자/이메일 계정/최근 활동은 제외하고 아무것도 지우지 않는다', async () => {
  const { auth, db } = setup(); const lines = [];
  const r = await run({ db, auth, olderThanDays: 30, now: NOW, log: (s) => lines.push(s) });
  assert.equal(r.preview, true); assert.equal(r.count, 3); // gOld1, gOld2, ghost
  const g = await findGuests({ db, auth, olderThanDays: 30, now: NOW });
  assert.deepEqual(g.guests.map((x) => x.uid).sort(), ['gOld1', 'gOld2', 'ghost']);
  assert.ok(auth._m.has('gOld1') && (await db.ref('users/gOld1').get()).exists());
  assert.match(lines.join('\n'), /DELETE-3-GUESTS/);
});
test('--older-than 0 이면 최근 게스트까지 포함(정식·관리자·이메일 계정은 여전히 제외)', async () => {
  const { auth, db } = setup(); const g = await findGuests({ db, auth, olderThanDays: 0, now: NOW });
  assert.deepEqual(g.guests.map((x) => x.uid).sort(), ['gNew', 'gOld1', 'gOld2', 'ghost']);
});
test('삭제는 확인 문구(대상 수 포함)가 맞을 때만, 정식 회원·관리자는 그대로 보존', async () => {
  const { auth, db } = setup();
  assert.equal((await run({ db, auth, olderThanDays: 30, execute: true, confirm: 'DELETE-9-GUESTS', now: NOW, log: () => {} })).code, 3);
  assert.ok(auth._m.has('gOld1'));
  let rep; const r = await run({ db, auth, olderThanDays: 30, execute: true, confirm: 'DELETE-3-GUESTS', now: NOW, log: () => {}, report: (x) => { rep = x; } });
  assert.equal(r.deleted, 3); assert.equal(r.failed, 0); assert.equal(rep.deleted.length, 3);
  for (const u of ['gOld1', 'gOld2']) { assert.ok(!auth._m.has(u)); assert.ok(!(await db.ref(`users/${u}`).get()).exists()); }
  assert.ok(!(await db.ref('users/ghost').get()).exists()); assert.ok(!(await db.ref('locations/gOld1').get()).exists()); assert.ok(!(await db.ref('online/gOld1').get()).exists());
  for (const u of ['gNew', 'gRegistered', 'gAdmin', 'mem1', 'gClaim']) assert.ok(auth._m.has(u), u);
  assert.ok((await db.ref('users/mem1').get()).exists() && (await db.ref('users/gRegistered').get()).exists());
});
test('잘못된 --older-than 은 거부', async () => {
  const { auth, db } = setup(); assert.equal((await run({ db, auth, olderThanDays: -1, log: () => {} })).code, 2);
});
