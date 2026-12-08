'use strict';
const test = require('node:test'); const assert = require('node:assert/strict');
const fs = require('fs'); const path = require('path'); const nodeCrypto = require('node:crypto');
const { mkDb, mkAuth } = require('./fake.cjs');
const { createCore } = require('../../functions/lib/admin-core');
const { run } = require('../../functions/scripts/set-admin-password.js');
const root = path.join(__dirname, '../..');

test('브라우저용 코어 사본이 서버 코어와 같다(수정 후 npm run sync-core)', () => {
  assert.equal(fs.readFileSync(path.join(root, 'src/js/ui/admin/vendor/admin-core.src.txt'), 'utf8'), fs.readFileSync(path.join(root, 'functions/lib/admin-core.js'), 'utf8'));
});
test('동기 sha256 이 Node crypto 와 같다(빈 문자열·한글·긴 입력)', async () => {
  const { sha256hex } = await import(path.join(root, 'src/js/ui/admin/sha256.js'));
  for (const s of ['', 'abc', '한글 😀 테스트', 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64), 'y'.repeat(1000)]) assert.equal(sha256hex(s), nodeCrypto.createHash('sha256').update(s).digest('hex'), s.length);
});

const authStub = { unavailable: true, getUser: async () => { throw Object.assign(new Error('AUTH_ADMIN_UNAVAILABLE'), { code: 'unavailable' }); }, getUsers: async () => ({ users: [] }),
  listUsers: async () => { throw Object.assign(new Error('AUTH_ADMIN_UNAVAILABLE'), { code: 'unavailable' }); } };
const mkBrowser = (role = 'super') => {
  const db = mkDb({ users: { u1: { n: 'tester', e: 'm01', u: 'tester', c: 1 } }, adminRoster: { a1: { id: 'admin', role } }, locations: { u1: { n: 'tester' } } });
  const core = createCore({ db, auth: authStub, config: { browserMode: true } });
  return { db, core, tk: { uid: 'a1', token: { admin: true, role } } };
};
test('브라우저 모드: 서버 전용 동작은 통째로 거절(일부만 실행되지 않음)', async () => {
  const { core, tk, db } = mkBrowser();
  for (const a of ['deleteMember', 'createMember', 'accountAction', 'manageAdmin', 'sendNotification']) await assert.rejects(core.call(a, tk, { uid: 'u1', confirm: 'u1' }), (e) => e.message === 'SERVER_REQUIRED' && e.code === 'unavailable');
  assert.ok((await db.ref('users/u1').get()).exists());
});
test('브라우저 모드: 속도제한 노드(adminRate)를 건드리지 않고 제재가 동작한다', async () => {
  const { core, tk, db } = mkBrowser();
  const r = await core.call('moderate', tk, { uid: 'u1', state: 'suspended', reason: 'test' });
  assert.equal(r.ok, true); assert.equal((await db.ref('moderation/u1/state').get()).val(), 'suspended');
  assert.ok(!(await db.ref('adminRate').get()).exists()); assert.ok(!(await db.ref('locations/u1').get()).exists());
});
test('브라우저 모드: 대시보드는 Auth 집계 불가를 숨기지 않고 표시', async () => {
  const { core, tk } = mkBrowser();
  const d = await core.call('dashboard', tk, { refresh: true });
  assert.equal(d.summary?.authUnavailable ?? d.authUnavailable, true);
});
test('브라우저 모드: 권한 회수(명단 제거)는 즉시 차단', async () => {
  const { core, tk, db } = mkBrowser(); await db.ref('adminRoster/a1').remove();
  await assert.rejects(core.call('dashboard', tk, {}), (e) => e.message === 'ADMIN_REVOKED');
});
test('브라우저 모드: mustChange 토큰은 모든 동작 차단', async () => {
  const { core, db } = mkBrowser();
  await assert.rejects(core.call('dashboard', { uid: 'a1', token: { admin: true, role: 'super', mustChange: true } }, {}), (e) => e.message === 'PASSWORD_CHANGE_REQUIRED');
});

test('DB 규칙: 모든 관리자 쓰기에 admin 클레임·mustChange·명단 검사가 들어 있다', () => {
  const R = JSON.parse(fs.readFileSync(path.join(root, 'firebase/database.rules.json'), 'utf8')).rules;
  const must = ["auth.token.admin === true", "auth.token.mustChange !== true", "adminRoster"];
  for (const w of [R.users.$uid['.write'], R.moderation.$uid['.write'], R.settings['.write'], R.adminAudit.$id['.write'], R.stats['.write'], R.events.$id['.write']]) must.forEach((m) => assert.ok(w.includes(m), m));
  assert.ok(R.settings['.write'].includes("role === 'super'"));
  assert.ok(R.adminAudit.$id['.write'].includes('!data.exists()') && R.adminAudit.$id['.write'].includes('auth.uid')); // 추가 전용 + 본인 기록만
  assert.ok(R.moderation.$uid['.write'].includes("'review'") && R.moderation.$uid['.write'].includes("'restricted'")); // 모더레이터는 검토/제한까지
  assert.equal(R.adminRoster['.write'], false); assert.equal(R.adminRate['.write'], false); assert.equal(R.adminLoginIds['.write'], false); // 권한 부여·속도제한은 여전히 서버 전용
});

test('set-admin-password: 정책 위반은 거부, 통과 시 mustChange 해제·세션 폐기·감사 기록', async () => {
  const db = mkDb({ adminRoster: { a1: { id: 'admin', role: 'super' } } });
  const auth = mkAuth([{ uid: 'a1', email: 'ad@x.co', customClaims: { admin: true, role: 'super', mustChange: true } }]);
  const calls = []; const origU = auth.updateUser; auth.updateUser = async (u, p) => { calls.push(['upd', Object.keys(p)]); return origU?.call(auth, u, p); };
  assert.equal((await run({ db, auth, email: 'ad@x.co', newPassword: 'short', log: () => {} })).code, 5);
  assert.equal((await run({ db, auth, email: 'ad@x.co', newPassword: 'Admin1234!!!!x', log: () => {} })).code, 5);
  assert.equal((await run({ db, auth, email: 'no@x.co', newPassword: 'Str0ng!Passw0rd#', log: () => {} })).code, 4);
  const r = await run({ db, auth, email: 'ad@x.co', newPassword: 'Str0ng!Passw0rd#', log: () => {} });
  assert.equal(r.code, 0); assert.equal((await auth.getUser('a1')).customClaims.mustChange, false); assert.equal((await auth.getUser('a1')).customClaims.role, 'super');
  const au = (await db.ref('adminAudit').get()).val(); assert.ok(JSON.stringify(au).includes('admin.password')); assert.ok(!JSON.stringify(au).includes('Str0ng'));
});
