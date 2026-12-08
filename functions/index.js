// ⚠ 미배포·미검증. Blaze 요금제 + `firebase deploy --only functions` 후 스테이징 프로젝트에서 Emulator 로 먼저 검증할 것.
// v5.0.0: 관리자 센터(adminSignIn/adminChangePassword/adminApi — admin.js)와 통계/만료 스케줄러 추가. 완전 삭제 로직은 lib/admin-core.js eraseMember 하나로 통일.
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { onValueCreated } = require('firebase-functions/v2/database');
const admin = require('firebase-admin');
admin.initializeApp();
const db = admin.database();
const adminApi = require('./admin');
Object.assign(exports, { adminSignIn: adminApi.adminSignIn, adminChangePassword: adminApi.adminChangePassword, adminApi: adminApi.adminApi, adminRecover: adminApi.adminRecover });
const core = adminApi._core;

exports.deleteAccount = onCall({ enforceAppCheck: false /* App Check 설정 후 true */ }, async (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'login required');
  const uid = req.auth.uid;
  // 최근 로그인(5분) 요구 — 게스트(익명)는 예외
  const provider = req.auth.token.firebase?.sign_in_provider;
  if (provider !== 'anonymous' && Date.now() / 1000 - req.auth.token.auth_time > 300) throw new HttpsError('failed-precondition', 'REAUTH_REQUIRED');

  if (req.auth.token.admin === true) throw new HttpsError('failed-precondition', 'ADMIN_USE_ADMIN_CONSOLE'); // 관리자 계정은 관리자 센터에서만 회수/삭제
  await core.eraseMember(uid); // 사용자 DB 전체 + Auth 삭제(멱등). 규칙으로 못 지우는 상대 키 노드 포함
  await db.ref(`auditLog/deletions/${uid}`).set({ at: admin.database.ServerValue.TIMESTAMP }); // 개인정보 없는 삭제 기록
  return { ok: true };
});

// v5.2.19: 30분마다 네이버 뉴스 검색으로 대상 국가(기본 인도네시아)의 최신 뉴스 10건을 newsCache/{cc} 에 저장. 키는 serverConfig/naver(클라이언트 접근 불가)에서 읽는다. 키가 없으면 아무것도 하지 않는다.
const { createNews } = require('./lib/news-core');
exports.refreshNews = onSchedule({ schedule: 'every 30 minutes', region: 'asia-southeast1' }, async () => {
  const out = await createNews({ db, log: (m) => console.warn('[news]', m) }).refreshAll({ minAgeMs: 10 * 60 * 1000 });
  console.log('[news]', JSON.stringify(out));
});

// 5분마다: 30분 이상 갱신 없는 발견용 위치와 만료된 정밀 공유 노드를 삭제(클라이언트 onDisconnect 가 실패한 경우의 안전망)
exports.expireLocations = onSchedule({ schedule: "every 5 minutes", region: "asia-southeast1" }, async () => {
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
  const [snap, cfg, cur] = await Promise.all([db.ref(`reportIdx/${target}`).get(), db.ref('settings/private').get(), db.ref(`moderation/${target}`).get()]);
  const thReview = cfg.val()?.reportReview ?? 3; const thSuspend = cfg.val()?.reportSuspend ?? 5;
  const dayAgo = Date.now() - 24 * 3600 * 1000; let n = 0;
  snap.forEach((c) => { if (Number(c.val()) > dayAgo) n += 1; });
  if (n < thReview) return;
  if ((await db.ref(`adminRoster/${target}`).get()).exists()) return; // 관리자는 자동 제재 대상 아님
  const state = n >= thSuspend ? 'suspended' : 'review';
  const prev = cur.val()?.state; if (prev === 'banned' || prev === 'suspended' || (prev === 'review' && state === 'review')) return; // 더 강한/수동 제재를 덮어쓰지 않음
  await db.ref(`moderation/${target}`).set({ state, n, by: 'system', rs: `auto: ${n} reports/24h`, t: admin.database.ServerValue.TIMESTAMP });
  await db.ref().update({ [`locations/${target}`]: null, [`online/${target}`]: null });
  await core.audit({ uid: 'system', id: 'system' }, { a: `moderation.${state}`, tg: target, rs: `auto: ${n} reports/24h` });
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

// ───── v5.0.0 통계 카운터 · 스케줄러 (⚠ 미배포·미검증) ─────
const dk = () => new Date().toISOString().slice(0, 10);
const bump = (field) => db.ref(`statsDaily/${dk()}/${field}`).transaction((v) => (v || 0) + 1);
exports.statOnMessage = onValueCreated({ ref: '/messages/{chatId}/{mid}', region: 'asia-southeast1' }, () => bump('msgs'));
exports.statOnReport = onValueCreated({ ref: '/reports/{id}', region: 'asia-southeast1' }, () => bump('reports'));
exports.statOnWave = onValueCreated({ ref: '/waves/{to}/{from}', region: 'asia-southeast1' }, () => bump('waves'));

// 15분마다: 기간 제재 만료 해제
exports.expireModeration = onSchedule({ schedule: 'every 15 minutes', region: 'asia-southeast1' }, async () => {
  const snap = await db.ref('moderation').orderByChild('exp').endAt(Date.now()).get(); const upd = {}; let n = 0;
  snap.forEach((c) => { if (c.val()?.exp) { upd[`moderation/${c.key}`] = null; n += 1; } });
  if (n) await db.ref().update(upd);
  await db.ref('systemJobs/expireModeration').set({ t: Date.now(), ok: true, n });
});
// 매일: 요약 통계 갱신(대시보드 캐시)
exports.snapshotStats = onSchedule({ schedule: 'every day 03:00', timeZone: 'Asia/Jakarta', region: 'asia-southeast1', memory: '512MiB', timeoutSeconds: 300 }, async () => {
  try { await db.ref('stats/summary').set(await core.computeSummary()); await db.ref('systemJobs/snapshotStats').set({ t: Date.now(), ok: true }); }
  catch (e) { await db.ref('systemJobs/snapshotStats').set({ t: Date.now(), ok: false, err: String(e.message).slice(0, 80) }); throw e; }
});
