#!/usr/bin/env node
'use strict';
// 일회성/정기 정리: '게스트'(익명) 계정과 그 기록을 Auth + Realtime Database 에서 일괄 삭제(관리자 센터의 회원 삭제와 같은 eraseMember 로직).
//   필수 환경변수: FIREBASE_DATABASE_URL, GCLOUD_PROJECT, GOOGLE_APPLICATION_CREDENTIALS
//   1) 미리보기(아무것도 지우지 않음):  node scripts/purge-guests.js [--older-than 30]
//   2) 실제 삭제:                       node scripts/purge-guests.js [--older-than 30] --execute --confirm DELETE-<미리보기에 표시된 N>-GUESTS
// 게스트 판정(모두 만족): 이메일·로그인 제공업체 없음 / 관리자 아님 / 정식 가입 기록(usernames·accounts) 없음 / 마지막 활동이 N일 이상 전(기본 30일, 0 이면 전부)
//   + 'Auth 계정은 없고 DB 프로필(users)만 남은 찌꺼기'도 같은 기준(프로필 생성일)으로 포함한다.
// 삭제는 되돌릴 수 없다 → 먼저 Realtime Database 를 내보내기(백업)하고 미리보기로 대상 수를 확인할 것.
const fs = require('fs');
const { createCore } = require('../lib/admin-core');
const DAY = 86400000;

async function listAllAuth(auth) {
  const out = []; let token;
  do { const r = await auth.listUsers(1000, token); out.push(...r.users); token = r.pageToken; } while (token);
  return out;
}

async function findGuests({ db, auth, olderThanDays = 30, now = Date.now() }) {
  const cutoff = now - olderThanDays * DAY;
  const [users, usersSnap, usernamesSnap, accountsSnap, rosterSnap, onlineSnap] = await Promise.all([
    listAllAuth(auth), db.ref('users').get(), db.ref('usernames').get(), db.ref('accounts').get(), db.ref('adminRoster').get(), db.ref('online').get(),
  ]);
  const registered = new Set(); usernamesSnap.forEach((c) => { if (typeof c.val() === 'string') registered.add(c.val()); }); accountsSnap.forEach((c) => { registered.add(c.key); });
  const roster = new Set(); rosterSnap.forEach((c) => { roster.add(c.key); });
  const profiles = {}; usersSnap.forEach((c) => { profiles[c.key] = c.val(); });
  const online = {}; onlineSnap.forEach((c) => { online[c.key] = Number(c.val()?.t) || 0; });
  const guests = []; const skipped = { registered: 0, admin: 0, recent: 0, hasEmail: 0 }; const authIds = new Set();
  for (const u of users) {
    authIds.add(u.uid);
    if (u.customClaims?.admin === true || roster.has(u.uid)) { skipped.admin += 1; continue; }
    if (registered.has(u.uid)) { skipped.registered += 1; continue; }
    if (u.email || (u.providerData || []).length) { skipped.hasEmail += 1; continue; } // 이메일/구글 계정은 DB 기록이 없어도 건드리지 않는다
    const last = Math.max(Date.parse(u.metadata?.lastRefreshTime || '') || 0, Date.parse(u.metadata?.lastSignInTime || '') || 0, Date.parse(u.metadata?.creationTime || '') || 0, online[u.uid] || 0);
    if (olderThanDays > 0 && last > cutoff) { skipped.recent += 1; continue; }
    guests.push({ uid: u.uid, last, profile: !!profiles[u.uid], orphan: false });
  }
  for (const uid of Object.keys(profiles)) { // Auth 에는 없는데 DB 프로필만 남은 경우
    if (authIds.has(uid) || registered.has(uid) || roster.has(uid)) continue;
    const last = Math.max(Number(profiles[uid]?.c) || 0, online[uid] || 0);
    if (olderThanDays > 0 && last > cutoff) { skipped.recent += 1; continue; }
    guests.push({ uid, last, profile: true, orphan: true });
  }
  return { guests, skipped, totalAuth: users.length };
}

async function run({ db, auth, olderThanDays = 30, execute = false, confirm, now = Date.now(), log = console.log, report }) {
  if (!Number.isFinite(olderThanDays) || olderThanDays < 0) { log('--older-than 은 0 이상의 숫자여야 합니다.'); return { code: 2 }; }
  const { guests, skipped, totalAuth } = await findGuests({ db, auth, olderThanDays, now });
  const age = (g) => (g.last ? `${Math.floor((now - g.last) / DAY)}일 전` : '기록 없음');
  log(`Auth 계정 ${totalAuth}개 중 게스트 대상 ${guests.length}개 (Auth 없음·DB 찌꺼기 ${guests.filter((g) => g.orphan).length}개 포함)`);
  log(`제외: 정식 가입 ${skipped.registered} · 관리자 ${skipped.admin} · 이메일/제공업체 계정 ${skipped.hasEmail} · 최근 ${olderThanDays}일 내 활동 ${skipped.recent}`);
  for (const g of guests.slice(0, 15)) log(`  - ${g.uid}  마지막 활동 ${age(g)}  프로필 ${g.profile ? '있음' : '없음'}${g.orphan ? '  (Auth 없음)' : ''}`);
  if (guests.length > 15) log(`  … 외 ${guests.length - 15}개`);
  const need = `DELETE-${guests.length}-GUESTS`;
  if (!execute) { log(`[미리보기] 아무것도 지우지 않았습니다. 삭제하려면:\n  node scripts/purge-guests.js --older-than ${olderThanDays} --execute --confirm ${need}`); return { code: 0, preview: true, count: guests.length }; }
  if (confirm !== need) { log(`확인 문구가 다릅니다. '--confirm ${need}' 이어야 합니다(대상 수가 미리보기와 달라졌다면 다시 미리보기를 확인하세요).`); return { code: 3, count: guests.length }; }
  if (!guests.length) { log('삭제할 게스트가 없습니다.'); return { code: 0, count: 0, deleted: 0 }; }
  const core = createCore({ db, auth, now: () => Date.now() });
  const done = []; const failed = [];
  for (let i = 0; i < guests.length; i += 1) {
    const g = guests[i];
    try { const r = await core.eraseMember(g.uid); done.push({ uid: g.uid, paths: r.paths, authDeleted: r.authDeleted }); }
    catch (e) { failed.push({ uid: g.uid, error: String(e.message || e) }); }
    if ((i + 1) % 10 === 0 || i + 1 === guests.length) log(`  진행 ${i + 1}/${guests.length} (실패 ${failed.length})`);
  }
  log(`삭제 완료: ${done.length}개, 실패 ${failed.length}개`);
  if (failed.length) log(`실패 목록(다시 실행하면 남은 것만 처리): ${failed.slice(0, 10).map((f) => `${f.uid}(${f.error})`).join(', ')}`);
  if (report) report({ at: new Date(now).toISOString(), olderThanDays, deleted: done, failed });
  return { code: failed.length ? 1 : 0, count: guests.length, deleted: done.length, failed: failed.length };
}
module.exports = { run, findGuests };

if (require.main === module) {
  (async () => {
    const a = process.argv.slice(2); const get = (k) => { const i = a.indexOf(k); return i > -1 ? a[i + 1] : undefined; };
    const olderThanDays = get('--older-than') === undefined ? 30 : Number(get('--older-than'));
    const admin = require('firebase-admin');
    admin.initializeApp({ databaseURL: process.env.FIREBASE_DATABASE_URL });
    const out = await run({ db: admin.database(), auth: admin.auth(), olderThanDays, execute: a.includes('--execute'), confirm: get('--confirm'),
      report: (r) => { const f = `purge-guests-${Date.now()}.json`; fs.writeFileSync(f, JSON.stringify(r, null, 2)); console.log(`삭제 내역 저장: ${f} (UID 목록만, 개인정보 없음)`); } });
    process.exit(out.code);
  })().catch((e) => { console.error('실패:', e.message); process.exit(1); });
}
