#!/usr/bin/env node
'use strict';
// v6.20.0: 앱을 닫아 둔 사용자에게 보내는 웹 푸시(FCM) — Blaze(유료)/Cloud Functions 없이 GitHub Actions 가 몇 분마다 실행한다.
// 동작: 직전 실행 이후 생긴 '안 읽은 새 메시지'와 '새 인사'를 모아 사용자별 1건으로 보낸다(본문 내용은 보내지 않는다 — 일반 문구만).
// 한계: 실시간이 아니다(GitHub 예약 실행 간격 5~15분). 사용자 수가 커지면 userChats/waves 전체 읽기가 부담이므로 그때 Functions(Blaze)로 옮긴다.
//   필수 환경변수: GOOGLE_APPLICATION_CREDENTIALS, FIREBASE_DATABASE_URL (키 파일은 저장소 밖에 둘 것)
const MAX_FIRST_LOOKBACK = 15 * 60 * 1000; // 첫 실행이거나 오래 쉬었으면 최근 15분만 본다(과거 알림 폭탄 방지)

/** 순수 함수: 어떤 사용자에게 무슨 알림을 보낼지 계산한다. userChats = {uid:{chatId:{t,lu,u}}}, waves = {to:{from:{t}}} */
function plan({ userChats = {}, waves = {}, since }) {
  const out = {};
  const slot = (uid) => (out[uid] ||= { msgs: 0, waves: 0, chat: '' });
  for (const [uid, chats] of Object.entries(userChats || {})) {
    for (const [chatId, c] of Object.entries(chats || {})) {
      if (!c || typeof c.t !== 'number' || c.t <= since) continue;
      if (!c.lu || c.lu === uid || !(c.u > 0)) continue; // 내가 보낸 것·이미 읽은 것 제외
      const s = slot(uid); s.msgs += 1; s.chat = s.chat || chatId;
    }
  }
  for (const [to, from] of Object.entries(waves || {})) {
    for (const w of Object.values(from || {})) { if (w && typeof w.t === 'number' && w.t > since) slot(to).waves += 1; }
  }
  return Object.entries(out).map(([uid, s]) => {
    const msg = s.msgs > 0; const wv = s.waves > 0;
    const title = 'ppippi';
    const body = msg && wv ? '새 메시지와 인사가 도착했어요 · New message & hi' : msg ? '새 메시지가 도착했어요 · New message' : '누군가 인사했어요 👋 · Someone said hi';
    const url = msg && s.msgs === 1 && !wv ? `#/chat/${s.chat}` : msg ? '#/chats' : '#/friends';
    return { uid, title, body, url, tag: 'ppippi-digest' };
  });
}

async function run({ db, messaging, now = () => Date.now(), log = console.log }) {
  const t0 = now();
  const last = (await db.ref('systemJobs/push').get()).val();
  const since = Math.max(last?.t || 0, t0 - MAX_FIRST_LOOKBACK);
  const [uc, wv] = await Promise.all([db.ref('userChats').get(), db.ref('waves').get()]);
  const items = plan({ userChats: uc.val() || {}, waves: wv.val() || {}, since });
  let sent = 0; let dead = 0; const cleanup = {};
  for (const it of items) {
    const snap = await db.ref(`pushTokens/${it.uid}`).get();
    const tokens = []; const keys = [];
    snap.forEach((c) => { if (c.val()?.k) { tokens.push(c.val().k); keys.push(c.key); } });
    if (!tokens.length) continue;
    const res = await messaging.sendEachForMulticast({ tokens, data: { title: it.title, body: it.body, url: it.url, tag: it.tag } });
    res.responses.forEach((r, i) => {
      if (r.success) sent += 1;
      else if (/registration-token-not-registered|invalid-argument|invalid-registration-token/.test(r.error?.code || '')) { cleanup[`pushTokens/${it.uid}/${keys[i]}`] = null; dead += 1; }
    });
  }
  if (dead) await db.ref().update(cleanup);
  await db.ref('systemJobs/push').set({ t: t0, ok: true, users: items.length, sent, dead });
  log(`푸시: 대상 ${items.length}명 · 발송 ${sent}건 · 만료 토큰 정리 ${dead}건`);
  return { items, sent, dead };
}
module.exports = { run, plan };
if (require.main === module) {
  (async () => {
    const admin = require('firebase-admin'); admin.initializeApp({ databaseURL: process.env.FIREBASE_DATABASE_URL });
    await run({ db: admin.database(), messaging: admin.messaging() }); process.exit(0);
  })().catch((e) => { console.error('실패:', e.code || e.message); process.exit(1); });
}
