'use strict';
// 내 PC 관리자 서버(HTTP) — 실제 listen 으로 CORS/인증/오류 매핑/삭제 흐름을 검증한다(메모리 DB/Auth, 실제 Firebase 아님).
const test = require('node:test'); const assert = require('node:assert/strict'); const http = require('node:http');
const { createCore, AdminError } = require('../../functions/lib/admin-core');
const { makeHandler } = require('../../functions/scripts/admin-server.js');
const { mkDb, mkAuth } = require('./fake.cjs');
async function up(allowed = []) {
  const db = mkDb({ adminRoster: { adm1: { id: 'admin', role: 'super' } }, users: { u1: { n: 'Ann', u: 'ann', e: 'm01', c: 1 }, adm1: { n: 'Adm' } }, usernames: { ann: 'u1' }, adminLoginIds: { admin: { uid: 'adm1', email: 'a@x.io' } } });
  const auth = mkAuth([{ uid: 'u1', email: 'ann@x.io', customClaims: {} }, { uid: 'adm1', email: 'a@x.io', customClaims: { admin: true, role: 'super' } }]);
  const tokens = { ADMIN: { uid: 'adm1', admin: true, role: 'super' }, MEMBER: { uid: 'u1' }, MUST: { uid: 'adm1', admin: true, role: 'super', mustChange: true } };
  auth.verifyIdToken = async (t) => { if (!tokens[t]) throw new Error('bad'); return tokens[t]; };
  const core = createCore({ db, auth, now: () => 1_800_000_000_000, ServerValue: { TIMESTAMP: 1 }, config: {}, fetchFn: async (e, p) => (e === 'a@x.io' && p === 'Right-Pass-1234' ? { ok: true, uid: 'adm1' } : { ok: false }) });
  auth.createCustomToken = async (uid) => `ct-${uid}`;
  const srv = http.createServer(makeHandler({ core, auth, sendReset: async () => true, AdminError, allowedOrigins: allowed, log: { error() {} } }));
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const call = (name, body, { token, origin, method = 'POST' } = {}) => fetch(`http://127.0.0.1:${port}/${name}`, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...(origin ? { origin } : {}) }, body: method === 'POST' ? JSON.stringify(body || {}) : undefined }).then(async (r) => ({ s: r.status, h: r.headers, j: await r.json().catch(() => null) }));
  return { db, auth, call, close: () => srv.close() };
}
test('health + 없는 엔드포인트', async () => { const s = await up(); try {
  assert.equal((await s.call('health', null, { method: 'GET' })).j.ok, true);
  assert.equal((await s.call('nope', {})).s, 404);
} finally { s.close(); } });
test('CORS: 허용 출처만, 외부 사이트 거부, PNA 사전요청', async () => { const s = await up(['https://site.example']); try {
  assert.equal((await s.call('health', null, { method: 'GET', origin: 'https://evil.example' })).s, 403);
  const ok = await s.call('health', null, { method: 'GET', origin: 'https://site.example' }); assert.equal(ok.s, 200); assert.equal(ok.h.get('access-control-allow-origin'), 'https://site.example');
  assert.equal((await s.call('health', null, { method: 'GET', origin: 'http://localhost:5173' })).s, 200);
} finally { s.close(); } });
test('사전요청(OPTIONS): 사설망 접근 허용 헤더는 허용 출처에만', async () => {
  const db = mkDb({}); const auth = mkAuth([]); const core = createCore({ db, auth, now: () => 1, ServerValue: { TIMESTAMP: 1 }, config: {} });
  const srv = http.createServer(makeHandler({ core, auth, sendReset: async () => true, AdminError, allowedOrigins: ['https://site.example'], log: { error() {} } }));
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const port = srv.address().port;
  const opt = (origin) => new Promise((ok) => { const rq = http.request({ host: '127.0.0.1', port, method: 'OPTIONS', path: '/adminApi', headers: { origin, 'access-control-request-method': 'POST', 'access-control-request-private-network': 'true' } }, (r) => { r.resume(); ok({ s: r.statusCode, h: r.headers }); }); rq.end(); });
  try {
    const good = await opt('https://site.example'); assert.equal(good.s, 204); assert.equal(good.h['access-control-allow-private-network'], 'true'); assert.equal(good.h['access-control-allow-origin'], 'https://site.example');
    assert.equal((await opt('https://evil.example')).s, 403);
  } finally { srv.close(); }
});
test('인증: 토큰 없음/일반회원/mustChange 거부, 관리자 허용', async () => { const s = await up(); try {
  assert.equal((await s.call('adminApi', { action: 'dashboard' })).j.error.message, 'LOGIN_REQUIRED');
  assert.equal((await s.call('adminApi', { action: 'dashboard' }, { token: 'garbage' })).j.error.message, 'LOGIN_REQUIRED');
  const m = await s.call('adminApi', { action: 'listMembers', data: {} }, { token: 'MEMBER' }); assert.equal(m.s, 403); assert.equal(m.j.error.message, 'NOT_ADMIN');
  assert.equal((await s.call('adminApi', { action: 'listMembers', data: {} }, { token: 'MUST' })).j.error.message, 'PASSWORD_CHANGE_REQUIRED');
  const ok = await s.call('adminApi', { action: 'whoami' }, { token: 'ADMIN' }); assert.equal(ok.s, 200); assert.ok(ok.j.result);
} finally { s.close(); } });
test('로그인: 올바른 비밀번호만 커스텀 토큰, 틀리면 거부', async () => { const s = await up(); try {
  const bad = await s.call('adminSignIn', { id: 'admin', password: 'wrong' }); assert.equal(bad.s >= 400, true); assert.equal(bad.j.error.message, 'BAD_CREDENTIALS');
  const ok = await s.call('adminSignIn', { id: 'admin', password: 'Right-Pass-1234' }); assert.equal(ok.s, 200); assert.equal(ok.j.result.customToken, 'ct-adm1');
  assert.equal((await s.call('adminChangePassword', { newPassword: 'x' })).s, 401);
} finally { s.close(); } });
test('회원 삭제가 HTTP 경로로도 Auth+DB 함께 처리되고 관리자는 보호', async () => { const s = await up(); try {
  assert.equal((await s.call('adminApi', { action: 'deleteMember', data: { uid: 'u1', confirmUid: 'zz' } }, { token: 'ADMIN' })).j.error.message, 'CONFIRM_MISMATCH');
  assert.equal((await s.call('adminApi', { action: 'deleteMember', data: { uid: 'adm1', confirmUid: 'adm1' } }, { token: 'ADMIN' })).j.error.message, 'CANNOT_DELETE_SELF');
  const r = await s.call('adminApi', { action: 'deleteMember', data: { uid: 'u1', confirmUid: 'u1', reason: 'test' } }, { token: 'ADMIN' }); assert.equal(r.j.result.authDeleted, true);
  assert.ok(!(await s.db.ref('users/u1').get()).exists()); await assert.rejects(s.auth.getUser('u1'));
  let n = 0; (await s.db.ref('adminAudit').get()).forEach(() => { n++; }); assert.ok(n >= 1);
} finally { s.close(); } });
