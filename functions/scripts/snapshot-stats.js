#!/usr/bin/env node
'use strict';
// 관리자 대시보드 집계 스냅샷(Blaze 없이 GitHub Actions/PC 에서 실행): Admin SDK 로 Auth 까지 집계해 stats/summary 에 저장한다.
// 브라우저 직접 모드는 Auth 목록을 읽을 수 없어 DAU/WAU/MAU·게스트·가입 추이를 못 채우는데, 이 스냅샷이 그 값을 채운다(srv:true).
//   필수 환경변수: GOOGLE_APPLICATION_CREDENTIALS, FIREBASE_DATABASE_URL (키 파일은 저장소 밖에 둘 것)
//   실행: npm run snapshot-stats   (1시간 간격 권장 — .github/workflows/snapshot-stats.yml)
const { createCore } = require('../lib/admin-core');
async function run({ db, auth, ServerValue, now = () => Date.now(), log = console.log }) {
  const core = createCore({ db, auth, messaging: null, ServerValue, now, config: {} });
  try {
    const s = await core.computeSummary();
    await db.ref('stats/summary').set(s);
    await db.ref('systemJobs/snapshotStats').set({ t: now(), ok: true, n: s.members?.total ?? 0 });
    log(`집계 완료: 회원 ${s.members?.total} · DAU ${s.measured?.dau} · MAU ${s.measured?.mau}${s.authTruncated ? ' (일부만 집계)' : ''}`);
    return s;
  } catch (e) {
    await db.ref('systemJobs/snapshotStats').set({ t: now(), ok: false, err: String(e.message).slice(0, 80) }).catch(() => {});
    throw e;
  }
}
module.exports = { run };
if (require.main === module) {
  (async () => {
    const admin = require('firebase-admin'); admin.initializeApp({ databaseURL: process.env.FIREBASE_DATABASE_URL });
    await run({ db: admin.database(), auth: admin.auth(), ServerValue: admin.database.ServerValue }); process.exit(0);
  })().catch((e) => { console.error('실패:', e.code || e.message); process.exit(1); });
}
