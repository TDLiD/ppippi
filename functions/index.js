// ⚠ 미배포·미검증 스캐폴드. Blaze 요금제 + `firebase deploy --only functions` 후 스테이징 프로젝트에서 Emulator 로 먼저 검증할 것.
// 목적: 클라이언트 규칙으로는 지울 수 없는 데이터(채팅/메시지/상대방 인덱스/보낸 친구요청)까지 포함한 '완전 계정 삭제'와, 만료된 위치 정리.
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { onValueCreated } = require('firebase-functions/v2/database');
const admin = require('firebase-admin');
admin.initializeApp();
const db = admin.database();

exports.deleteAccount = onCall({ enforceAppCheck: false /* App Check 설정 후 true */ }, async (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'login required');
  const uid = req.auth.uid;
  // 최근 로그인(5분) 요구 — 게스트(익명)는 예외
  const provider = req.auth.token.firebase?.sign_in_provider;
  if (provider !== 'anonymous' && Date.now() / 1000 - req.auth.token.auth_time > 300) throw new HttpsError('failed-precondition', 'REAUTH_REQUIRED');

  const updates = {};
  const [profile, friends, chats] = await Promise.all([
    db.ref(`users/${uid}`).get(), db.ref(`friends/${uid}`).get(), db.ref(`userChats/${uid}`).get(),
  ]);
  const username = profile.val()?.u;
  if (username) updates[`usernames/${username}`] = null;
  for (const f of Object.keys(friends.val() || {})) { updates[`friends/${f}/${uid}`] = null; updates[`shares/${f}/${uid}`] = null; updates[`shares/${uid}/${f}`] = null; }
  for (const [chatId, c] of Object.entries(chats.val() || {})) {
    updates[`chats/${chatId}`] = null; updates[`messages/${chatId}`] = null;
    if (c.w) updates[`userChats/${c.w}/${chatId}`] = null;
  }
  // 내가 보낸 친구요청/인사: 받는 사람 기준 키라 전체 스캔이 필요(소규모 전용 — 규모가 커지면 역인덱스 노드를 추가할 것)
  const reqs = await db.ref('friendRequests').get();
  reqs.forEach((to) => { if (to.hasChild(uid)) updates[`friendRequests/${to.key}/${uid}`] = null; });
  const waves = await db.ref('waves').get();
  waves.forEach((to) => { if (to.hasChild(uid)) updates[`waves/${to.key}/${uid}`] = null; });
  for (const n of ['users', 'locations', 'waves', 'blocks', 'friends', 'friendRequests', 'shareState', 'shares', 'userChats']) updates[`${n}/${uid}`] = null;
  await db.ref().update(updates);
  await db.ref(`auditLog/deletions/${uid}`).set({ at: admin.database.ServerValue.TIMESTAMP }); // 감사 기록(개인정보 없음). 규칙상 클라이언트 접근 불가여야 함
  await admin.auth().deleteUser(uid);
  return { ok: true };
});

// 5분마다: 30분 이상 갱신 없는 발견용 위치와 만료된 정밀 공유 노드를 삭제(클라이언트 onDisconnect 가 실패한 경우의 안전망)
exports.expireLocations = onSchedule('every 5 minutes', async () => {
  const cutoff = Date.now() - 30 * 60 * 1000;
  const locs = await db.ref('locations').get();
  const updates = {};
  locs.forEach((c) => { if (!(c.val()?.t > cutoff)) updates[`locations/${c.key}`] = null; });
  const shares = await db.ref('shares').get();
  shares.forEach((viewer) => viewer.forEach((owner) => { const x = owner.val()?.x; if (x !== -1 && !(x > Date.now())) updates[`shares/${viewer.key}/${owner.key}`] = null; }));
  if (Object.keys(updates).length) await db.ref().update(updates);
});

// ───── v3.4.0 모더레이션 스캐폴드 (⚠ 미배포·미검증) ─────
// 서로 다른 신고자 수(reportIdx/{target}/*)를 세어 기준 초과 시 노출을 제한한다. 기준표는 docs/V3.4.0_SAFETY_MEET.md.
//  3명 이상 → moderation/{uid}.state='review'  : 근처/국가 목록에서 숨김(locations·online 삭제) + 운영자 검토 대기
//  5명 이상 → moderation/{uid}.state='suspended': 위와 동일 + 앱에서 새 인사/친구요청 불가(클라이언트 규칙 연동은 운영 단계에서 추가)
exports.onReportIndexed = onValueCreated({ ref: '/reportIdx/{target}/{by}', region: 'asia-southeast1' }, async (event) => {
  const target = event.params.target;
  const snap = await db.ref(`reportIdx/${target}`).get();
  const dayAgo = Date.now() - 24 * 3600 * 1000;
  let n = 0;
  snap.forEach((c) => { if (Number(c.val()) > dayAgo) n += 1; });
  if (n < 3) return;
  const state = n >= 5 ? 'suspended' : 'review';
  await db.ref(`moderation/${target}`).set({ state, n, t: admin.database.ServerValue.TIMESTAMP });
  await db.ref().update({ [`locations/${target}`]: null, [`online/${target}`]: null });
});

// ───── v3.15.0 푸시 알림 스캐폴드 (⚠ 미배포·미검증) ─────
// 새 메시지/인사가 생기면 상대의 FCM 토큰(pushTokens/{uid})으로 푸시를 보낸다. 클라이언트에서 VAPID 키(constants.js PUSH.VAPID_KEY)를 설정해야 토큰이 등록된다.
// 개인정보 보호: 메시지 본문 대신 '새 메시지가 도착했어요' 같은 일반 문구만 보낸다.
async function pushTo(uid, title, body, url, tag) {
  const snap = await db.ref(`pushTokens/${uid}`).get();
  const tokens = []; const keys = [];
  snap.forEach((c) => { if (c.val()?.k) { tokens.push(c.val().k); keys.push(c.key); } });
  if (!tokens.length) return;
  const res = await admin.messaging().sendEachForMulticast({ tokens, data: { title, body, url, tag } });
  const dead = {};
  res.responses.forEach((r, i) => { if (!r.success && /registration-token-not-registered|invalid-argument/.test(r.error?.code || '')) dead[`pushTokens/${uid}/${keys[i]}`] = null; });
  if (Object.keys(dead).length) await db.ref().update(dead);
}
const { onValueWritten } = require('firebase-functions/v2/database');
exports.pushOnMessage = onValueWritten({ ref: '/userChats/{uid}/{chatId}', region: 'asia-southeast1' }, async (event) => {
  const after = event.data.after.val(); const before = event.data.before.val();
  if (!after || !after.lu || after.lu === event.params.uid) return; // 내가 보낸 것은 제외
  if (before && before.t === after.t) return;
  await pushTo(event.params.uid, 'ppippi', 'New message', `#/chat/${event.params.chatId}`, `ppippi-${event.params.chatId}`);
});
exports.pushOnWave = onValueCreated({ ref: '/waves/{to}/{from}', region: 'asia-southeast1' }, async (event) => {
  await pushTo(event.params.to, 'ppippi', 'Someone said hi 👋', '#/friends', `ppippi-w-${event.params.from}`);
});
