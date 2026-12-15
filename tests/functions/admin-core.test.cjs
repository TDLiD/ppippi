'use strict';
const test = require('node:test'); const assert = require('node:assert/strict');
const { createCore, passwordProblem, SETTING_SCHEMA, sha256 } = require('../../functions/lib/admin-core');
const { mkDb, mkAuth } = require('./fake.cjs');
const NOW = 1_800_000_000_000; const ADMIN = { uid: 'adm1', token: { admin: true, role: 'super' } };
function world(extra = {}) {
  const db = mkDb({ adminRoster: { adm1: { id: 'admin', role: 'super' }, mod1: { id: 'mod', role: 'moderator' } },
    users: { u1: { n: 'Ann', e: 'm01', u: 'ann', c: NOW - 1000, cc: 'ID', gd: 'f' }, u2: { n: 'Bob', e: 'm02', u: 'bob', c: NOW - 2000, cc: 'KR' }, adm1: { n: 'Adm', e: 'm01', u: 'admin', c: 1 } },
    accounts: { u1: { id: 'ann', em: 'ann@x.io' } }, usernames: { ann: 'u1', bob: 'u2' }, loginIds: { ann: { u: 'u1' } }, emailIdx: { [sha256('ann@x.io')]: 'u1' },
    friends: { u1: { u2: { n: 'Bob', t: 1 } }, u2: { u1: { n: 'Ann', t: 1 } } }, shares: { u2: { u1: { x: -1 } } },
    userChats: { u1: { c12: { w: 'u2', t: 5 }, g1: { t: 5 } }, u2: { c12: { w: 'u1', t: 5 } } }, chats: { c12: { members: { u1: 1, u2: 1 } }, g1: { g: true, members: { u1: 1, u3: 1 } } },
    messages: { c12: { m1: { f: 'u1', x: 'hi' } }, g1: { m1: { f: 'u1', x: 'yo' } } },
    waves: { u2: { u1: { t: 1 } } }, friendRequests: { u3: { u1: { t: 1 } } }, locations: { u1: { n: 'Ann', g: 'qqguwx', t: NOW } },
    events: { e1: { t: 'Run', h: 'u1', hn: 'Ann', at: NOW + 1, cap: 5, c: 1 }, e2: { t: 'Co', h: 'u2', at: NOW + 1, cap: 5, c: 1 } }, eventJoin: { e1: { u2: { s: 'ok' } }, e2: { u1: { s: 'ok' } } },
    ...extra });
  const auth = mkAuth([{ uid: 'u1', email: 'ann@x.io', providerData: [{ providerId: 'password' }], customClaims: {} }, { uid: 'u2', email: 'bob@x.io', providerData: [{ providerId: 'password' }] },
    { uid: 'adm1', email: 'a@x.io', providerData: [{ providerId: 'password' }], customClaims: { admin: true, role: 'super' } }, { uid: 'mod1', email: 'm@x.io', customClaims: { admin: true, role: 'moderator' } }]);
  const core = createCore({ db, auth, now: () => NOW, ServerValue: { TIMESTAMP: NOW }, config: {} });
  return { db, auth, core, root: () => db._root() };
}
const E = async (p) => { try { await p; return null; } catch (e) { return e.message; } };

test('권한: 비로그인/일반회원/mustChange/명단회수/역할부족 차단', async () => {
  const { core, db } = world();
  assert.equal(await E(core.call('dashboard', null, {})), 'LOGIN_REQUIRED');
  assert.equal(await E(core.call('listMembers', { uid: 'u1', token: {} }, {})), 'NOT_ADMIN');
  assert.equal(await E(core.call('listMembers', { uid: 'u1', token: { admin: false } }, {})), 'NOT_ADMIN'); // 클라이언트 플래그 무의미
  assert.equal(await E(core.call('listMembers', { uid: 'adm1', token: { admin: true, role: 'super', mustChange: true } }, {})), 'PASSWORD_CHANGE_REQUIRED');
  assert.equal(await E(core.call('listMembers', { uid: 'ghost', token: { admin: true, role: 'super' } }, {})), 'ADMIN_REVOKED');
  assert.equal(await E(core.call('setSettings', { uid: 'mod1', token: { admin: true, role: 'moderator' } }, { patch: { 'public.reg': false } })), 'INSUFFICIENT_ROLE');
  assert.equal(await E(core.call('deleteMember', { uid: 'mod1', token: { admin: true, role: 'moderator' } }, { uid: 'u1' })), 'INSUFFICIENT_ROLE');
  assert.equal(await E(core.call('nope', ADMIN, {})), 'NO_SUCH_ACTION');
});
test('회원 삭제: DB 전역 정리 + Auth 삭제 + 감사, 관리자/본인 보호, UID 확인 필요', async () => {
  const { core, auth, root } = world();
  assert.equal(await E(core.call('deleteMember', ADMIN, { uid: 'u1', confirmUid: 'x' })), 'CONFIRM_MISMATCH');
  assert.equal(await E(core.call('deleteMember', ADMIN, { uid: 'adm1', confirmUid: 'adm1' })), 'CANNOT_DELETE_SELF');
  assert.equal(await E(core.call('deleteMember', ADMIN, { uid: 'mod1', confirmUid: 'mod1' })), 'CANNOT_DELETE_ADMIN');
  const r = await core.call('deleteMember', ADMIN, { uid: 'u1', confirmUid: 'u1', reason: 'spam' });
  assert.equal(r.ok, true); assert.equal(r.authDeleted, true);
  const R = root();
  assert.equal(auth._m.has('u1'), false);
  for (const n of ['users', 'accounts', 'locations', 'friends', 'userChats']) assert.equal(R[n]?.u1, undefined, n);
  assert.equal(R.usernames.ann, undefined); assert.equal(R.loginIds?.ann, undefined); assert.equal(R.emailIdx?.[sha256('ann@x.io')], undefined);
  assert.equal(R.friends?.u2?.u1, undefined); assert.equal(R.shares?.u2?.u1, undefined); assert.equal(R.userChats?.u2?.c12, undefined);
  assert.equal(R.chats?.c12, undefined); assert.equal(R.messages?.c12, undefined);          // 1:1 대화 삭제
  assert.equal(R.chats.g1.members.u1, undefined); assert.ok(R.chats.g1.members.u3);          // 그룹은 멤버십만 제거
  assert.equal(R.waves?.u2?.u1, undefined); assert.equal(R.friendRequests?.u3?.u1, undefined);
  assert.equal(R.events?.e1, undefined); assert.equal(R.eventJoin?.e1, undefined); assert.equal(R.eventJoin?.e2?.u1, undefined); assert.ok(R.events.e2);
  const audits = Object.values(R.adminAudit); assert.ok(audits.some((a) => a.a === 'member.delete' && a.tg === 'u1' && a.ok === true && a.by === 'adm1'));
  assert.deepEqual(auth._log.filter((l) => l[0] !== 'update').map((l) => l[0]).slice(0, 2), ['revoke', 'delete']); // 먼저 토큰 폐기 → 마지막에 계정 삭제
});
test('회원 삭제: 재시도 안전(Auth 이미 없음 / DB 일부만 남음)', async () => {
  const { core, auth, root } = world(); auth._m.delete('u2');
  const r = await core.call('deleteMember', ADMIN, { uid: 'u2', confirmUid: 'u2' }); assert.equal(r.authDeleted, false); assert.equal(root().users.u2, undefined);
  assert.equal(await E(core.call('deleteMember', ADMIN, { uid: 'u2', confirmUid: 'u2' })), 'NO_SUCH_MEMBER');
});
test('실패한 쓰기도 감사에 ok:false 로 남는다', async () => {
  const { core, root } = world(); await E(core.call('deleteMember', ADMIN, { uid: 'mod1', confirmUid: 'mod1' }));
  assert.ok(Object.values(root().adminAudit).some((a) => a.a === 'deleteMember' && a.ok === false && a.err === 'CANNOT_DELETE_ADMIN'));
});
test('회원 수정: 허용 필드만, 형식 검증, 식별 필드(u/c/pv) 불가', async () => {
  const { core, root } = world();
  assert.equal(await E(core.call('updateMember', ADMIN, { uid: 'u1', patch: { u: 'hack' } })), 'FIELD_NOT_ALLOWED:u');
  assert.equal(await E(core.call('updateMember', ADMIN, { uid: 'u1', patch: { cc: 'kr' } })), 'INVALID:cc');
  assert.equal(await E(core.call('updateMember', ADMIN, { uid: 'u1', patch: { n: '' } })), 'REQUIRED:n');
  await core.call('updateMember', ADMIN, { uid: 'u1', patch: { n: 'Anna', cc: 'KR' }, reason: 'fix' });
  assert.equal(root().users.u1.n, 'Anna'); assert.equal(root().locations.u1.n, 'Anna');
});
test('회원 생성: 중복 차단, 관리자 권한 미부여, 비밀번호 저장/로그 없음', async () => {
  const { core, auth, root } = world();
  assert.equal(await E(core.call('createMember', ADMIN, { loginId: 'ann', email: 'n@x.io', nickname: 'N' })), 'ID_TAKEN');
  assert.equal(await E(core.call('createMember', ADMIN, { loginId: 'newone', email: 'ann@x.io', nickname: 'N' })), 'EMAIL_TAKEN');
  const r = await core.call('createMember', ADMIN, { loginId: 'newone', email: 'new@x.io', nickname: 'New', mode: 'temp' });
  assert.ok(r.tempPassword && passwordProblem(r.tempPassword) === '' ); assert.notEqual(auth._m.get(r.uid).customClaims?.admin, true);
  assert.equal(root().usernames.newone, r.uid);
  assert.ok(!JSON.stringify(root().adminAudit).includes(r.tempPassword)); assert.ok(!JSON.stringify(root()).includes(r.tempPassword));
});
test('제재: 사유 필수, 관리자·본인 보호, 모더레이터는 정지/영구차단 불가, 위치 즉시 제거, ban 시 Auth 비활성', async () => {
  const { core, auth, root } = world(); const MOD = { uid: 'mod1', token: { admin: true, role: 'moderator' } };
  assert.equal(await E(core.call('moderate', ADMIN, { uid: 'u1', state: 'suspended' })), 'REASON_REQUIRED');
  assert.equal(await E(core.call('moderate', ADMIN, { uid: 'adm1', state: 'review', reason: 'x' })), 'CANNOT_MODERATE_SELF');
  assert.equal(await E(core.call('moderate', ADMIN, { uid: 'mod1', state: 'review', reason: 'x' })), 'CANNOT_MODERATE_ADMIN');
  assert.equal(await E(core.call('moderate', MOD, { uid: 'u1', state: 'banned', reason: 'x' })), 'NEEDS_ADMIN');
  assert.equal(await E(core.call('moderate', ADMIN, { uid: 'u1', state: 'review', reason: 'x', expiresAt: NOW - 1 })), 'BAD_EXPIRY');
  await core.call('moderate', MOD, { uid: 'u1', state: 'review', reason: 'check' }); assert.equal(root().moderation.u1.state, 'review'); assert.equal(root().locations?.u1, undefined);
  await core.call('moderate', ADMIN, { uid: 'u1', state: 'banned', reason: 'abuse', expiresAt: NOW + 5000 });
  assert.equal(auth._m.get('u1').disabled, true); assert.equal(root().moderation.u1.exp, NOW + 5000);
  await core.call('moderate', ADMIN, { uid: 'u1', state: 'active' }); assert.equal(root().moderation?.u1, undefined); assert.equal(auth._m.get('u1').disabled, false);
});
test('설정: 스키마 검증·확인 필요(중요 스위치)·순서 검증·감사 전/후', async () => {
  const { core, root } = world();
  assert.equal(await E(core.call('setSettings', ADMIN, { patch: { 'public.hack': 1 } })), 'UNKNOWN_SETTING:public.hack');
  assert.equal(await E(core.call('setSettings', ADMIN, { patch: { 'public.radiusMax': 5 } })), 'INVALID_SETTING:public.radiusMax');
  assert.equal(await E(core.call('setSettings', ADMIN, { patch: { 'public.maint': true } })), 'CONFIRM_REQUIRED');
  assert.equal(await E(core.call('setSettings', ADMIN, { patch: { 'private.reportSuspend': 2, 'private.reportReview': 3 } })), 'THRESHOLD_ORDER');
  await core.call('setSettings', ADMIN, { patch: { 'public.maint': true, 'public.maintMsg': '점검 중' }, confirm: true, reason: 'deploy' });
  assert.equal(root().settings.public.maint, true);
  const a = Object.values(root().adminAudit).find((x) => x.a === 'settings.update'); assert.equal(a.b['public.maint'], false); assert.equal(a.af['public.maint'], true);
  assert.ok(Object.values(SETTING_SCHEMA).every((s) => ['rules', 'rules+client', 'client', 'function', 'stored'].includes(s.scope)));
});
test('관리자 관리: 마지막 super 회수 불가, 본인 회수 불가, 게스트 승격 불가, super 부여 불가', async () => {
  const { core, auth } = world();
  assert.equal(await E(core.call('manageAdmin', ADMIN, { action: 'revoke', uid: 'adm1' })), 'CANNOT_REVOKE_SELF');
  assert.equal(await E(core.call('manageAdmin', ADMIN, { action: 'grant', uid: 'u2', role: 'super' })), 'BAD_ROLE');
  auth._m.set('g1', { uid: 'g1', providerData: [], customClaims: {} });
  assert.equal(await E(core.call('manageAdmin', ADMIN, { action: 'grant', uid: 'g1', role: 'admin' })), 'MUST_BE_REGISTERED_MEMBER');
  await core.call('manageAdmin', ADMIN, { action: 'grant', uid: 'u2', role: 'admin' }); assert.equal(auth._m.get('u2').customClaims.admin, true);
  const other = { uid: 'u2', token: { admin: true, role: 'admin' } };
  assert.equal(await E(core.call('manageAdmin', other, { action: 'revoke', uid: 'adm1' })), 'INSUFFICIENT_ROLE'); // admin 은 관리자 관리 불가
  assert.equal(await E(core.call('manageAdmin', ADMIN, { action: 'revoke', uid: 'mod1' })), null);
});
test('관리자 로그인: 서버 비밀번호 검증, 동일 오류 응답, 5회 실패 잠금, mustChange 전달', async () => {
  const { db, auth, core } = world();
  await db.ref('adminLoginIds/admin').set({ uid: 'adm1', email: 'a@x.io' }); auth._m.get('adm1').customClaims = { admin: true, role: 'super', mustChange: true };
  const mk = () => createCore({ db, auth, now: () => NOW, fetchFn: async (e, p) => ({ ok: e === 'a@x.io' && p === 'Init-Pass-1', uid: 'adm1' }) });
  const c = mk();
  assert.equal(await E(c.adminSignIn({ id: 'nobody', password: 'x' })), 'BAD_CREDENTIALS');
  assert.equal(await E(c.adminSignIn({ id: 'admin', password: 'wrong' })), 'BAD_CREDENTIALS');
  for (let i = 0; i < 4; i += 1) await E(c.adminSignIn({ id: 'admin', password: 'wrong' }));
  assert.equal(await E(c.adminSignIn({ id: 'admin', password: 'Init-Pass-1' })), 'LOCKED'); // 올바른 비밀번호여도 잠금
  const { db: db2, auth: auth2 } = world(); await db2.ref('adminLoginIds/admin').set({ uid: 'adm1', email: 'a@x.io' }); auth2._m.get('adm1').customClaims = { admin: true, role: 'super', mustChange: true };
  const ok = await createCore({ db: db2, auth: auth2, now: () => NOW, fetchFn: async () => ({ ok: true, uid: 'adm1' }) }).adminSignIn({ id: 'admin', password: 'Init-Pass-1' });
  assert.equal(ok.mustChange, true); assert.ok(ok.customToken.startsWith('tok:adm1')); assert.ok(!JSON.stringify(ok).includes('a@x.io'));
  auth2._m.get('u1').customClaims = {}; await db2.ref('adminLoginIds/ann').set({ uid: 'u1', email: 'ann@x.io' });
  assert.equal(await E(createCore({ db: db2, auth: auth2, now: () => NOW, fetchFn: async () => ({ ok: true, uid: 'u1' }) }).adminSignIn({ id: 'ann', password: 'x' })), 'BAD_CREDENTIALS'); // 클레임 없으면 거부
});
test('비밀번호 변경: 정책·초기값 금지·mustChange 해제·세션 폐기', async () => {
  const { core, auth } = world();
  assert.equal(await E(core.adminChangePassword({ uid: 'adm1', token: { admin: true } }, { newPassword: 'short' })), 'WEAK_PASSWORD:short');
  assert.equal(await E(core.adminChangePassword({ uid: 'adm1', token: { admin: true } }, { newPassword: 'Admin1234!Admin' })), 'WEAK_PASSWORD:common');
  assert.equal(await E(core.adminChangePassword({ uid: 'u1', token: {} }, { newPassword: 'Xk9#mQ2$vLw8' })), 'NOT_ADMIN');
  auth._m.get('adm1').customClaims = { admin: true, role: 'super', mustChange: true };
  const r = await core.adminChangePassword({ uid: 'adm1', token: { admin: true } }, { newPassword: 'Xk9#mQ2$vLw8' });
  assert.equal(r.relogin, true); assert.equal(auth._m.get('adm1').customClaims.mustChange, false); assert.ok(auth._log.some((l) => l[0] === 'revoke' && l[1] === 'adm1'));
});
test('사진/신고/이벤트/위치 액션', async () => {
  const { core, root } = world({ photos: { u1: { d: 'x', t: 1 } }, photoQueue: { u1: { t: 1 } }, reports: { r1: { target: 'u1', by: 'u2', why: 'spam', t: 5 } } });
  await core.call('photoAction', ADMIN, { uid: 'u1', decision: 'remove', reason: 'nsfw' });
  assert.equal(root().photos?.u1, undefined); assert.equal(root().photoQueue?.u1, undefined); assert.equal(root().photoReview.u1.s, 'removed');
  await core.call('reportAction', ADMIN, { id: 'r1', action: 'dismiss' }); assert.equal(root().reportReview.r1.s, 'dismissed');
  assert.equal(await E(core.call('reportAction', ADMIN, { id: 'nope', action: 'dismiss' })), 'NO_SUCH_REPORT');
  await core.call('eventAction', ADMIN, { id: 'e2', action: 'hide' }); assert.equal(root().events.e2.dis, true);
  await core.call('eventAction', ADMIN, { id: 'e2', action: 'cancel' }); assert.equal(root().events?.e2, undefined);
  await core.call('locationAction', ADMIN, { action: 'hideUser', uid: 'u1' }); assert.equal(root().locations?.u1, undefined);
});
test('알림: FCM 미설정/수신자 없음을 정직하게 보고, 실제 성공 수만 기록', async () => {
  const { db, auth } = world({ pushTokens: { u1: { a: { k: 'T1' }, b: { k: 'T2' } } } });
  const none = createCore({ db, auth, now: () => NOW, messaging: null });
  assert.equal((await none.call('sendNotification', ADMIN, { title: 't', body: 'b' })).status, 'not-configured');
  const msg = { sendEachForMulticast: async ({ tokens }) => ({ successCount: 1, failureCount: tokens.length - 1, responses: tokens.map((_, i) => (i ? { success: false, error: { code: 'messaging/registration-token-not-registered' } } : { success: true })) }) };
  const c = createCore({ db, auth, now: () => NOW, messaging: msg });
  const r = await c.call('sendNotification', ADMIN, { title: 't', body: 'b' }); assert.equal(r.sent, 1); assert.equal(r.failed, 1); assert.equal(r.status, 'partial');
  assert.equal(await E(c.call('sendNotification', ADMIN, { title: 't', body: 'b', url: 'https://evil.example' })), 'BAD_URL');
});
test('목록/상세: 모더레이터는 이메일 비노출, 페이지네이션 커서 동작, 감사 열람 기록', async () => {
  const { core, root } = world();
  const MOD = { uid: 'mod1', token: { admin: true, role: 'moderator' } };
  const a = await core.call('listMembers', ADMIN, { limit: 5 }); assert.ok(a.rows.find((r) => r.uid === 'u1').email === 'ann@x.io');
  const m = await core.call('listMembers', MOD, { limit: 5 }); assert.ok(m.rows.every((r) => r.email === ''));
  const q = await core.call('listMembers', ADMIN, { q: 'Ann' }); assert.equal(q.rows[0].uid, 'u1');
  const d = await core.call('getMember', MOD, { uid: 'u1' }); assert.equal(d.auth.email, ''); assert.equal(d.counts.friends, 1);
  assert.ok(Object.values(root().adminAudit).some((x) => x.a === 'view.getMember' && x.by === 'mod1'));
});
test('속도 제한', async () => {
  const { core } = world(); let err = null;
  for (let i = 0; i < 40 && !err; i += 1) err = await E(core.call('deleteMember', ADMIN, { uid: 'x', confirmUid: 'y' }));
  assert.ok(['CONFIRM_MISMATCH', 'RATE_LIMITED'].includes(err)); let last; for (let i = 0; i < 12; i += 1) last = await E(core.call('deleteMember', ADMIN, { uid: 'x', confirmUid: 'y' })); assert.equal(last, 'RATE_LIMITED');
});
test('비밀번호 복구: 존재 여부와 무관하게 동일 응답, 등록 이메일로만 발송, 감사 기록', async () => {
  const { db, auth, core, root } = world(); await db.ref('adminLoginIds/admin').set({ uid: 'adm1', email: 'a@x.io' });
  const sent = []; const send = async (e) => { sent.push(e); return true; };
  assert.deepEqual(await core.adminRecover({ id: 'nobody' }, send), { ok: true }); assert.deepEqual(await core.adminRecover({ id: 'admin' }, send), { ok: true });
  assert.deepEqual(sent, ['a@x.io']); assert.ok(Object.values(root().adminAudit).some((a) => a.a === 'admin.recover'));
});

// ───────── v6.7.0 ─────────
test('v6.7: 대시보드 lite 는 캐시만 돌려주고, 브라우저 재집계는 서버 스냅샷(Auth) 값을 0 으로 덮지 않는다', async () => {
  const snap = { at: NOW - 60_000, srv: true, srvAt: NOW - 60_000, measured: { accounts: 9, guests: 3, disabled: 0, dau: 7, wau: 8, mau: 9, admins: 1 }, regDaily: { '2027-01-01': { m: 1, g: 2 } }, members: { total: 9 }, social: {}, safety: {}, location: {}, countries: {}, gender: {} };
  const { core, root } = world({ stats: { summary: snap } });
  const lite = await core.call('dashboard', ADMIN, { lite: true });
  assert.equal(lite.summary.measured.dau, 7); assert.equal(lite.daily, undefined); // 추가 읽기 없음
  // 브라우저 모드(Admin Auth 없음)에서 강제 새로고침 → 직전 서버 스냅샷의 Auth 값 유지 + srv 표시 유지
  const db = world({ stats: { summary: { ...snap, at: NOW - 10 * 3600_000 } } });
  const authStub = { listUsers: async () => { throw Object.assign(new Error('x'), { code: 'unavailable' }); } };
  const core2 = createCore({ db: db.db, auth: authStub, now: () => NOW, ServerValue: { TIMESTAMP: NOW }, config: { browserMode: true } });
  const d = await core2.call('dashboard', ADMIN, { refresh: true });
  assert.equal(d.summary.measured.dau, 7); assert.equal(d.summary.srv, true); assert.equal(d.summary.authUnavailable, false);
  assert.ok(root().stats.summary.at > 0);
});
test('v6.7: 브라우저 재집계만 있고 서버 스냅샷이 없으면 srv=false(화면이 0 대신 — 표시)', async () => {
  const db = world(); const authStub = { listUsers: async () => { throw Object.assign(new Error('x'), { code: 'unavailable' }); } };
  const core2 = createCore({ db: db.db, auth: authStub, now: () => NOW, ServerValue: { TIMESTAMP: NOW }, config: { browserMode: true } });
  const d = await core2.call('dashboard', ADMIN, { refresh: true }); assert.equal(d.summary.srv, false); assert.equal(d.summary.authUnavailable, true);
});
test('v6.7: 신고 메모·담당자는 상태를 유지하고, 담당 \'me\' 는 서버가 관리자 ID 로 채운다', async () => {
  const { core, root } = world({ reports: { r9: { target: 'u2', by: 'u1', why: 'spam', t: NOW - 30 * 3600_000 } } });
  const l = await core.call('listReports', ADMIN, { status: 'open' }); assert.equal(l.rows.find((r) => r.id === 'r9').ageH, 30);
  await core.call('reportAction', ADMIN, { id: 'r9', action: 'reviewing', reason: 'x' });
  await core.call('reportAction', ADMIN, { id: 'r9', action: 'note', note: '  증거 확인 필요  ', assignee: 'me', reason: 'memo' });
  const rv = root().reportReview.r9; assert.equal(rv.s, 'reviewing'); assert.equal(rv.n, '증거 확인 필요'); assert.equal(rv.as, 'admin');
  const l2 = await core.call('listReports', ADMIN, { status: 'open' }); const row = l2.rows.find((r) => r.id === 'r9'); assert.equal(row.note, '증거 확인 필요'); assert.equal(row.as, 'admin');
  assert.equal(await E(core.call('reportAction', ADMIN, { id: 'r9', action: 'bogus' })), 'BAD_ACTION');
});
test('v6.7: 위치 목록은 실제 공유 중인 국가 목록(ccs)을 준다 / 뉴스 상태는 국가별 갱신·정체 판단 재료를 준다', async () => {
  const { core } = world({ locations: { u1: { n: 'Ann', g: 'qqguwx', t: NOW, cc: 'ID' }, u2: { n: 'Bob', g: 'wydm9q', t: NOW, cc: 'US' } },
    newsCache: { ID: { t: NOW - 1000, lt: NOW - 2000, list: [{ t: 'a' }, { t: 'b' }], loc: [{ t: 'c' }] } }, systemJobs: { refreshNews: { t: NOW - 500, ok: true } } });
  const loc = await core.call('listLocations', ADMIN, { cc: 'US' }); assert.deepEqual(loc.ccs, ['ID', 'US']); assert.equal(loc.rows.length, 1);
  const n = await core.call('newsStatus', ADMIN, {}); assert.equal(n.rows[0].cc, 'ID'); assert.equal(n.rows[0].n, 2); assert.equal(n.rows[0].nl, 1); assert.equal(n.newest, NOW - 1000); assert.equal(n.job.ok, true);
  assert.equal(await E(core.call('newsStatus', { uid: 'mod1', token: { admin: true, role: 'moderator' } }, {})), 'INSUFFICIENT_ROLE');
});
test('v6.7: 집계 스냅샷 스크립트는 Auth 포함 집계를 stats/summary 에 srv:true 로 저장하고 작업 기록을 남긴다', async () => {
  const { db, auth, root } = world(); const { run } = require('../../functions/scripts/snapshot-stats.js');
  const s = await run({ db, auth, ServerValue: { TIMESTAMP: NOW }, now: () => NOW, log: () => {} });
  assert.equal(s.srv, true); assert.equal(root().stats.summary.srv, true); assert.equal(root().systemJobs.snapshotStats.ok, true);
});
