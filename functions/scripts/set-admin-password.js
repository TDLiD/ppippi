#!/usr/bin/env node
'use strict';
// 일회성/수시: 관리자 비밀번호를 정책에 맞는 새 값으로 바꾸고 mustChange 를 해제한다(브라우저 직접 모드에서 필요 — 클레임은 Admin SDK 로만 바꿀 수 있다).
//   필수 환경변수: ADMIN_LOGIN_EMAIL, NEW_ADMIN_PASSWORD, FIREBASE_DATABASE_URL, GCLOUD_PROJECT, GOOGLE_APPLICATION_CREDENTIALS
//   새 비밀번호는 화면/로그/DB 어디에도 출력·저장하지 않는다. 실행 후 환경변수를 지운다.
const { createCore, passwordProblem } = require('../lib/admin-core');

async function run({ db, auth, email, newPassword, initialPassword, log = console.log, now = () => Date.now() }) {
  const user = await auth.getUserByEmail(email).catch(() => null);
  if (!user || user.customClaims?.admin !== true) { log('해당 이메일의 관리자 계정이 없습니다.'); return { code: 4 }; }
  const roster = (await db.ref(`adminRoster/${user.uid}`).get()).val();
  if (!roster) { log('서버 관리자 명단에 없는 계정입니다(권한 회수됨).'); return { code: 3 }; }
  const problem = passwordProblem(newPassword, { loginId: roster.id, initial: initialPassword });
  if (problem) { log(`비밀번호 정책 위반(${problem}): 12자 이상, 대/소문자·숫자·특수문자 포함, admin/ppippi/password/1234 및 아이디 포함 금지, 초기 비밀번호와 달라야 합니다.`); return { code: 5 }; }
  await auth.updateUser(user.uid, { password: newPassword });
  await auth.setCustomUserClaims(user.uid, { ...(user.customClaims || {}), mustChange: false });
  await auth.revokeRefreshTokens(user.uid);
  await db.ref(`adminRoster/${user.uid}/pwAt`).set(now());
  await createCore({ db, auth, now }).audit({ uid: user.uid, id: roster.id }, { a: 'admin.password', tg: user.uid, rs: 'set via PC script' });
  log('완료: 새 비밀번호가 설정되었고 초기 비밀번호 강제 변경이 해제되었습니다. 이제 이메일과 새 비밀번호로 로그인하세요.');
  return { code: 0, uid: user.uid };
}
module.exports = { run };

if (require.main === module) {
  (async () => {
    const email = String(process.env.ADMIN_LOGIN_EMAIL || '').trim().toLowerCase(); const pw = process.env.NEW_ADMIN_PASSWORD || '';
    if (!email || !pw) { console.error('환경변수 ADMIN_LOGIN_EMAIL, NEW_ADMIN_PASSWORD 가 필요합니다.'); process.exit(2); }
    const admin = require('firebase-admin');
    admin.initializeApp({ databaseURL: process.env.FIREBASE_DATABASE_URL });
    const out = await run({ db: admin.database(), auth: admin.auth(), email, newPassword: pw, initialPassword: process.env.ADMIN_INITIAL_PASSWORD });
    process.exit(out.code);
  })().catch((e) => { console.error('실패:', e.code || e.message); process.exit(1); });
}
