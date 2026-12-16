#!/usr/bin/env node
'use strict';
// 일회성: 일반 회원 1명을 Auth + Realtime Database 에서 함께 삭제(관리자 센터의 회원 삭제와 같은 eraseMember 로직 사용).
//   필수 환경변수: TARGET_EMAIL 또는 TARGET_UID(게스트는 이메일이 없으므로 UID), FIREBASE_DATABASE_URL, GCLOUD_PROJECT, GOOGLE_APPLICATION_CREDENTIALS
//   1) 미리보기(아무것도 지우지 않음):  node scripts/erase-member.js
//   2) 실제 삭제:                       node scripts/erase-member.js --confirm <미리보기에 표시된 UID>
// 관리자(클레임/명단) 계정은 거부한다. 삭제는 되돌릴 수 없다.
const crypto = require('node:crypto');
const { createCore } = require('../lib/admin-core');

async function run({ db, auth, email, uid: byUid, confirm, log = console.log }) {
  const user = await (byUid ? auth.getUser(byUid) : auth.getUserByEmail(email)).catch(() => null);
  if (!user && email && !byUid) { // v6.13.1: Auth 에는 없는데 가입 색인(emailIdx)만 남아 '이미 가입된 이메일'로 막히는 경우
    const h = crypto.createHash('sha256').update(email).digest('hex');
    const ptr = (await db.ref(`emailIdx/${h}`).get()).val();
    if (typeof ptr === 'string') {
      const alive = await auth.getUser(ptr).catch(() => null);
      if (alive) { log(`색인이 가리키는 uid=${ptr} 계정이 Auth 에 있습니다(이메일 ${alive.email || '-'}). TARGET_UID=${ptr} 로 다시 실행하세요.`); return { code: 5 }; }
      const acc = (await db.ref(`accounts/${ptr}`).get()).val();
      log(`고아 색인 발견: emailIdx → uid=${ptr} (Auth 계정 없음, 로그인ID=${acc?.id || '-'}, 프로필=${(await db.ref(`users/${ptr}`).get()).exists() ? '있음' : '없음'})`);
      if (confirm !== 'index') { log('[미리보기] 아무것도 지우지 않았습니다. 이 색인만 정리하려면:\n  node scripts/erase-member.js --confirm index'); return { code: 0, preview: true, orphan: ptr }; }
      const up = { [`emailIdx/${h}`]: null, [`accounts/${ptr}`]: null };
      if (acc?.id) { if ((await db.ref(`usernames/${acc.id}`).get()).val() === ptr) up[`usernames/${acc.id}`] = null; if ((await db.ref(`loginIds/${acc.id}/u`).get()).val() === ptr) up[`loginIds/${acc.id}`] = null; }
      await db.ref().update(up);
      log(`색인 정리 완료(${Object.keys(up).length}개 경로). 이제 같은 이메일로 가입할 수 있습니다.`);
      return { code: 0, orphan: ptr, cleaned: Object.keys(up).length };
    }
  }
  if (!user) { log(`Auth 에 '${byUid || email}' 계정이 없습니다.`); return { code: 4 }; }
  const uid = user.uid;
  if (user.customClaims?.admin === true || (await db.ref(`adminRoster/${uid}`).get()).exists()) {
    log('관리자 계정은 이 스크립트로 삭제하지 않습니다.'); return { code: 3 };
  }
  const profile = (await db.ref(`users/${uid}`).get()).val();
  log(`대상: ${email || byUid}  uid=${uid}  프로필=${profile ? `있음(닉네임 ${profile.n || profile.nick || '-'})` : '없음'}  가입=${user.metadata?.creationTime || '-'}`);
  if (confirm !== uid) {
    log(`[미리보기] 아무것도 지우지 않았습니다. 정말 삭제하려면:\n  node scripts/erase-member.js --confirm ${uid}`);
    return { code: 0, preview: true, uid };
  }
  const core = createCore({ db, auth, now: () => Date.now() });
  const r = await core.eraseMember(uid);
  const left = await db.ref(`users/${uid}`).get();
  log(`삭제 완료: DB 경로 ${r.paths}개 정리, Auth 삭제=${r.authDeleted}, users/${uid} 잔존=${left.exists()}`);
  return { code: 0, uid, ...r };
}
module.exports = { run };

if (require.main === module) {
  (async () => {
    const email = String(process.env.TARGET_EMAIL || '').trim().toLowerCase();
    const uid = String(process.env.TARGET_UID || '').trim();
    if (!email && !/^[A-Za-z0-9_-]{6,40}$/.test(uid)) { console.error('환경변수 TARGET_EMAIL 또는 TARGET_UID 가 필요합니다.'); process.exit(2); }
    const i = process.argv.indexOf('--confirm');
    const confirm = i > -1 ? process.argv[i + 1] : undefined;
    const admin = require('firebase-admin');
    admin.initializeApp({ databaseURL: process.env.FIREBASE_DATABASE_URL });
    const out = await run({ db: admin.database(), auth: admin.auth(), email, uid: uid || undefined, confirm });
    process.exit(out.code);
  })().catch((e) => { console.error('실패:', e.message); process.exit(1); });
}
