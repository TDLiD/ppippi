#!/usr/bin/env node
'use strict';
// 네이버 검색 API 키를 서버 전용 노드 serverConfig/naver 에 저장한다(클라이언트 읽기·쓰기는 규칙으로 전면 차단 — Admin SDK 만 접근).
//   필수 환경변수: NAVER_CLIENT_ID, NAVER_CLIENT_SECRET, FIREBASE_DATABASE_URL, GOOGLE_APPLICATION_CREDENTIALS (선택: NEWS_CCS="ID,VN")
//   키는 코드·저장소·로그에 남기지 않는다(출력은 마스킹). 실행 후 환경변수를 지운다.
async function run({ db, id, secret, ccs, log = console.log }) {
  if (!id || !secret) { log('NAVER_CLIENT_ID, NAVER_CLIENT_SECRET 환경변수가 필요합니다.'); return { code: 2 }; }
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(id) || !/^[A-Za-z0-9_-]{6,40}$/.test(secret)) { log('키 형식이 올바르지 않습니다(영문·숫자·_- 만).'); return { code: 3 }; }
  const list = (ccs || '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
  if (list.some((c) => !/^[A-Z]{2}$/.test(c))) { log('NEWS_CCS 는 ISO 2자리 국가코드를 쉼표로 구분하세요. 예: ID,VN'); return { code: 3 }; }
  const upd = { 'serverConfig/naver/clientId': id, 'serverConfig/naver/clientSecret': secret };
  if (list.length) upd['serverConfig/news/ccs'] = list;
  await db.ref().update(upd);
  log(`저장 완료: serverConfig/naver (ID ${id.slice(0, 3)}…, Secret 저장됨)${list.length ? ` · 대상 국가 ${list.join(', ')}` : ' · 대상 국가는 기본값 ID'}. 환경변수를 지우세요.`);
  return { code: 0 };
}
module.exports = { run };
if (require.main === module) {
  (async () => {
    const admin = require('firebase-admin'); admin.initializeApp({ databaseURL: process.env.FIREBASE_DATABASE_URL });
    const out = await run({ db: admin.database(), id: (process.env.NAVER_CLIENT_ID || '').trim(), secret: (process.env.NAVER_CLIENT_SECRET || '').trim(), ccs: process.env.NEWS_CCS });
    process.exit(out.code);
  })().catch((e) => { console.error('실패:', e.code || e.message); process.exit(1); });
}
