// ⚠ 미배포·미검증 스캐폴드. Blaze 요금제 + `firebase deploy --only functions` 후 스테이징 프로젝트에서 Emulator 로 먼저 검증할 것.
// 목적: 클라이언트 규칙으로는 지울 수 없는 데이터(채팅/메시지/상대방 인덱스/보낸 친구요청)까지 포함한 '완전 계정 삭제'와, 만료된 위치 정리.
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { onSchedule } = require('firebase-functions/v2/scheduler');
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
