'use strict';
// PPIPPI 관리자 센터 — Cloud Functions 배선 (v5.0.0). ⚠ 미배포·미검증: `firebase deploy --only functions` 후 스테이징에서 먼저 확인.
// 권한 판정은 lib/admin-core.js 의 call() 한 곳: Firebase ID 토큰 커스텀 클레임(admin===true) + 서버 명단(adminRoster) 이중 확인.
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');
const { createCore, AdminError } = require('./lib/admin-core');

const REGION = 'asia-southeast1';
const db = admin.database();
const WEB_API_KEY = () => process.env.FIREBASE_WEB_API_KEY || ''; // 공개 웹 API 키(비밀 아님) — 서버 측 비밀번호 확인 전용

// identitytoolkit REST: 서버가 비밀번호를 직접 검증(이메일은 서버 안에서만 사용, 클라이언트로 나가지 않음)
async function verifyPassword(email, password) {
  const key = WEB_API_KEY(); if (!key) return { ok: false };
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(key)}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: false }) });
  if (!res.ok) return { ok: false };
  const j = await res.json(); return { ok: !!j.localId, uid: j.localId };
}
async function sendReset(email) {
  const key = WEB_API_KEY(); if (!key) return false;
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${encodeURIComponent(key)}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ requestType: 'PASSWORD_RESET', email }) });
  return res.ok;
}
const core = createCore({ db, auth: admin.auth(), messaging: admin.messaging(), ServerValue: admin.database.ServerValue, fetchFn: verifyPassword,
  config: { initialPassword: '', region: REGION, revision: process.env.K_REVISION || null, deployedVersion: '5.0.0' } });
exports._core = core;
exports._sendReset = sendReset; // 내 PC 관리자 서버(scripts/admin-server.js)가 같은 코어를 재사용한다

const toHttps = (e) => {
  if (e instanceof AdminError) return new HttpsError(e.code, e.message);
  console.error('admin internal error', e); return new HttpsError('internal', 'INTERNAL');
};
const opts = { region: REGION, enforceAppCheck: false /* App Check 설정 후 true */, cors: true };

exports.adminSignIn = onCall(opts, async (req) => {
  try { return await core.adminSignIn({ id: req.data?.id, password: req.data?.password, ip: req.rawRequest?.ip || '' }); } catch (e) { throw toHttps(e); }
});
exports.adminChangePassword = onCall(opts, async (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'LOGIN_REQUIRED');
  try { return await core.adminChangePassword({ uid: req.auth.uid, token: req.auth.token }, { newPassword: req.data?.newPassword }); } catch (e) { throw toHttps(e); }
});
exports.adminApi = onCall({ ...opts, timeoutSeconds: 120, memory: '512MiB' }, async (req) => {
  try { return await core.call(String(req.data?.action || ''), req.auth ? { uid: req.auth.uid, token: req.auth.token } : null, req.data?.data); } catch (e) { throw toHttps(e); }
});
exports.adminRecover = onCall(opts, async (req) => {
  try { return await core.adminRecover({ id: req.data?.id, ip: req.rawRequest?.ip || '' }, sendReset); } catch (e) { throw toHttps(e); }
});
