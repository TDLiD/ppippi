#!/usr/bin/env node
'use strict';
// Blaze(유료) 없이 네이버 뉴스 캐시를 채우는 PC 실행용 스크립트: serverConfig/naver 의 키로 네이버 검색 → newsCache/{국가코드} 저장.
// Cloud Function(refreshNews)과 같은 로직(lib/news-core.js)을 쓴다. 주기 실행은 Windows 작업 스케줄러(30분마다)에 등록한다.
//   필수 환경변수: GOOGLE_APPLICATION_CREDENTIALS, FIREBASE_DATABASE_URL (키 파일은 저장소 밖에 둘 것)
const { createNews } = require('../lib/news-core');
async function run({ db, fetchFn, log = console.log, now }) {
  const out = await createNews({ db, fetchFn, now, log }).refreshAll({ minAgeMs: 10 * 60 * 1000 });
  for (const [cc, r] of Object.entries(out)) log(`${cc}: ${r.ok ? (r.skipped ? '네이버 검색 생략(현지 뉴스가 곧 자국 뉴스)' : `${r.cached ? '최근 캐시 유지' : '갱신'} (${r.n}건)`) : `실패(${r.why})`} · 현지 뉴스: ${typeof r.local === 'number' ? `${r.local}건` : `실패(${r.local})`}`);
  const okAll = Object.values(out).every((r) => r.ok);
  // 관리자 화면(뉴스 상태)이 마지막 실행과 실패 사유를 보여 주도록 기록한다(키·본문은 넣지 않음). 실패해도 본 작업 결과에는 영향 없음.
  await db.ref('systemJobs/refreshNews').set({ t: (now ? now() : Date.now()), ok: okAll, err: okAll ? null : Object.entries(out).filter(([, r]) => !r.ok).map(([cc, r]) => `${cc}:${r.why}`).join(',').slice(0, 80) }).catch(() => {});
  return { code: okAll ? 0 : 1, out };
}
module.exports = { run };
if (require.main === module) {
  (async () => {
    const admin = require('firebase-admin'); admin.initializeApp({ databaseURL: process.env.FIREBASE_DATABASE_URL });
    const { code } = await run({ db: admin.database() }); process.exit(code);
  })().catch((e) => { console.error('실패:', e.code || e.message); process.exit(1); });
}
