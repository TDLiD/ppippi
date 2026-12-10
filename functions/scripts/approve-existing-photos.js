#!/usr/bin/env node
'use strict';
// 사진 승인 게이트(settings/public/photoGate=true)를 켜기 전에 한 번 실행: 지금 올라와 있는 사진을 모두 '승인(ok)'으로 기록한다.
// 그래야 게이트를 켠 뒤에도 기존 회원의 사진이 사라지지 않는다. 이후 새로 올리는 사진만 운영자 승인 후 공개된다.
//   필수 환경변수: GOOGLE_APPLICATION_CREDENTIALS, FIREBASE_DATABASE_URL     옵션: --dry-run (기록하지 않고 건수만 표시)
async function run({ db, dry = false, now = () => Date.now(), log = console.log }) {
  const users = (await db.ref('users').get()).val() || {}; let have = 0, wrote = 0, skip = 0;
  for (const uid of Object.keys(users)) {
    if (!(await db.ref(`photos/${uid}/t`).get()).exists()) continue; have += 1;
    if ((await db.ref(`photoReview/${uid}`).get()).exists()) { skip += 1; continue; } // 이미 운영자가 판정한 사진(승인/삭제)은 그대로
    if (!dry) await db.ref(`photoReview/${uid}`).set({ s: 'ok', by: 'migration', t: now() });
    wrote += 1;
  }
  log(`사진 ${have}장 · ${dry ? '기록 예정' : '승인 기록'} ${wrote}건 · 기존 판정 유지 ${skip}건`);
  return { have, wrote, skip };
}
module.exports = { run };
if (require.main === module) {
  (async () => {
    const admin = require('firebase-admin'); admin.initializeApp({ databaseURL: process.env.FIREBASE_DATABASE_URL });
    await run({ db: admin.database(), dry: process.argv.includes('--dry-run') }); process.exit(0);
  })().catch((e) => { console.error('실패:', e.code || e.message); process.exit(1); });
}
