#!/usr/bin/env node
'use strict';
// 회원 신뢰 시스템 '정산' (Blaze 없이 PC/GitHub Action 에서 실행): 초기 50점 부여, 인증·프로필·친구·상호 피드백·가입 기간 보상 지급,
// 경고 만료, 기간 제재 해제, 끊긴 거래 기록 복구. 같은 입력으로 몇 번을 실행해도 보상은 한 번만 지급된다(결정적 거래 ID).
//   필수 환경변수: GOOGLE_APPLICATION_CREDENTIALS, FIREBASE_DATABASE_URL (키 파일은 저장소 밖에 둘 것)
//   실행: npm run trust-sweep      (30분~1시간 간격으로 작업 스케줄러에 등록하면 제재 만료/보상이 자동 반영된다)
const { createCore } = require('../lib/admin-core');
async function run({ db, auth, ServerValue, now, log = console.log }) {
  const core = createCore({ db, auth, messaging: null, ServerValue, now, config: {} });
  const r = await core.trustSweep({ uid: 'system', id: 'trust-sweep', role: 'admin' });
  await core.audit({ uid: 'system', id: 'trust-sweep' }, { a: 'trust.sweep', tg: String(r.members), rs: 'scheduled', af: r });
  log(`정산 완료: 회원 ${r.members}명 · 초기화 ${r.init} · 보상 ${r.rewards}건 · 경고 만료 ${r.expired} · 제재 해제 ${r.lifted} · 기록 복구 ${r.reconciled}`);
  return r;
}
module.exports = { run };
if (require.main === module) {
  (async () => {
    const admin = require('firebase-admin'); admin.initializeApp({ databaseURL: process.env.FIREBASE_DATABASE_URL });
    await run({ db: admin.database(), auth: admin.auth(), ServerValue: admin.database.ServerValue }); process.exit(0);
  })().catch((e) => { console.error('실패:', e.code || e.message); process.exit(1); });
}
