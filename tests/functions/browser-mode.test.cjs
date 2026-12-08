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

test('v5.2.6 브라우저 모드: Auth 조회가 불가해도 accounts 에서 아이디·이메일을 보여 준다(moderator 는 이메일 숨김)', async () => {
  const mk = (role) => {
    const db = mkDb({ users: { u1: { n: 'tester', e: 'm01', u: 'tester', c: 2 }, g1: { n: 'guest', e: 'm01', u: 'guest', c: 1 } }, accounts: { u1: { id: 'kim_01', em: 'kim@example.com', c: 5 } }, emailIdx: {}, adminRoster: { a1: { id: 'admin', role } } });
    return { core: createCore({ db, auth: authStub, config: { browserMode: true } }), tk: { uid: 'a1', token: { admin: true, role } } };
  };
  const { core, tk } = mk('super');
  const l = await core.call('listMembers', tk, {});
  const u1 = l.rows.find((r) => r.uid === 'u1'); const g1 = l.rows.find((r) => r.uid === 'g1');
  assert.equal(u1.email, 'kim@example.com'); assert.equal(u1.loginId, 'kim_01'); assert.equal(u1.guest, false);
  assert.equal(g1.guest, true); assert.equal(g1.email, '');
  const m = await core.call('getMember', tk, { uid: 'u1' });
  assert.equal(m.loginId, 'kim_01'); assert.equal(m.auth.email, 'kim@example.com');
  const mod = mk('moderator'); const lm = await mod.core.call('listMembers', mod.tk, {});
  assert.equal(lm.rows.find((r) => r.uid === 'u1').email, ''); assert.equal(lm.rows.find((r) => r.uid === 'u1').loginId, 'kim_01');
});

test('v5.2.7 accounts 읽기가 규칙으로 거절돼도 회원 목록은 실패하지 않는다(이메일·ID 만 빈칸)', async () => {
  const db = mkDb({ users: { u1: { n: 'tester', e: 'm01', u: 'tester', c: 2 } }, adminRoster: { a1: { id: 'admin', role: 'super' } } });
  const orig = db.ref.bind(db); db.ref = (p) => { const r = orig(p); if (String(p).startsWith('accounts/')) return { ...r, get: async () => { throw new Error('PERMISSION_DENIED'); } }; return r; };
  const core = createCore({ db, auth: authStub, config: { browserMode: true } });
  const l = await core.call('listMembers', { uid: 'a1', token: { admin: true, role: 'super' } }, {});
  assert.equal(l.rows.length, 1); assert.equal(l.rows[0].email, '');
});

test('v5.2.8 정식 회원/게스트 구분: 필터·통계(usernames 기준, accounts 읽기 불가여도 동작)', async () => {
  const db = mkDb({ users: { u1: { n: 'a', e: 'm01', u: 'a', c: 3 }, u2: { n: 'b', e: 'm01', u: 'b', c: 2 }, g1: { n: 'g', e: 'm01', u: 'g', c: 1 } }, usernames: { kim_a: 'u1', lee_b: 'u2' }, adminRoster: { a1: { id: 'admin', role: 'super' } } });
  const core = createCore({ db, auth: authStub, config: { browserMode: true } }); const tk = { uid: 'a1', token: { admin: true, role: 'super' } };
  assert.deepEqual(await core.call('memberStats', tk, {}), { total: 4, registered: 3, guests: 1 });
  const m = await core.call('listMembers', tk, { filter: 'member' }); assert.deepEqual(m.rows.map((r) => r.uid).sort(), ['a1', 'u1', 'u2']);
  const g = await core.call('listMembers', tk, { filter: 'guest' }); assert.deepEqual(g.rows.map((r) => r.uid), ['g1']);
});

test('v5.2.9 같은 IP 의 게스트는 한 줄로 묶고(정식 회원은 묶지 않음) 최근 접속 국가를 보여 준다', async () => {
  const H1 = 'a'.repeat(64), H2 = 'b'.repeat(64);
  const db = mkDb({
    users: { g1: { n: 'g1', e: 'm01', u: 'g1', c: 5 }, g2: { n: 'g2', e: 'm01', u: 'g2', c: 4 }, g3: { n: 'g3', e: 'm01', u: 'g3', c: 3 }, m1: { n: 'm1', e: 'm01', u: 'm1', c: 2 }, m2: { n: 'm2', e: 'm01', u: 'm2', c: 1 } },
    usernames: { mm1: 'm1', mm2: 'm2' },
    ipLog: { g1: { h: H1, cc: 'ID', t: 1 }, g2: { h: H1, cc: 'ID', t: 2 }, g3: { h: H2, cc: 'KR', t: 3 }, m1: { h: H1, cc: 'ID', t: 4 }, m2: { h: H1, cc: 'ID', t: 5 } },
    adminRoster: { a1: { id: 'admin', role: 'super' } } });
  const core = createCore({ db, auth: authStub, config: { browserMode: true } }); const tk = { uid: 'a1', token: { admin: true, role: 'super' } };
  const l = await core.call('listMembers', tk, {}); const ids = l.rows.map((r) => r.uid).sort();
  assert.deepEqual(ids, ['g1', 'g3', 'm1', 'm2']); // g2 는 g1 과 같은 IP → 묶음
  const g1 = l.rows.find((r) => r.uid === 'g1'); assert.equal(g1.ipGroup, 2); assert.equal(g1.ipCc, 'ID');
  assert.equal(l.rows.find((r) => r.uid === 'm1').ipGroup, undefined); // 같은 IP 의 정식 회원은 묶지도, 묶음 수에 세지도 않는다
  const s = await core.call('listMembers', tk, { q: 'g2' }); assert.equal(s.rows.length, 1); // 검색은 묶지 않음
});

test('v5.2.11 프로필(users)이 없는 정식 가입자도 정식 회원 목록·수에 포함된다', async () => {
  const db = mkDb({ users: { u1: { n: 'a', e: 'm01', u: 'a', c: 3 }, g1: { n: 'g', e: 'm01', u: 'g', c: 1 } }, usernames: { aa: 'u1', bb: 'u2' }, accounts: { u2: { id: 'bb', em: 'b@x.com', c: 9 } }, adminRoster: { a1: { id: 'admin', role: 'super' } } });
  const core = createCore({ db, auth: authStub, config: { browserMode: true } }); const tk = { uid: 'a1', token: { admin: true, role: 'super' } };
  assert.deepEqual(await core.call('memberStats', tk, {}), { total: 4, registered: 3, guests: 1 });
  const l = await core.call('listMembers', tk, { filter: 'member' });
  assert.deepEqual(l.rows.map((r) => r.uid).sort(), ['a1', 'u1', 'u2']);
  const u2 = l.rows.find((r) => r.uid === 'u2'); assert.equal(u2.np, true); assert.equal(u2.loginId, 'bb'); assert.equal(u2.email, 'b@x.com');
});

test('v5.2.15: 관리자·소셜 로그인(ipLog.p)은 게스트가 아니고, 익명은 게스트로 남는다', async () => {
  const db = mkDb({ users: { a1: { n: 'PPIPPI Admin', c: 1 }, g1: { n: 'James Kim', c: 2 }, x1: { n: 'guest', c: 3 }, r1: { n: 'reg', c: 4 } },
    adminRoster: { a1: { id: 'admin', role: 'super' } }, usernames: { reg: 'r1' }, ipLog: { g1: { h: 'a'.repeat(64), cc: 'ID', t: 1, p: 'google' }, x1: { h: 'b'.repeat(64), cc: 'ZZ', t: 1, p: 'anonymous' } } });
  const core = createCore({ db, auth: authStub, config: { browserMode: true } });
  const tk = { uid: 'a1', token: { admin: true, role: 'super' } };
  const r = await core.call('listMembers', tk, { filter: 'all' });
  const by = Object.fromEntries(r.rows.map((x) => [x.uid, x]));
  assert.equal(by.a1.guest, false); assert.equal(by.a1.isAdmin, true);
  assert.equal(by.g1.guest, false); assert.equal(by.r1.guest, false); assert.equal(by.x1.guest, true);
  const st = await core.call('memberStats', tk, {});
  assert.equal(st.guests, 1); assert.equal(st.registered, 3);
});
