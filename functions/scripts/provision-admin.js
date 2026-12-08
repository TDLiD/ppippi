#!/usr/bin/env node
'use strict';
// 최초 관리자(super) 1회 프로비저닝 — 서버(Admin SDK) 전용. 비밀번호/이메일은 환경변수로만 받는다(저장소·프런트·DB 에 기록 금지).
//   ADMIN_LOGIN_ID=admin  ADMIN_LOGIN_EMAIL=<프로젝트 소유자가 정한 이메일>  ADMIN_INITIAL_PASSWORD=<초기 비밀번호>
//   GOOGLE_APPLICATION_CREDENTIALS=<서비스계정 키 경로>  (또는 `gcloud auth application-default login`)  GCLOUD_PROJECT=ppippi-b67b0
//   FIREBASE_DATABASE_URL=https://<project>-default-rtdb.<region>.firebasedatabase.app
//   실행: node scripts/provision-admin.js [--dry-run]
// 동작: 계정이 없으면 생성 → admin/super 클레임 + mustChange=true(첫 로그인 시 비밀번호 변경 강제) → adminLoginIds/adminRoster 등록 → 감사 기록.
// 이미 프로비저닝되어 있으면 아무것도 바꾸지 않고 종료(중복 방지). 다른 계정은 건드리지 않는다.
const admin = require('firebase-admin');
const { passwordProblem, ID_RE } = (() => { const c = require('../lib/admin-core'); return { passwordProblem: c.passwordProblem, ID_RE: /^[a-z0-9_]{3,20}$/ }; })();

(async () => {
  const dry = process.argv.includes('--dry-run');
  const id = String(process.env.ADMIN_LOGIN_ID || '').trim().toLowerCase();
  const email = String(process.env.ADMIN_LOGIN_EMAIL || '').trim().toLowerCase();
  const pw = process.env.ADMIN_INITIAL_PASSWORD || '';
  const miss = ['ADMIN_LOGIN_ID', 'ADMIN_LOGIN_EMAIL', 'ADMIN_INITIAL_PASSWORD'].filter((k) => !process.env[k]);
  if (miss.length) { console.error(`환경변수 누락: ${miss.join(', ')}`); process.exit(2); }
  if (!ID_RE.test(id)) { console.error('ADMIN_LOGIN_ID 형식 오류(영문 소문자/숫자/_ 3~20자)'); process.exit(2); }
  if (!/^[^ @]+@[^ @]+\.[^ @]{2,}$/.test(email)) { console.error('ADMIN_LOGIN_EMAIL 형식 오류'); process.exit(2); }
  if (pw.length < 6) { console.error('초기 비밀번호가 너무 짧습니다(Firebase 최소 6자)'); process.exit(2); }
  // 초기 비밀번호는 정책(12자+)에 못 미칠 수 있다 → 그래서 mustChange 로 첫 로그인 때 정책에 맞는 새 비밀번호를 강제한다.
  admin.initializeApp({ databaseURL: process.env.FIREBASE_DATABASE_URL });
  const auth = admin.auth(); const db = admin.database();
  if ((await db.ref(`adminLoginIds/${id}`).get()).exists()) { console.log(`이미 프로비저닝됨: ${id} (변경 없음)`); process.exit(0); }
  if ((await db.ref(`usernames/${id}`).get()).exists() || (await db.ref(`loginIds/${id}`).get()).exists()) { console.error(`'${id}' 는 일반 회원 아이디로 사용 중입니다. 다른 ID 를 쓰세요.`); process.exit(3); }
  let user = await auth.getUserByEmail(email).catch(() => null);
  if (user && user.customClaims?.admin !== true && (await db.ref(`users/${user.uid}`).get()).exists()) {
    console.error('해당 이메일은 이미 일반 회원 계정입니다. 관리자 전용 이메일을 사용하세요(일반 회원 계정을 관리자로 바꾸지 않습니다).'); process.exit(3);
  }
  if (dry) { console.log(`[dry-run] ${user ? '기존 Auth 계정 사용' : '새 Auth 계정 생성'} → 클레임(admin,super,mustChange) 부여 → 명단 등록`); process.exit(0); }
  if (!user) user = await auth.createUser({ email, password: pw, displayName: 'PPIPPI Admin', emailVerified: true, disabled: false });
  else await auth.updateUser(user.uid, { password: pw });
  await auth.setCustomUserClaims(user.uid, { admin: true, role: 'super', mustChange: true });
  const t = Date.now();
  await db.ref().update({ [`adminLoginIds/${id}`]: { uid: user.uid, email }, [`adminRoster/${user.uid}`]: { id, role: 'super', t, by: 'provision' } });
  const aid = db.ref('adminAudit').push().key;
  await db.ref(`adminAudit/${aid}`).set({ t, by: 'provision', bn: 'provision-script', a: 'admin.provision', tg: user.uid, rs: 'initial super admin', ok: true });
  console.log(`완료: 로그인 ID '${id}' (uid ${user.uid}). 첫 로그인 시 비밀번호 변경이 강제됩니다. 이 터미널 기록/환경변수에서 초기 비밀번호를 지우세요.`);
  process.exit(0);
})().catch((e) => { console.error('프로비저닝 실패:', e.message); process.exit(1); });
