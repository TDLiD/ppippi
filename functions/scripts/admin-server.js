#!/usr/bin/env node
'use strict';
// 내 PC에서 실행하는 관리자 서버(Cloud Functions/Blaze 대체). 관리자 센터가 부르는 4개 함수(adminSignIn, adminRecover,
// adminChangePassword, adminApi)를 HTTP 로 제공한다. 권한 판정·검증·감사 기록은 Cloud Functions 와 같은 lib/admin-core.js 한 곳이다.
//   필수: GOOGLE_APPLICATION_CREDENTIALS(서비스 계정 키 경로), FIREBASE_DATABASE_URL, GCLOUD_PROJECT
//   선택: PORT(기본 8787), ADMIN_ALLOWED_ORIGINS(쉼표 구분, 사이트 주소. localhost 는 항상 허용), FIREBASE_WEB_API_KEY(없으면 공개 웹 키 사용)
//   실행: npm run admin-server   (이 창을 닫으면 서버도 종료된다)
// 보안: 127.0.0.1 에만 바인딩(외부 접속 불가). 서비스 계정 키는 이 PC 에만 있고 브라우저로 나가지 않는다.
const http = require('http');

const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const STATUS = { 'invalid-argument': 400, unauthenticated: 401, 'permission-denied': 403, 'not-found': 404, 'failed-precondition': 412, 'resource-exhausted': 429 };

function makeHandler({ core, auth, sendReset, AdminError, allowedOrigins = [], log = console }) {
  const originOk = (o) => !o || LOCAL_ORIGIN.test(o) || allowedOrigins.includes(o);
  const send = (res, code, body, origin) => {
    const h = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', vary: 'Origin' };
    if (origin) h['access-control-allow-origin'] = origin;
    res.writeHead(code, h); res.end(JSON.stringify(body));
  };
  const ctxOf = async (req) => {
    const m = /^Bearer (.+)$/.exec(req.headers.authorization || ''); if (!m) return null;
    try { const t = await auth.verifyIdToken(m[1], true); return { uid: t.uid, token: t }; } catch { return null; }
  };
  const readBody = (req) => new Promise((ok, no) => {
    let n = 0; const b = [];
    req.on('data', (c) => { n += c.length; if (n > 1_000_000) { no(new Error('TOO_LARGE')); req.destroy(); } else b.push(c); });
    req.on('end', () => { try { ok(b.length ? JSON.parse(Buffer.concat(b).toString('utf8')) : {}); } catch { no(new Error('BAD_JSON')); } });
    req.on('error', no);
  });
  return async function handle(req, res) {
    const origin = req.headers.origin;
    if (!originOk(origin)) return send(res, 403, { error: { code: 'permission-denied', message: 'ORIGIN_NOT_ALLOWED' } });
    if (req.method === 'OPTIONS') {
      const h = { 'access-control-allow-origin': origin || '*', 'access-control-allow-methods': 'POST, GET, OPTIONS', 'access-control-allow-headers': 'content-type, authorization', 'access-control-max-age': '600', vary: 'Origin' };
      if (req.headers['access-control-request-private-network']) h['access-control-allow-private-network'] = 'true';
      res.writeHead(204, h); return res.end();
    }
    const name = String(req.url || '').split('?')[0].replace(/^\//, '');
    if (req.method === 'GET' && name === 'health') return send(res, 200, { ok: true }, origin);
    if (req.method !== 'POST' || !['adminSignIn', 'adminRecover', 'adminChangePassword', 'adminApi'].includes(name)) return send(res, 404, { error: { code: 'not-found', message: 'NO_SUCH_ENDPOINT' } }, origin);
    const ip = req.socket?.remoteAddress || '';
    try {
      const data = await readBody(req);
      let result;
      if (name === 'adminSignIn') result = await core.adminSignIn({ id: data.id, password: data.password, ip });
      else if (name === 'adminRecover') result = await core.adminRecover({ id: data.id, ip }, sendReset);
      else if (name === 'adminChangePassword') {
        const ctx = await ctxOf(req); if (!ctx) return send(res, 401, { error: { code: 'unauthenticated', message: 'LOGIN_REQUIRED' } }, origin);
        result = await core.adminChangePassword(ctx, { newPassword: data.newPassword });
      } else result = await core.call(String(data.action || ''), await ctxOf(req), data.data);
      return send(res, 200, { result: result === undefined ? null : result }, origin);
    } catch (e) {
      if (e instanceof AdminError) return send(res, STATUS[e.code] || 400, { error: { code: e.code, message: e.message } }, origin);
      if (e && (e.message === 'BAD_JSON' || e.message === 'TOO_LARGE')) return send(res, 400, { error: { code: 'invalid-argument', message: 'BAD_INPUT' } }, origin);
      log.error('admin-server internal error', e); return send(res, 500, { error: { code: 'internal', message: 'INTERNAL' } }, origin);
    }
  };
}
module.exports = { makeHandler };

if (require.main === module) {
  const miss = ['GOOGLE_APPLICATION_CREDENTIALS', 'FIREBASE_DATABASE_URL', 'GCLOUD_PROJECT'].filter((k) => !process.env[k]);
  if (miss.length) { console.error(`환경변수 누락: ${miss.join(', ')}`); process.exit(2); }
  process.env.FIREBASE_WEB_API_KEY = process.env.FIREBASE_WEB_API_KEY || 'AIzaSyBzfLAbXUN7d8MyJww2PpaMg58ckNj9lEY'; // 공개 웹 키(비밀 아님): 서버의 비밀번호 검증 호출에 사용
  const admin = require('firebase-admin');
  admin.initializeApp({ databaseURL: process.env.FIREBASE_DATABASE_URL });
  const mod = require('../admin'); // 같은 코어/배선 재사용(Cloud Functions 정의는 로드만 되고 실행되지 않는다)
  const { AdminError } = require('../lib/admin-core');
  const allowed = String(process.env.ADMIN_ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const port = Number(process.env.PORT) || 8787;
  // v5.6.0: 이 서버가 켜져 있는 동안 10분마다 신뢰 정산(보상·경고/제재 만료). 꺼져 있으면 `npm run trust-sweep` 로 수동 실행. (제재 만료 자체는 DB 규칙이 exp 를 보고 직접 처리한다)
  const sweep = () => mod._core.trustSweep({ uid: 'system', id: 'admin-server', role: 'admin' }).then((r) => console.log(`[trust] 정산 회원 ${r.members}명 · 보상 ${r.rewards}`), (e) => console.error('[trust] 정산 실패', e.message));
  setTimeout(sweep, 15000); setInterval(sweep, 10 * 60 * 1000).unref?.();
  http.createServer(makeHandler({ core: mod._core, auth: admin.auth(), sendReset: mod._sendReset, AdminError, allowedOrigins: allowed }))
    .listen(port, '127.0.0.1', () => console.log(`PPIPPI 관리자 서버 실행 중: http://127.0.0.1:${port}  (허용 사이트: localhost${allowed.length ? ', ' + allowed.join(', ') : ''})  종료: Ctrl+C`));
}
