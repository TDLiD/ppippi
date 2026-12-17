'use strict';
// PPIPPI 관리자 센터 — 서버 핵심 로직 (v5.0.0)
// 이 파일은 firebase-functions 에 의존하지 않는다(의존성 주입). functions/admin.js 가 onCall 로 감싸 배포하고,
// tests/functions/*.test.mjs 가 가짜 DB/Auth 로 권한·검증·삭제 로직을 단위 테스트한다.
// 원칙: ① 모든 권한 판정은 여기(서버)에서 ② 개인 비밀(비밀번호·토큰·서비스계정)은 응답/로그/DB 에 절대 넣지 않는다
//       ③ 쓰기·민감 조회는 반드시 감사 로그(adminAudit)에 남긴다.
const crypto = require('node:crypto');
const { makeTrust } = require('./trust-core');

class AdminError extends Error {
  constructor(code, message) { super(message || code); this.code = code; }
}
const fail = (code, msg) => { throw new AdminError(code, msg); };

const ROLE_RANK = { moderator: 1, admin: 2, super: 3 };
// 액션별 최소 역할. (moderator: 신고·사진·제재, admin: 회원/운영 전반, super: 설정·관리자·영구삭제)
const MIN_ROLE = {
  whoami: 'moderator', dashboard: 'moderator', analytics: 'admin', listVisitors: 'admin', purgeVisits: 'super',
  listMembers: 'moderator', memberStats: 'moderator', getMember: 'moderator', attendGet: 'moderator', attendSet: 'admin', updateMember: 'admin', createMember: 'admin', deleteMember: 'super',
  accountAction: 'admin', moderate: 'moderator',
  listLocations: 'admin', locationAction: 'admin', listSocial: 'admin', socialAction: 'admin',
  listChats: 'admin', listEvents: 'moderator', eventAction: 'moderator',
  listReports: 'moderator', reportAction: 'moderator', listPhotos: 'moderator', photoAction: 'moderator',
  sendNotification: 'admin', listNotifications: 'admin',
  trustMember: 'moderator', trustAdjust: 'admin', trustReverse: 'admin', trustWarn: 'admin', warnAction: 'admin', listCases: 'moderator', caseAction: 'moderator', listAppeals: 'moderator', appealDecide: 'admin',
  trustPolicyGet: 'admin', trustPolicySet: 'super', trustSummary: 'moderator', trustQueueList: 'moderator', trustQueueClose: 'moderator', runSweep: 'admin',
  newsStatus: 'admin', getSettings: 'admin', setSettings: 'super', system: 'admin', audit: 'admin', listAdmins: 'super', manageAdmin: 'super',
};
const WRITE_ACTIONS = new Set(['attendSet', 'updateMember', 'createMember', 'deleteMember', 'accountAction', 'moderate', 'locationAction', 'socialAction', 'eventAction',
  'reportAction', 'photoAction', 'sendNotification', 'setSettings', 'manageAdmin',
  'trustAdjust', 'trustReverse', 'trustWarn', 'warnAction', 'caseAction', 'appealDecide', 'trustPolicySet', 'trustQueueClose', 'runSweep', 'purgeVisits']);
const SENSITIVE_READS = new Set(['getMember', 'attendGet', 'listChats', 'audit', 'trustMember', 'listCases']); // 읽기라도 감사 기록
const RATE = { read: [120, 60000], write: [30, 60000], heavy: [8, 60000] };
// 브라우저 직접 모드(Admin SDK 없음)에서 실행할 수 없는 동작 — 일부만 실행되어 DB/Auth 가 어긋나는 것을 막기 위해 통째로 거부한다.
const SERVER_ONLY = new Set(['createMember', 'deleteMember', 'accountAction', 'manageAdmin', 'sendNotification', 'purgeVisits']);
const HEAVY = new Set(['deleteMember', 'createMember', 'sendNotification', 'setSettings', 'manageAdmin']);

const MOD_STATES = ['review', 'restricted', 'muted', 'suspended', 'banned'];
const DEFAULT_SETTINGS = {
  public: { maint: false, maintMsg: '', banner: { on: false, text: '', lvl: 'info' }, reg: true, guest: true, events: true, loc: true,
    minV: '', radiusDef: 3000, radiusMax: 20000, refreshSec: 60, onlineTtl: 300, waveCd: 600, friendReqDaily: 30, groupMax: 8 },
  private: { reportReview: 3, reportSuspend: 5, phoneReq: false },
};
// 설정 스키마: 서버가 모든 값을 검증한다. scope = 실제로 어디서 적용되는지(거짓 표시 방지)
const SETTING_SCHEMA = {
  'public.maint': { t: 'bool', critical: true, scope: 'rules+client' }, 'public.maintMsg': { t: 'str', max: 120, scope: 'client' },
  'public.banner.on': { t: 'bool', scope: 'client' }, 'public.banner.text': { t: 'str', max: 140, scope: 'client' }, 'public.banner.lvl': { t: 'enum', v: ['info', 'warn'], scope: 'client' },
  'public.reg': { t: 'bool', critical: true, scope: 'rules' }, 'public.guest': { t: 'bool', critical: true, scope: 'rules' },
  'public.events': { t: 'bool', critical: true, scope: 'rules' }, 'public.loc': { t: 'bool', critical: true, scope: 'rules' },
  'public.minV': { t: 'str', max: 20, re: /^(\d+\.\d+\.\d+)?$/, scope: 'client' },
  'public.radiusDef': { t: 'num', min: 500, max: 50000, scope: 'stored' }, 'public.radiusMax': { t: 'num', min: 1000, max: 100000, scope: 'stored' },
  'public.refreshSec': { t: 'num', min: 15, max: 600, scope: 'stored' }, 'public.onlineTtl': { t: 'num', min: 60, max: 1800, scope: 'stored' },
  'public.waveCd': { t: 'num', min: 60, max: 86400, scope: 'rules' },
  'public.friendReqDaily': { t: 'num', min: 1, max: 500, scope: 'stored' }, 'public.groupMax': { t: 'num', min: 3, max: 50, scope: 'stored' },
  'private.reportReview': { t: 'num', min: 1, max: 50, scope: 'function' }, 'private.reportSuspend': { t: 'num', min: 2, max: 100, scope: 'function' },
  'private.phoneReq': { t: 'bool', scope: 'stored' },
};

const PROFILE_RULES = { // firebase/database.rules.json users/$uid 와 동일한 형식 검증(서버에서 한 번 더)
  n: (v) => typeof v === 'string' && v.length >= 1 && v.length <= 20, e: (v) => typeof v === 'string' && v.length >= 1 && v.length <= 8,
  b: (v) => typeof v === 'string' && v.length <= 80, i: (v) => typeof v === 'string' && v.length <= 80,
  l: (v) => typeof v === 'string' && v.length <= 20 && /^[a-z]{2}(,[a-z]{2}){0,4}$/.test(v), s: (v) => typeof v === 'string' && /^[a-z]{2,12}$/.test(v),
  cc: (v) => typeof v === 'string' && /^[A-Z]{2}$/.test(v), gd: (v) => v === 'm' || v === 'f',
  q: (v) => typeof v === 'string' && v.length <= 60 && /^q[1-5]\|.+$/.test(v), m: (v) => typeof v === 'string' && v.length <= 40 && /^[a-z,]*\|[a-z,]*$/.test(v),
};
const ID_RE = /^[a-z0-9_]{3,20}$/;
const EMAIL_RE = /^[^ @]+@[^ @]+\.[^ @]{2,}$/;
const sha256 = (s) => crypto.createHash('sha256').update(String(s).trim().toLowerCase()).digest('hex');

function passwordProblem(pw, ctx = {}) {
  const p = String(pw || '');
  if (p.length < 12) return 'short';
  if (!/[a-z]/.test(p) || !/[A-Z]/.test(p) || !/\d/.test(p) || !/[^A-Za-z0-9]/.test(p)) return 'weak';
  const low = p.toLowerCase();
  if (/admin|ppippi|password|1234/.test(low)) return 'common';
  if (ctx.loginId && low.includes(String(ctx.loginId).toLowerCase())) return 'common';
  if (ctx.initial && p === ctx.initial) return 'same-as-initial';
  return '';
}
const randomPassword = () => { // 임시 비밀번호(12~16자, 모든 문자군 포함) — 응답으로 한 번만 반환, 저장·로그 금지
  const pick = (s) => s[crypto.randomInt(s.length)];
  const all = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%^&*';
  const chars = [pick('abcdefghijkmnpqrstuvwxyz'), pick('ABCDEFGHJKLMNPQRSTUVWXYZ'), pick('23456789'), pick('!@#$%^&*')];
  while (chars.length < 16) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i -= 1) { const j = crypto.randomInt(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join('');
};
const clip = (s, n) => String(s ?? '').slice(0, n);
const dayKey = (ms) => new Date(ms).toISOString().slice(0, 10);

function createCore({ db, auth, messaging, ServerValue, now = () => Date.now(), shallowKeys, config = {}, fetchFn }) {
  const TS = ServerValue?.TIMESTAMP ?? { '.sv': 'timestamp' };
  const val = async (path) => (await db.ref(path).get()).val();
  const valSoft = (p) => val(p).catch(() => null); // 규칙이 아직 배포되지 않아 읽기가 거절돼도 목록 전체가 실패하지 않게(이 경우 이메일·ID 칸만 빈칸)
  const entries = (snap) => { const o = []; snap.forEach((c) => { o.push([c.key, c.val()]); }); return o; };
  const keys = async (path) => (shallowKeys ? shallowKeys(path) : Object.keys((await val(path)) || {}));

  // ─────────── 감사 · 시스템 로그 · 속도 제한 ───────────
  async function audit(ctx, rec) { // 서버만 기록. 클라이언트 규칙은 .write:false
    const id = db.ref('adminAudit').push().key;
    await db.ref(`adminAudit/${id}`).set({ t: now(), by: ctx?.uid || '', bn: ctx?.id || '', a: rec.a, tg: rec.tg || '', rs: clip(rec.rs, 200), ok: rec.ok !== false,
      ...(rec.err ? { err: clip(rec.err, 80) } : {}), ...(rec.b !== undefined ? { b: rec.b } : {}), ...(rec.af !== undefined ? { af: rec.af } : {}) });
    return id;
  }
  async function sysLog(src, msg) {
    try { const id = db.ref('systemLog').push().key; await db.ref(`systemLog/${id}`).set({ t: now(), src: clip(src, 40), msg: clip(msg, 160) }); } catch { /* 로그 실패는 무시 */ }
  }
  async function rateLimit(uid, kind) {
    const [max, win] = RATE[kind]; const bucket = Math.floor(now() / win);
    const ref = db.ref(`adminRate/${uid}/${kind}`);
    const res = await ref.transaction((cur) => { const c = cur && cur.b === bucket ? cur : { b: bucket, n: 0 }; c.n += 1; return c; });
    const n = res?.snapshot?.val?.()?.n ?? 0;
    if (n > max) fail('resource-exhausted', 'RATE_LIMITED');
  }

  // ─────────── 로그인 시도 제한(관리자 로그인) ───────────
  const LOGIN_MAX = 5; const LOGIN_WIN = 15 * 60 * 1000;
  async function loginThrottle(key, ok) {
    const ref = db.ref(`adminRate/login/${sha256(key).slice(0, 32)}`);
    const cur = (await ref.get()).val() || { n: 0, t: 0 };
    const t = now();
    if (ok === true) { await ref.remove(); return; }
    const n = t - cur.t > LOGIN_WIN ? 1 : cur.n + 1;
    if (ok === false) await ref.set({ n, t });
    return n;
  }
  async function loginBlocked(key) {
    const cur = (await db.ref(`adminRate/login/${sha256(key).slice(0, 32)}`).get()).val();
    return !!cur && cur.n >= LOGIN_MAX && now() - cur.t < LOGIN_WIN;
  }

  const roleOf = (token) => (token?.admin === true ? (ROLE_RANK[token.role] ? token.role : 'moderator') : '');

  // ─────────── 관리자 인증(서버 검증) ───────────
  // 비밀번호를 서버가 직접 확인해 커스텀 토큰을 발급한다 → 관리자 이메일이 클라이언트로 노출되지 않고, 실패/잠금/감사를 서버가 통제.
  async function adminSignIn({ id, password, ip }) {
    const loginId = String(id || '').trim().toLowerCase();
    const key = `${loginId}|${ip || ''}`;
    if (!ID_RE.test(loginId) || typeof password !== 'string' || !password || password.length > 200) fail('invalid-argument', 'BAD_INPUT');
    if (await loginBlocked(key) || await loginBlocked(loginId)) { await audit({ id: loginId }, { a: 'admin.login', ok: false, err: 'locked' }); fail('resource-exhausted', 'LOCKED'); }
    const rec = (await db.ref(`adminLoginIds/${loginId}`).get()).val(); // {uid,email}  (서버 전용 노드)
    let uid = null;
    if (rec?.uid && rec.email && typeof fetchFn === 'function') {
      const r = await fetchFn(rec.email, password); // identitytoolkit signInWithPassword 결과: {ok, uid}
      if (r?.ok && r.uid === rec.uid) uid = rec.uid;
    }
    const user = uid ? await auth.getUser(uid).catch(() => null) : null;
    const claims = user?.customClaims || {};
    if (!user || user.disabled || claims.admin !== true) {
      await loginThrottle(key, false); await loginThrottle(loginId, false);
      await audit({ id: loginId }, { a: 'admin.login', ok: false, err: 'bad-credentials' });
      fail('unauthenticated', 'BAD_CREDENTIALS'); // 존재 여부를 구분하지 않는 동일 응답
    }
    await loginThrottle(key, true); await loginThrottle(loginId, true);
    const customToken = await auth.createCustomToken(uid, { admin: true, role: ROLE_RANK[claims.role] ? claims.role : 'moderator', mustChange: claims.mustChange === true });
    await audit({ uid, id: loginId }, { a: 'admin.login', ok: true, af: { mustChange: claims.mustChange === true } });
    return { customToken, mustChange: claims.mustChange === true, role: ROLE_RANK[claims.role] ? claims.role : 'moderator', id: loginId };
  }

  // 비밀번호 복구: 항상 같은 응답(계정 존재 여부 비노출). 실제 메일은 Firebase 가 등록된 관리자 이메일로 보낸다(sendResetFn = identitytoolkit sendOobCode).
  async function adminRecover({ id, ip }, sendResetFn) {
    const loginId = String(id || '').trim().toLowerCase();
    if (!ID_RE.test(loginId)) return { ok: true };
    const key = `rec|${loginId}|${ip || ''}`;
    if (await loginBlocked(key)) return { ok: true };
    await loginThrottle(key, false);
    const rec = (await db.ref(`adminLoginIds/${loginId}`).get()).val();
    let sent = false;
    if (rec?.email && typeof sendResetFn === 'function') sent = await sendResetFn(rec.email).catch(() => false);
    await audit({ id: loginId }, { a: 'admin.recover', ok: !!sent, ...(sent ? {} : { err: rec ? 'send-failed' : 'unknown-id' }) });
    return { ok: true };
  }

  async function adminChangePassword(ctx, { newPassword }) {
    if (ctx.token?.admin !== true) fail('permission-denied', 'NOT_ADMIN');
    const rec = (await db.ref(`adminRoster/${ctx.uid}`).get()).val();
    const problem = passwordProblem(newPassword, { loginId: rec?.id, initial: config.initialPassword });
    if (problem) fail('invalid-argument', `WEAK_PASSWORD:${problem}`);
    const user = await auth.getUser(ctx.uid);
    const claims = { ...(user.customClaims || {}), admin: true, role: ROLE_RANK[user.customClaims?.role] ? user.customClaims.role : 'super', mustChange: false };
    await auth.updateUser(ctx.uid, { password: newPassword });
    await auth.setCustomUserClaims(ctx.uid, claims);
    await auth.revokeRefreshTokens(ctx.uid); // 기존 세션 종료 → 새 비밀번호로 다시 로그인
    await db.ref(`adminRoster/${ctx.uid}/pwAt`).set(now());
    await audit(ctx, { a: 'admin.password', tg: ctx.uid, rs: 'password changed' });
    return { ok: true, relogin: true };
  }

  // ─────────── 회원 조회 ───────────
  const authRow = (u) => u ? ({ email: u.email || '', verified: !!u.emailVerified, phone: u.phoneNumber || '', disabled: !!u.disabled,
    providers: (u.providerData || []).map((p) => p.providerId), guest: !(u.providerData || []).length && !u.email,
    created: Date.parse(u.metadata?.creationTime || '') || 0, lastSignIn: Date.parse(u.metadata?.lastSignInTime || '') || 0,
    lastRefresh: Date.parse(u.metadata?.lastRefreshTime || '') || 0, isAdmin: u.customClaims?.admin === true }) : null;
  async function authMap(uids) {
    const out = {}; const list = [...new Set(uids)];
    for (let i = 0; i < list.length; i += 100) {
      const r = await auth.getUsers(list.slice(i, i + 100).map((uid) => ({ uid })));
      for (const u of r.users) out[u.uid] = authRow(u);
    }
    return out;
  }
  function canSeePII(ctx) { return ROLE_RANK[ctx.role] >= ROLE_RANK.admin; }

  // 정식 가입자 uid 집합: usernames(아이디→uid, 정식 가입 때만 생성)에서 얻는다. 15초 캐시. 읽기가 거절되면 빈 집합.
  let regCache = { t: 0, set: new Set() };
  let usersCache = { t: 0, v: null }; // 15초 캐시: '정식 회원' 목록이 회원 수만큼 개별 읽기를 하지 않도록 users 를 한 번만 읽는다
  const usersAll = async () => { if (usersCache.v && now() - usersCache.t < 15000) return usersCache.v; const v = (await valSoft('users')) || {}; usersCache = { t: now(), v }; return v; };
  async function regUids() {
    if (now() - regCache.t < 15000) return regCache.set;
    // 정식 회원 = usernames(아이디 가입) ∪ adminRoster(관리자, 이메일 로그인) ∪ ipLog.p 가 anonymous 가 아닌 계정(구글 등 소셜 로그인)
    const [v, roster, ipl] = await Promise.all([valSoft('usernames'), valSoft('adminRoster'), valSoft('ipLog')]);
    const set = new Set(v && typeof v === 'object' ? Object.values(v).filter((x) => typeof x === 'string') : []);
    if (roster && typeof roster === 'object') Object.keys(roster).forEach((u) => set.add(u));
    if (ipl && typeof ipl === 'object') for (const [u, r] of Object.entries(ipl)) if (r && ['password', 'google', 'other'].includes(r.p)) set.add(u);
    regCache = { t: now(), set };
    return set;
  }
  async function memberStats() {
    const [reg, usersSnap] = await Promise.all([regUids(), db.ref('users').get()]);
    let regWithProfile = 0; reg.forEach((u) => { if (usersSnap.hasChild(u)) regWithProfile += 1; });
    const guests = Math.max(0, usersSnap.numChildren() - regWithProfile); // 가입 기록은 있으나 프로필이 없는 가입자도 '정식 회원' 수에 포함
    return { total: reg.size + guests, registered: reg.size, guests };
  }

  async function enrich(ctx, rows) { // rows: [[uid, profile]]
    const uids = rows.map(([u]) => u);
    const reg = await regUids();
    const [am, mods, onl, accs, socs] = await Promise.all([authMap(uids), val('moderation'), Promise.all(uids.map((u) => val(`online/${u}/t`))), Promise.all(uids.map((u) => valSoft(`accounts/${u}`))), Promise.all(uids.map((u) => valSoft(`socialAccounts/${u}`)))]);
    const ips = await Promise.all(uids.map((u) => valSoft(`ipLog/${u}`)));
    const [atts, adjs] = await Promise.all([Promise.all(uids.map((u) => valSoft(`attend/${u}`))), Promise.all(uids.map((u) => valSoft(`attendAdj/${u}`)))]); // v6.11.3: 목록의 계급 칸 — 누적 출석일수(ad)와 관리자 최소 계급(al)
    const cutoff = now() - 10 * 60 * 1000;
    const rosterV = await valSoft('adminRoster'); const adm = new Set(rosterV && typeof rosterV === 'object' ? Object.keys(rosterV) : []);
    return rows.map(([uid, p], i) => { const a = am[uid]; const acc = accs[i]; const soc = socs[i]; return { // v6.13.5: soc = 구글 등 소셜 로그인 회원이 앱에서 남긴 {em, p, c}(브라우저 직접 모드에서도 이메일·로그인 방식 표시)
      
      uid, np: !p, loginId: acc?.id || '', ipCc: ips[i]?.cc || '', ipH: ips[i]?.h || '', ipT: Number(ips[i]?.t) || 0, n: p?.n || '', e: p?.e || '', u: p?.u || '', cc: p?.cc || '', gd: p?.gd || '', c: p?.c || a?.created || 0, pv: p?.pv === true,
      email: canSeePII(ctx) ? (a?.email || acc?.em || soc?.em || '') : '', guest: reg.has(uid) || soc ? false : (a ? !!a.guest : !acc), disabled: !!a?.disabled, providers: a?.providers || (acc ? ['password'] : soc ? [String(soc.p || 'social')] : []),
      lastActive: Math.max(a?.lastRefresh || 0, Number(onl[i]) || 0), online: Number(onl[i]) > cutoff, isAdmin: !!a?.isAdmin || adm.has(uid), prov: ips[i]?.p || '',
      mod: mods?.[uid]?.state || 'active', ad: atts[i] && typeof atts[i] === 'object' ? Object.keys(atts[i]).length : 0, al: Number.isInteger(adjs[i]?.lv) ? Math.max(0, Math.min(8, adjs[i].lv)) : 0 }; });
  }

  async function listMembers(ctx, { q = '', filter = 'all', sort = 'reg', cursor = null, limit = 25 } = {}) {
    limit = Math.max(5, Math.min(50, Number(limit) || 25)); q = clip(q, 60).trim();
    let rows = []; let next = null;
    const profileOf = async (uid) => { const p = await val(`users/${uid}`); return p ? [uid, p] : null; };
    if (!q && filter === 'member') { // 정식 회원: users(프로필)가 아니라 usernames(가입 기록) 기준 — 프로필을 아직 안 만든 가입자도 빠뜨리지 않는다
      const reg = [...(await regUids())];
      const uAll = await usersAll(); const all = reg.map((u) => [u, uAll[u] || null]);
      all.sort((a, b) => (Number(b[1]?.c) || 0) - (Number(a[1]?.c) || 0));
      const start = Math.max(0, Number(cursor?.i) || 0); rows = all.slice(start, start + limit); next = start + limit < all.length ? { i: start + limit } : null;
    } else if (q) { // 검색: UID / 이메일 / 전화 / 아이디 / 국가 / 닉네임(접두)
      const found = new Map();
      const add = (r) => { if (r) found.set(r[0], r); };
      if (/^[A-Za-z0-9_-]{20,40}$/.test(q)) add(await profileOf(q));
      if (EMAIL_RE.test(q) && canSeePII(ctx)) { const u = await auth.getUserByEmail(q).catch(() => null); if (u) add(await profileOf(u.uid)); }
      if (/^\+?\d{7,15}$/.test(q) && canSeePII(ctx)) { const u = await auth.getUserByPhoneNumber(q.startsWith('+') ? q : `+${q}`).catch(() => null); if (u) add(await profileOf(u.uid)); }
      const un = await val(`usernames/${q.toLowerCase()}`); if (typeof un === 'string') add(await profileOf(un));
      if (EMAIL_RE.test(q) && canSeePII(ctx)) { const eu = await valSoft(`emailIdx/${sha256(q)}`); if (typeof eu === 'string') add(await profileOf(eu)); }
      if (/^[A-Z]{2}$/.test(q)) entries(await db.ref('users').orderByChild('cc').equalTo(q).limitToFirst(limit).get()).forEach(add);
      entries(await db.ref('users').orderByChild('n').startAt(q).endAt(`${q}`).limitToFirst(limit).get()).forEach(add);
      rows = [...found.values()].slice(0, limit);
    } else {
      const sortKey = { reg: 'c', name: 'n', country: 'cc' }[sort];
      const take = async (cur, n) => {
        if (filter === 'online') { const o = entries(await db.ref('online').orderByChild('t').startAt(now() - 10 * 60 * 1000).limitToLast(200).get()).sort((a, b) => b[1].t - a[1].t); return (await Promise.all(o.map(([u]) => profileOf(u)))).filter(Boolean); }
        if (filter === 'review' || filter === 'suspended') { const st = filter === 'review' ? ['review', 'restricted'] : ['suspended', 'banned']; const m = (await val('moderation')) || {}; return (await Promise.all(Object.keys(m).filter((u) => st.includes(m[u].state)).slice(0, 200).map(profileOf))).filter(Boolean); }
        if (sort === 'activity') { const o = entries(await db.ref('online').orderByChild('t').limitToLast(n + 1).get()).sort((a, b) => b[1].t - a[1].t); return (await Promise.all(o.map(([u]) => profileOf(u)))).filter(Boolean); }
        let qy = db.ref('users').orderByChild(sortKey || 'c');
        if (filter === 'new') qy = db.ref('users').orderByChild('c').startAt(now() - 7 * 86400000);
        else if (filter === 'phone') qy = db.ref('users').orderByChild('pv').equalTo(true);
        else if (cur != null) qy = sort === 'reg' || !sortKey ? qy.endBefore(cur.v, cur.k) : qy.startAfter(cur.v, cur.k);
        qy = (sort === 'reg' || !sortKey || filter === 'new') ? qy.limitToLast(n + 1) : qy.limitToFirst(n + 1);
        const arr = entries(await qy.get()); if (sort === 'reg' || !sortKey || filter === 'new') arr.reverse(); return arr;
      };
      const post = { member: (r) => !r.guest, unverified: (p) => p.pv !== true, guest: (r) => r.guest, inactive: (r) => !r.lastActive || now() - r.lastActive > 30 * 86400000, active: (r) => r.lastActive && now() - r.lastActive <= 7 * 86400000 }[filter];
      let cur = cursor; let guard = 0;
      while (rows.length < limit && guard < 6) {
        guard += 1;
        const raw = await take(cur, limit); const more = raw.length > limit; const page = raw.slice(0, limit);
        let got = page;
        if (post) { const en = await enrich(ctx, page); got = page.filter((r, i) => (filter === 'unverified' ? post(r[1]) : post(en[i]))); }
        rows.push(...got);
        const last = page[page.length - 1];
        next = more && last ? { v: last[1]?.[sortKey || 'c'] ?? 0, k: last[0] } : null;
        if (!post || !next || ['online', 'review', 'suspended', 'new', 'phone'].includes(filter)) break;
        cur = next;
      }
      rows = rows.slice(0, limit);
      if (['online', 'review', 'suspended', 'new', 'phone'].includes(filter) || sort === 'activity') next = null;
    }
    let out = await enrich(ctx, rows);
    if (!q) { // 게스트는 같은 IP(해시)끼리 한 줄로 묶는다: 페이지 안 대표 1명 + 전체 묶음 수. 정식 회원은 묶지 않는다.
      const reg = await regUids(); const seen = new Set(cursor?.seen || []); const keep = [];
      for (const r of out) {
        if (!r.guest || !r.ipH) { keep.push(r); continue; }
        if (seen.has(r.ipH)) continue; // 앞 페이지에서 이미 대표가 나온 묶음
        seen.add(r.ipH); keep.push(r);
      }
      const hs = [...new Set(keep.filter((r) => r.guest && r.ipH).map((r) => r.ipH))];
      const grp = {};
      await Promise.all(hs.map(async (h) => { const m = await db.ref('ipLog').orderByChild('h').equalTo(h).limitToFirst(200).get().catch(() => null); grp[h] = m ? entries(m).map(([u]) => u).filter((u) => !reg.has(u)) : []; }));
      for (const r of keep) if (r.guest && r.ipH) { const g = grp[r.ipH] || []; r.ipGroup = Math.max(1, g.length); r.ipGroupUids = g.slice(0, 20); }
      out = keep; if (next) next = { ...next, seen: [...seen].slice(-300) };
    }
    return { rows: out, next };
  }

  async function getMember(ctx, { uid }) {
    if (!uid || typeof uid !== 'string') fail('invalid-argument', 'BAD_UID');
    const [p, ur, mod, photo, rv, friendsN, chatsN, hosted] = await Promise.all([
      val(`users/${uid}`), auth.getUser(uid).catch(() => null), val(`moderation/${uid}`), db.ref(`photos/${uid}`).get(), val(`photoReview/${uid}`),
      db.ref(`friends/${uid}`).get(), db.ref(`userChats/${uid}`).get(), db.ref('events').orderByChild('h').equalTo(uid).get(),
    ]);
    if (!p && !ur) fail('not-found', 'NO_SUCH_MEMBER');
    const acc = await valSoft(`accounts/${uid}`); // 가입 시 앱이 저장한 {id, em, c} — 브라우저 직접 모드(Auth 조회 불가)에서도 아이디·이메일을 보여 준다
    const soc = acc ? null : await valSoft(`socialAccounts/${uid}`); // v6.13.5: 구글 등 소셜 로그인 회원 {em, p, c}
    const a = authRow(ur) || (acc ? { email: acc.em || '', phone: '', verified: false, disabled: false, providers: ['password'], guest: false, created: Number(acc.c) || 0, lastSignIn: 0, lastRefresh: 0, isAdmin: false }
      : soc ? { email: soc.em || '', phone: '', verified: false, disabled: false, providers: [String(soc.p || 'social')], guest: false, created: Number(soc.c) || 0, lastSignIn: 0, lastRefresh: 0, isAdmin: false } : null);
    if (a && !a.email && (acc?.em || soc?.em)) a.email = acc?.em || soc.em;
    const ipRec = await valSoft(`ipLog/${uid}`);
    const pii = canSeePII(ctx);
    const [reportsAgainst, reportsBy, hist, loc, onl, joins] = await Promise.all([
      db.ref('reports').orderByChild('target').equalTo(uid).limitToLast(20).get(), db.ref('reports').orderByChild('by').equalTo(uid).limitToLast(20).get(),
      db.ref('adminAudit').orderByChild('tg').equalTo(uid).limitToLast(30).get(), val(`locations/${uid}`), val(`online/${uid}`), db.ref('eventJoin').get(),
    ]);
    let joined = 0; joins.forEach((ev) => { if (ev.hasChild(uid)) joined += 1; });
    const groups = []; chatsN.forEach((c) => { if (String(c.key).startsWith('g')) groups.push(c.key); });
    return {
      uid, profile: p || null, loginId: acc?.id || '', ip: ipRec ? { cc: ipRec.cc || '', h: ipRec.h || '', t: Number(ipRec.t) || 0 } : null,
      auth: a ? { email: pii ? a.email : '', phone: pii ? a.phone : '', verified: a.verified, disabled: a.disabled, providers: a.providers, guest: a.guest, created: a.created, lastSignIn: a.lastSignIn, lastRefresh: a.lastRefresh, isAdmin: a.isAdmin } : null,
      moderation: mod || null, photo: { has: photo.exists(), review: rv || null }, photoD: (() => { const d = photo.exists() ? photo.child('d').val() : ''; return typeof d === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(d) && d.length < 400000 ? d : ''; })(), // 회원이 마지막으로 저장한 사진(관리자 화면 표시용)
      location: { sharing: !!loc, cc: loc?.cc || onl?.cc || '', t: loc?.t || onl?.t || 0 },
      counts: { friends: friendsN.numChildren(), chats: chatsN.numChildren(), groups: groups.length, hosted: hosted.numChildren(), joined, reportsAgainst: reportsAgainst.numChildren(), reportsBy: reportsBy.numChildren() },
      reports: entries(reportsAgainst).map(([id, r]) => ({ id, why: r.why, t: r.t, src: r.c?.src || '' })).reverse(),
      history: entries(hist).map(([id, r]) => ({ id, ...r })).reverse(),
    };
  }

  async function updateMember(ctx, { uid, patch, reason }) {
    if (!patch || typeof patch !== 'object') fail('invalid-argument', 'BAD_PATCH');
    const before = await val(`users/${uid}`); if (!before) fail('not-found', 'NO_SUCH_MEMBER');
    const upd = {}; const af = {}; const bf = {};
    for (const [k, v] of Object.entries(patch)) {
      if (!PROFILE_RULES[k]) fail('invalid-argument', `FIELD_NOT_ALLOWED:${k}`); // u(아이디)·c·pv·a18 등 신원 필드는 수정 불가
      if (v === '' || v === null) { if (k === 'n' || k === 'e') fail('invalid-argument', `REQUIRED:${k}`); upd[`users/${uid}/${k}`] = null; af[k] = null; bf[k] = before[k] ?? null; continue; }
      if (!PROFILE_RULES[k](v)) fail('invalid-argument', `INVALID:${k}`);
      upd[`users/${uid}/${k}`] = v; af[k] = v; bf[k] = before[k] ?? null;
    }
    if (!Object.keys(upd).length) fail('invalid-argument', 'EMPTY_PATCH');
    // 접속/위치 공개 카드(닉네임·아바타·소개·관심사·언어·국가)도 같은 값으로 맞춘다(있을 때만)
    for (const node of ['locations', 'online']) {
      if (await db.ref(`${node}/${uid}`).get().then((s) => s.exists())) for (const k of ['n', 'e', 'b', 'i', 'l', 'cc']) if (k in patch && patch[k] !== '') upd[`${node}/${uid}/${k}`] = patch[k];
    }
    await db.ref().update(upd);
    return { result: { ok: true }, audit: { a: 'member.update', tg: uid, rs: reason, b: bf, af } };
  }

  // ─────────── 출석 체크인(v6.11.1): 회원별 출석 날짜 조회·수정(관리자) ───────────
  const DAY_RE = /^20[0-9][0-9]-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/;
  async function attendGet(ctx, { uid }) {
    if (!uid || typeof uid !== 'string') fail('invalid-argument', 'BAD_UID');
    const o = (await val(`attend/${uid}`)) || {};
    const adj = (await valSoft(`attendAdj/${uid}`)) || {};
    return { uid, days: Object.keys(o).filter((k) => DAY_RE.test(k)).sort(), adj: { pa: Number.isInteger(adj.pa) ? adj.pa : 0, lv: Number.isInteger(adj.lv) ? adj.lv : 0 } };
  }
  async function attendSet(ctx, { uid, add = [], remove = [], adj, reason }) {
    if (!uid || typeof uid !== 'string') fail('invalid-argument', 'BAD_UID');
    if (!Array.isArray(add) || !Array.isArray(remove) || add.length + remove.length > 62) fail('invalid-argument', 'BAD_PATCH');
    const a = [...new Set(add.map(String))]; const r = [...new Set(remove.map(String))];
    if (![...a, ...r].every((k) => DAY_RE.test(k)) || a.some((k) => r.includes(k))) fail('invalid-argument', 'BAD_DAY');
    let adjUpd = null; // 점수 가감(pa)·최소 계급(lv) — 보내온 것만 바꾼다. 0/null 이면 해당 값을 지운다
    if (adj !== undefined) {
      if (!adj || typeof adj !== 'object') fail('invalid-argument', 'BAD_ADJ');
      adjUpd = {};
      if ('pa' in adj) { if (adj.pa !== null && (!Number.isInteger(adj.pa) || Math.abs(adj.pa) > 100000)) fail('invalid-argument', 'BAD_ADJ'); adjUpd.pa = adj.pa ? adj.pa : null; }
      if ('lv' in adj) { if (adj.lv !== null && (!Number.isInteger(adj.lv) || adj.lv < 0 || adj.lv > 8)) fail('invalid-argument', 'BAD_ADJ'); adjUpd.lv = adj.lv ? adj.lv : null; }
      if (!Object.keys(adjUpd).length) adjUpd = null;
    }
    if (!a.length && !r.length && !adjUpd) fail('invalid-argument', 'EMPTY_PATCH');
    const lim = new Date(now() + 2 * 86400000).toISOString().slice(0, 10); // 기기 시간대 차이를 감안해 모레까지는 허용하지 않는다
    if (a.some((k) => k > lim)) fail('invalid-argument', 'FUTURE_DAY');
    if (!(await db.ref(`users/${uid}`).get()).exists()) fail('not-found', 'NO_SUCH_MEMBER');
    const upd = {}; for (const k of a) upd[`attend/${uid}/${k}`] = now(); for (const k of r) upd[`attend/${uid}/${k}`] = null;
    let bAdj; if (adjUpd) { bAdj = (await valSoft(`attendAdj/${uid}`)) || {}; for (const [k, v] of Object.entries(adjUpd)) upd[`attendAdj/${uid}/${k}`] = v; }
    await db.ref().update(upd);
    return { result: { ok: true, added: a.length, removed: r.length, adj: !!adjUpd }, audit: { a: 'member.attend', tg: uid, rs: reason, b: { remove: r.slice(0, 10), ...(adjUpd ? { adj: bAdj } : {}) }, af: { add: a.slice(0, 10), n: a.length + r.length, ...(adjUpd ? { adj: adjUpd } : {}) } } };
  }

  // ─────────── 회원 생성 ───────────
  async function createMember(ctx, { loginId, email, nickname, status = 'active', mode = 'invite', reason }) {
    loginId = String(loginId || '').toLowerCase().trim(); email = String(email || '').trim().toLowerCase();
    if (!ID_RE.test(loginId)) fail('invalid-argument', 'BAD_ID');
    if (!EMAIL_RE.test(email) || email.length > 100) fail('invalid-argument', 'BAD_EMAIL');
    if (!PROFILE_RULES.n(nickname)) fail('invalid-argument', 'BAD_NICKNAME');
    if (!['active', ...MOD_STATES].includes(status)) fail('invalid-argument', 'BAD_STATUS');
    if (!['invite', 'temp'].includes(mode)) fail('invalid-argument', 'BAD_MODE');
    if ((await db.ref(`usernames/${loginId}`).get()).exists() || (await db.ref(`loginIds/${loginId}`).get()).exists() || (await db.ref(`adminLoginIds/${loginId}`).get()).exists()) fail('already-exists', 'ID_TAKEN');
    const h = sha256(email);
    if ((await db.ref(`emailIdx/${h}`).get()).exists() || await auth.getUserByEmail(email).then(() => true, () => false)) fail('already-exists', 'EMAIL_TAKEN');
    const tempPw = randomPassword();
    const user = await auth.createUser({ email, password: tempPw, displayName: nickname, emailVerified: false, disabled: false });
    try {
      await auth.setCustomUserClaims(user.uid, mode === 'temp' ? { tempPw: true } : null); // 신규 회원에게 관리자 권한은 절대 부여하지 않는다
      const t = now();
      await db.ref().update({
        [`users/${user.uid}`]: { n: nickname, e: 'm01', u: loginId, c: t, l: 'ko' },
        [`accounts/${user.uid}`]: { id: loginId, em: email, c: t }, [`loginIds/${loginId}`]: { u: user.uid, e: email },
        [`usernames/${loginId}`]: user.uid, [`emailIdx/${h}`]: user.uid,
      });
      if (status !== 'active') await applyModeration(ctx, user.uid, status, reason || 'created with restriction', 0);
    } catch (e) { await auth.deleteUser(user.uid).catch(() => {}); throw e; } // 일부만 만들어진 계정을 남기지 않는다
    const out = { uid: user.uid, loginId };
    if (mode === 'invite') out.resetLink = await auth.generatePasswordResetLink(email); // 회원이 직접 비밀번호를 설정(이메일 발송은 운영자가 전달)
    else out.tempPassword = tempPw;                                                   // 이 응답에서만 한 번 보여 준다(저장·로그 없음)
    return { result: out, audit: { a: 'member.create', tg: user.uid, rs: reason, af: { loginId, status, mode } } };
  }

  // ─────────── 회원 삭제(완전 삭제) ───────────
  // 순서: ①로그인 차단(disable+토큰 폐기) ②DB 정리(멱등) ③Auth 삭제. 중간 실패 시 재시도해도 안전하다.
  async function collectErase(uid, profile, email) {
    const u = {}; const set = (p) => { u[p] = null; };
    const [friends, chats, joins, groups] = await Promise.all([val(`friends/${uid}`), val(`userChats/${uid}`), db.ref('eventJoin').get(), db.ref('events').orderByChild('h').equalTo(uid).get()]);
    for (const f of Object.keys(friends || {})) { set(`friends/${f}/${uid}`); set(`shares/${f}/${uid}`); set(`shares/${uid}/${f}`); set(`shareState/${f}/${uid}`); }
    for (const [chatId, c] of Object.entries(chats || {})) {
      const ch = await val(`chats/${chatId}`);
      if (ch?.g === true) { // 그룹: 내 멤버십만 제거(다른 멤버가 남아 있으면 대화 유지)
        set(`chats/${chatId}/members/${uid}`); set(`userChats/${uid}/${chatId}`); set(`invites/${uid}/${chatId}`);
        const others = Object.keys(ch.members || {}).filter((m) => m !== uid);
        if (!others.length) { set(`chats/${chatId}`); set(`messages/${chatId}`); }
      } else { set(`chats/${chatId}`); set(`messages/${chatId}`); set(`calls/${chatId}`); if (c?.w) { set(`userChats/${c.w}/${chatId}`); set(`callInbox/${c.w}/${chatId}`); } }
    }
    groups.forEach((ev) => { set(`events/${ev.key}`); set(`eventJoin/${ev.key}`); }); // 내가 연 모임 삭제
    joins.forEach((ev) => { if (ev.hasChild(uid)) set(`eventJoin/${ev.key}/${uid}`); });
    // 상대 키 기준 노드(내가 보낸 인사/요청/차단/초대/알림): 전수 조사(소규모 전제 — 규모가 커지면 역인덱스 노드 추가 필요)
    for (const n of ['waves', 'friendRequests', 'blocks', 'invites', 'alerts', 'reportIdx']) {
      const snap = await db.ref(n).get();
      snap.forEach((to) => { if (to.hasChild(uid)) set(`${n}/${to.key}/${uid}`); });
    }
    const alertsAll = await db.ref('alerts').get();
    alertsAll.forEach((to) => to.forEach((a) => { if (a.val()?.from === uid) set(`alerts/${to.key}/${a.key}`); }));
    for (const n of ['users', 'accounts', 'socialAccounts', 'ipLog', 'locations', 'online', 'photos', 'photoQueue', 'photoReview', 'moderation', 'waves', 'friendRequests', 'blocks',
      'friends', 'shares', 'shareState', 'userChats', 'invites', 'alerts', 'checkins', 'pushTokens', 'callInbox', 'reportIdx']) set(`${n}/${uid}`);
    if (profile?.u) { set(`usernames/${profile.u}`); set(`loginIds/${profile.u}`); }
    if (email) set(`emailIdx/${sha256(email)}`);
    return u;
  }
  async function eraseMember(uid) {
    const [profile, user] = await Promise.all([val(`users/${uid}`), auth.getUser(uid).catch(() => null)]);
    if (user) { await auth.updateUser(uid, { disabled: true }); await auth.revokeRefreshTokens(uid); }
    const updates = await collectErase(uid, profile, user?.email);
    const paths = Object.keys(updates); let n = 0;
    for (let i = 0; i < paths.length; i += 400) { const part = {}; paths.slice(i, i + 400).forEach((p) => { part[p] = null; }); await db.ref().update(part); n += Object.keys(part).length; }
    if (user) await auth.deleteUser(uid);
    return { paths: n, authDeleted: !!user };
  }
  async function deleteMember(ctx, { uid, reason, confirmUid }) {
    if (!uid || confirmUid !== uid) fail('invalid-argument', 'CONFIRM_MISMATCH'); // 화면에서 UID 를 다시 입력해야 한다
    if (uid === ctx.uid) fail('failed-precondition', 'CANNOT_DELETE_SELF');
    const roster = (await val('adminRoster')) || {};
    const user = await auth.getUser(uid).catch(() => null);
    if (roster[uid] || user?.customClaims?.admin === true) fail('failed-precondition', 'CANNOT_DELETE_ADMIN'); // 관리자는 회원 관리로 삭제 불가(관리자 관리에서 먼저 권한 회수)
    if (!(await db.ref(`users/${uid}`).get()).exists() && !user) fail('not-found', 'NO_SUCH_MEMBER');
    const r = await eraseMember(uid);
    return { result: { ok: true, ...r }, audit: { a: 'member.delete', tg: uid, rs: reason, af: r } };
  }

  // ─────────── 계정(Auth) 관리 ───────────
  async function accountAction(ctx, { uid, action, reason }) {
    const user = await auth.getUser(uid).catch(() => null); if (!user) fail('not-found', 'NO_AUTH_ACCOUNT');
    if (user.customClaims?.admin === true && uid !== ctx.uid) fail('failed-precondition', 'CANNOT_MODIFY_ADMIN');
    const out = { ok: true };
    if (action === 'disable') { if (uid === ctx.uid) fail('failed-precondition', 'CANNOT_DISABLE_SELF'); await auth.updateUser(uid, { disabled: true }); await auth.revokeRefreshTokens(uid); }
    else if (action === 'enable') await auth.updateUser(uid, { disabled: false });
    else if (action === 'revoke') await auth.revokeRefreshTokens(uid);
    else if (action === 'resetLink') { if (!user.email) fail('failed-precondition', 'NO_EMAIL'); out.resetLink = await auth.generatePasswordResetLink(user.email); }
    else if (action === 'forcePw') { if (!user.email) fail('failed-precondition', 'NO_EMAIL'); await auth.revokeRefreshTokens(uid); out.resetLink = await auth.generatePasswordResetLink(user.email); out.note = 'sessions-revoked-link-issued'; }
    else fail('invalid-argument', 'BAD_ACTION');
    return { result: out, audit: { a: `account.${action}`, tg: uid, rs: reason } };
  }

  // ─────────── 제재(모더레이션) ───────────
  async function applyModeration(ctx, uid, state, reason, expiresAt) {
    const upd = {};
    if (state === 'active') { upd[`moderation/${uid}`] = null; }
    else {
      upd[`moderation/${uid}`] = { state, by: ctx.uid, t: now(), rs: clip(reason, 200), ...(expiresAt ? { exp: Number(expiresAt) } : {}) };
      upd[`locations/${uid}`] = null; upd[`online/${uid}`] = null; // 노출 즉시 중단(쓰기 차단은 규칙이 강제)
    }
    await db.ref().update(upd);
    const u = await auth.getUser(uid).catch(() => null);
    if (u && !u.customClaims?.admin) {
      if (state === 'banned') { await auth.updateUser(uid, { disabled: true }); await auth.revokeRefreshTokens(uid); }
      else if (state === 'active' && u.disabled) await auth.updateUser(uid, { disabled: false });
    }
  }
  async function moderate(ctx, { uid, state, reason, expiresAt }) {
    if (![...MOD_STATES, 'active'].includes(state)) fail('invalid-argument', 'BAD_STATE');
    if (state !== 'active' && !String(reason || '').trim()) fail('invalid-argument', 'REASON_REQUIRED');
    if (uid === ctx.uid) fail('failed-precondition', 'CANNOT_MODERATE_SELF');
    const roster = (await val(`adminRoster/${uid}`)); if (roster) fail('failed-precondition', 'CANNOT_MODERATE_ADMIN');
    if (ROLE_RANK[ctx.role] < ROLE_RANK.admin && ['suspended', 'banned'].includes(state)) fail('permission-denied', 'NEEDS_ADMIN'); // 모더레이터는 검토/제한까지
    if (expiresAt && (!Number.isFinite(Number(expiresAt)) || Number(expiresAt) <= now())) fail('invalid-argument', 'BAD_EXPIRY');
    if (!(await db.ref(`users/${uid}`).get()).exists()) fail('not-found', 'NO_SUCH_MEMBER');
    const prev = await val(`moderation/${uid}`);
    await applyModeration(ctx, uid, state, reason, expiresAt);
    return { result: { ok: true }, audit: { a: `moderation.${state}`, tg: uid, rs: reason, b: prev?.state || 'active', af: { state, exp: expiresAt || 0 } } };
  }

  // ─────────── 신고 · 사진 ───────────
  async function listReports(ctx, { status = 'open', limit = 100 } = {}) {
    const [rs, rv, mod] = await Promise.all([db.ref('reports').orderByChild('t').limitToLast(Math.min(300, limit)).get(), val('reportReview'), val('moderation')]);
    const all = entries(rs).map(([id, r]) => ({ id, ...r })); const by = {};
    all.forEach((r) => { (by[r.target] ||= new Set()).add(r.by); });
    const rows = all.map((r) => ({ ...r, review: rv?.[r.id]?.s || '', note: rv?.[r.id]?.n || '', as: rv?.[r.id]?.as || '', ageH: Math.floor((now() - (r.t || 0)) / 3600000), reporters: by[r.target].size, mod: mod?.[r.target]?.state || 'active' }))
      .filter((r) => (status === 'all' ? true : status === 'open' ? !r.review || r.review === 'reviewing' : r.review === status)).sort((a, b) => b.t - a.t);
    return { rows };
  }
  async function reportAction(ctx, { id, action, reason, note, assignee }) {
    const map = { dismiss: 'dismissed', reviewing: 'reviewing', actioned: 'actioned', note: null };
    if (!(action in map)) fail('invalid-argument', 'BAD_ACTION');
    const rep = await val(`reports/${id}`); if (!rep) fail('not-found', 'NO_SUCH_REPORT');
    const prev = (await valSoft(`reportReview/${id}`)) || {};
    const rec = { s: map[action] || prev.s || 'reviewing', by: ctx.uid, t: now() }; // 메모·담당자만 바꿀 때는 상태를 유지(없으면 '검토 중')
    const nn = note !== undefined ? clip(note, 200).trim() : prev.n; const aa = assignee !== undefined ? (assignee === 'me' ? (ctx.id || String(ctx.uid).slice(0, 8)) : clip(assignee, 40).trim()) : prev.as;
    if (nn) rec.n = nn; if (aa) rec.as = aa;
    await db.ref(`reportReview/${id}`).set(rec);
    return { result: { ok: true }, audit: { a: `report.${action}`, tg: id, rs: reason, af: { target: rep.target } } };
  }
  async function listPhotos(ctx, { status = 'pending', limit = 20, cursor = null } = {}) {
    limit = Math.min(30, limit);
    if (status === 'pending') {
      let q = db.ref('photoQueue').orderByChild('t'); if (cursor) q = q.startAfter(cursor.t, cursor.k);
      const arr = entries(await q.limitToFirst(limit + 1).get()); const more = arr.length > limit; const page = arr.slice(0, limit);
      const rows = await Promise.all(page.map(async ([uid, v]) => ({ uid, t: v.t, prev: (await val(`photoReview/${uid}`)) || null, name: (await val(`users/${uid}/n`)) || '', d: (await val(`photos/${uid}/d`)) || '' })));
      return { rows, next: more ? { t: page[page.length - 1][1].t, k: page[page.length - 1][0] } : null };
    }
    const arr = entries(await db.ref('photoReview').orderByChild('t').limitToLast(limit).get()).reverse();
    return { rows: arr.map(([uid, v]) => ({ uid, ...v })), next: null };
  }
  async function photoAction(ctx, { uid, decision, reason }) {
    if (!['approve', 'reject', 'remove'].includes(decision)) fail('invalid-argument', 'BAD_DECISION');
    const prof = await val(`users/${uid}`); if (!prof && decision === 'approve') fail('not-found', 'NO_SUCH_MEMBER');
    const prev = await val(`photoReview/${uid}`); const upd = {};
    if (decision === 'approve') { upd[`photoQueue/${uid}`] = null; upd[`photoReview/${uid}`] = { s: 'ok', by: ctx.uid, t: now(), n: prev?.n || 0 }; }
    else {
      const n = (prev?.n || 0) + 1;
      upd[`photos/${uid}`] = null; upd[`photoQueue/${uid}`] = null; upd[`photoReview/${uid}`] = { s: 'removed', by: ctx.uid, t: now(), n };
      if (prof && /^p[0-9a-z]{7}$/.test(prof.e || '')) { upd[`users/${uid}/e`] = prof.gd === 'f' ? 'f01' : 'm01'; for (const node of ['locations', 'online']) if ((await db.ref(`${node}/${uid}`).get()).exists()) upd[`${node}/${uid}/e`] = prof.gd === 'f' ? 'f01' : 'm01'; }
    }
    await db.ref().update(upd);
    const repeat = decision !== 'approve' && (prev?.n || 0) + 1 >= 3;
    return { result: { ok: true, repeatViolations: repeat }, audit: { a: `photo.${decision}`, tg: uid, rs: reason } };
  }

  // ─────────── 위치 · 소셜 · 채팅 · 모임 ───────────
  async function listLocations(ctx, { cc = '', limit = 100 } = {}) {
    limit = Math.min(200, limit);
    const snap = await db.ref('locations').orderByChild('t').limitToLast(limit).get();
    const rows0 = entries(snap).map(([uid, l]) => ({ uid, n: l.n, cc: l.cc || '', g: l.g, t: l.t, s: l.s || '' })).sort((a, b) => b.t - a.t);
    const ccs = [...new Set(rows0.map((r) => r.cc).filter(Boolean))].sort(); // 실제 공유 중인 국가 목록(필터 메뉴용)
    const rows = rows0.filter((r) => !cc || r.cc === cc);
    const cells = {}; rows.forEach((r) => { cells[r.g] = (cells[r.g] || 0) + 1; });
    const online = await db.ref('online').orderByChild('t').startAt(now() - 10 * 60 * 1000).get();
    const onlineSet = new Set(entries(online).map(([u]) => u));
    return { ccs, rows: rows.map((r) => ({ ...r, online: onlineSet.has(r.uid), cluster: cells[r.g] >= 8 })), stale: rows.filter((r) => now() - r.t > 30 * 60 * 1000).length,
      future: rows.filter((r) => r.t > now() + 120000).length, clusters: Object.entries(cells).filter(([, n]) => n >= 8).map(([g, n]) => ({ g, n })) }; // 정확한 좌표가 아닌 약 1km 격자(geohash 6자리)만 다룬다
  }
  async function locationAction(ctx, { action, uid, minutes = 30, reason }) {
    if (action === 'purgeStale') {
      const cutoff = now() - Math.max(10, Math.min(1440, Number(minutes) || 30)) * 60000;
      const snap = await db.ref('locations').orderByChild('t').endAt(cutoff).limitToFirst(500).get(); const upd = {}; let n = 0;
      snap.forEach((c) => { upd[`locations/${c.key}`] = null; n += 1; });
      if (n) await db.ref().update(upd);
      return { result: { ok: true, removed: n }, audit: { a: 'location.purgeStale', rs: reason, af: { removed: n, minutes } } };
    }
    if (action === 'hideUser') {
      if (!uid) fail('invalid-argument', 'BAD_UID');
      await db.ref().update({ [`locations/${uid}`]: null, [`online/${uid}`]: null });
      return { result: { ok: true }, audit: { a: 'location.hideUser', tg: uid, rs: reason } };
    }
    return fail('invalid-argument', 'BAD_ACTION');
  }
  async function listSocial(ctx, { uid = '' } = {}) {
    if (uid) {
      const [f, fr, bl, out] = await Promise.all([val(`friends/${uid}`), val(`friendRequests/${uid}`), val(`blocks/${uid}`), db.ref('friendRequests').get()]);
      const sent = []; out.forEach((to) => { if (to.hasChild(uid)) sent.push({ to: to.key, t: to.child(uid).val()?.t || 0 }); });
      return { uid, friends: Object.entries(f || {}).map(([u, v]) => ({ uid: u, n: v.n, t: v.t })), incoming: Object.entries(fr || {}).map(([u, v]) => ({ uid: u, n: v.n, t: v.t })), outgoing: sent, blocked: Object.keys(bl || {}) };
    }
    const [reqs, waves] = await Promise.all([db.ref('friendRequests').get(), db.ref('waves').get()]);
    const sent = {}; let pending = 0; reqs.forEach((to) => to.forEach((from) => { sent[from.key] = (sent[from.key] || 0) + 1; pending += 1; }));
    const wsent = {}; waves.forEach((to) => to.forEach((from) => { wsent[from.key] = (wsent[from.key] || 0) + 1; }));
    const susp = [...new Set([...Object.keys(sent), ...Object.keys(wsent)])].map((u) => ({ uid: u, requests: sent[u] || 0, waves: wsent[u] || 0 })).filter((r) => r.requests >= 10 || r.waves >= 15).sort((a, b) => (b.requests + b.waves) - (a.requests + a.waves)).slice(0, 30);
    return { pending, suspicious: susp };
  }
  async function socialAction(ctx, { action, a, b, reason }) {
    if (!a || !b || a === b) fail('invalid-argument', 'BAD_PAIR');
    if (action === 'removeFriendship') {
      await db.ref().update({ [`friends/${a}/${b}`]: null, [`friends/${b}/${a}`]: null, [`shares/${a}/${b}`]: null, [`shares/${b}/${a}`]: null });
      return { result: { ok: true }, audit: { a: 'social.removeFriendship', tg: `${a}|${b}`, rs: reason } };
    }
    if (action === 'clearRequest') { await db.ref().update({ [`friendRequests/${b}/${a}`]: null, [`friendRequests/${a}/${b}`]: null }); return { result: { ok: true }, audit: { a: 'social.clearRequest', tg: `${a}|${b}`, rs: reason } }; }
    return fail('invalid-argument', 'BAD_ACTION');
  }
  async function listChats(ctx, { uid = '' } = {}) { // 메타데이터만(본문 없음). 본문은 '신고에 첨부된 대화'로만 열람 가능
    if (uid) {
      const uc = (await val(`userChats/${uid}`)) || {};
      const rows = await Promise.all(Object.entries(uc).slice(0, 100).map(async ([id, c]) => { const ch = await val(`chats/${id}`); return { id, with: c.w, n: c.n, t: c.t, group: ch?.g === true, members: Object.keys(ch?.members || {}).length }; }));
      return { rows: rows.sort((x, y) => y.t - x.t) };
    }
    const [reports, today] = await Promise.all([db.ref('reports').orderByChild('t').limitToLast(200).get(), val(`statsDaily/${dayKey(now())}`)]);
    const withChat = entries(reports).filter(([, r]) => r.c?.src === 'chat').map(([id, r]) => ({ id, target: r.target, why: r.why, t: r.t, messages: r.m || [] })).reverse().slice(0, 50);
    return { reported: withChat, stats: { messagesToday: today?.msgs ?? null, callsToday: today?.calls ?? null } };
  }
  async function listEvents(ctx, { q = '', status = 'all' } = {}) {
    const ev = entries(await db.ref('events').limitToLast(500).get()); const joins = (await val('eventJoin')) || {};
    const rows = ev.map(([id, e]) => ({ id, title: e.t, host: e.h, hostName: e.hn, place: e.p, at: e.at, cap: e.cap, created: e.c, dis: e.dis === true,
      joined: Object.values(joins[id] || {}).filter((j) => j?.s === 'ok').length, requests: Object.values(joins[id] || {}).filter((j) => j?.s === 'req').length,
      status: e.dis ? 'hidden' : e.at < now() ? 'past' : 'upcoming' }))
      .filter((r) => (status === 'all' || r.status === status) && (!q || `${r.title} ${r.hostName} ${r.place}`.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => b.at - a.at);
    return { rows };
  }
  async function eventAction(ctx, { id, action, reason }) {
    const ev = await val(`events/${id}`); if (!ev) fail('not-found', 'NO_SUCH_EVENT');
    if (action === 'hide') await db.ref(`events/${id}/dis`).set(true);
    else if (action === 'unhide') await db.ref(`events/${id}/dis`).remove();
    else if (action === 'cancel') { const u = { [`events/${id}`]: null, [`eventJoin/${id}`]: null }; await db.ref().update(u); }
    else fail('invalid-argument', 'BAD_ACTION');
    return { result: { ok: true }, audit: { a: `event.${action}`, tg: id, rs: reason, b: { title: ev.t, host: ev.h } } };
  }

  // ─────────── 알림(FCM) ───────────
  async function sendNotification(ctx, { scope = 'all', cc = '', uids = [], title, body, url = '', reason }) {
    title = clip(title, 60).trim(); body = clip(body, 160).trim();
    if (!title || !body) fail('invalid-argument', 'TITLE_BODY_REQUIRED');
    if (url && !/^#\/[a-z0-9/_-]*$/i.test(url)) fail('invalid-argument', 'BAD_URL');
    let targets = null;
    if (scope === 'country') { if (!/^[A-Z]{2}$/.test(cc)) fail('invalid-argument', 'BAD_CC'); targets = new Set(entries(await db.ref('users').orderByChild('cc').equalTo(cc).get()).map(([u]) => u)); }
    else if (scope === 'uids') { if (!Array.isArray(uids) || !uids.length || uids.length > 200) fail('invalid-argument', 'BAD_UIDS'); targets = new Set(uids.map(String)); }
    else if (scope !== 'all') fail('invalid-argument', 'BAD_SCOPE');
    const tokenSnap = await db.ref('pushTokens').get(); const toks = []; const owners = new Set();
    tokenSnap.forEach((u) => { if (targets && !targets.has(u.key)) return; u.forEach((t) => { if (t.val()?.k) { toks.push({ uid: u.key, key: t.key, k: t.val().k }); owners.add(u.key); } }); });
    const rec = { t: now(), by: ctx.uid, scope, cc: scope === 'country' ? cc : '', title, body, tokens: toks.length, users: owners.size, sent: 0, failed: 0, status: 'pending' };
    const id = db.ref('adminNotify').push().key;
    if (!messaging) { rec.status = 'not-configured'; await db.ref(`adminNotify/${id}`).set(rec); return { result: { ok: false, status: rec.status, id }, audit: { a: 'notify.send', rs: reason, ok: false, err: 'not-configured' } }; }
    if (!toks.length) { rec.status = 'no-recipients'; await db.ref(`adminNotify/${id}`).set(rec); return { result: { ok: false, status: rec.status, id, tokens: 0 }, audit: { a: 'notify.send', rs: reason, af: { scope, tokens: 0 } } }; }
    const dead = {};
    for (let i = 0; i < toks.length; i += 500) {
      const part = toks.slice(i, i + 500);
      const res = await messaging.sendEachForMulticast({ tokens: part.map((p) => p.k), data: { title, body, url: url || '#/map', tag: `ppippi-ann-${id}` } });
      rec.sent += res.successCount; rec.failed += res.failureCount;
      res.responses.forEach((r, j) => { if (!r.success && /not-registered|invalid-argument|invalid-registration/.test(r.error?.code || '')) dead[`pushTokens/${part[j].uid}/${part[j].key}`] = null; });
    }
    if (Object.keys(dead).length) await db.ref().update(dead);
    rec.status = rec.sent ? (rec.failed ? 'partial' : 'sent') : 'failed';
    await db.ref(`adminNotify/${id}`).set(rec); // 실제 전송 결과(성공/실패 수)만 기록
    return { result: { ok: rec.sent > 0, id, status: rec.status, sent: rec.sent, failed: rec.failed, tokens: rec.tokens, users: rec.users }, audit: { a: 'notify.send', rs: reason, ok: rec.sent > 0, af: { scope, sent: rec.sent, failed: rec.failed } } };
  }
  async function listNotifications() { return { rows: entries(await db.ref('adminNotify').orderByChild('t').limitToLast(50).get()).map(([id, r]) => ({ id, ...r })).reverse() }; }

  // ─────────── 설정 ───────────
  const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o);
  const setPath = (o, p, v) => { const ks = p.split('.'); let c = o; ks.slice(0, -1).forEach((k) => { c[k] = c[k] || {}; c = c[k]; }); c[ks[ks.length - 1]] = v; };
  async function getSettings() {
    const [pub, priv] = await Promise.all([val('settings/public'), val('settings/private')]);
    const merged = JSON.parse(JSON.stringify(DEFAULT_SETTINGS)); const cur = { public: pub || {}, private: priv || {} };
    Object.keys(SETTING_SCHEMA).forEach((k) => { const v = getPath(cur, k); if (v !== undefined) setPath(merged, k, v); });
    return { settings: merged, schema: Object.fromEntries(Object.entries(SETTING_SCHEMA).map(([k, s]) => [k, { t: s.t, scope: s.scope, critical: !!s.critical, min: s.min, max: s.max, v: s.v }])) };
  }
  async function setSettings(ctx, { patch, reason, confirm }) {
    if (!patch || typeof patch !== 'object' || !Object.keys(patch).length) fail('invalid-argument', 'EMPTY_PATCH');
    const cur = (await getSettings()).settings; const upd = {}; const bf = {}; const af = {}; let critical = false;
    for (const [k, v] of Object.entries(patch)) {
      const s = SETTING_SCHEMA[k]; if (!s) fail('invalid-argument', `UNKNOWN_SETTING:${k}`);
      const ok = s.t === 'bool' ? typeof v === 'boolean' : s.t === 'num' ? Number.isFinite(v) && v >= s.min && v <= s.max : s.t === 'enum' ? s.v.includes(v)
        : typeof v === 'string' && v.length <= s.max && (!s.re || s.re.test(v));
      if (!ok) fail('invalid-argument', `INVALID_SETTING:${k}`);
      if (s.critical) critical = true;
      bf[k] = getPath(cur, k); af[k] = v; upd[`settings/${k.replace(/\./g, '/')}`] = v;
    }
    const merged = { public: { ...cur.public }, private: { ...cur.private } };
    Object.entries(af).forEach(([k, v]) => setPath(merged, k, v));
    if (merged.public.radiusDef > merged.public.radiusMax) fail('invalid-argument', 'RADIUS_ORDER');
    if (merged.private.reportSuspend <= merged.private.reportReview) fail('invalid-argument', 'THRESHOLD_ORDER');
    if (critical && confirm !== true) fail('failed-precondition', 'CONFIRM_REQUIRED'); // 점검 모드·가입/게스트/모임/위치 스위치는 명시 확인 필요
    await db.ref().update(upd);
    return { result: { ok: true, critical }, audit: { a: 'settings.update', rs: reason, b: bf, af } };
  }

  // ─────────── 관리자 관리 ───────────
  async function listAdmins() { const r = (await val('adminRoster')) || {}; return { rows: Object.entries(r).map(([uid, v]) => ({ uid, id: v.id || '', role: v.role || 'moderator', t: v.t || 0, pwAt: v.pwAt || 0 })) }; }
  async function manageAdmin(ctx, { action, uid, role, reason }) {
    const roster = (await val('adminRoster')) || {};
    if (action === 'grant') {
      if (!['admin', 'moderator'].includes(role)) fail('invalid-argument', 'BAD_ROLE'); // super 는 프로비저닝으로만
      const u = await auth.getUser(uid).catch(() => null); if (!u) fail('not-found', 'NO_AUTH_ACCOUNT');
      if (u.customClaims?.admin === true && roster[uid]?.role === 'super') fail('failed-precondition', 'CANNOT_CHANGE_SUPER');
      if (!u.email || u.providerData?.length === 0) fail('failed-precondition', 'MUST_BE_REGISTERED_MEMBER'); // 게스트에게는 관리자 권한 불가
      await auth.setCustomUserClaims(uid, { ...(u.customClaims || {}), admin: true, role, mustChange: false });
      await db.ref(`adminRoster/${uid}`).set({ role, id: (await val(`users/${uid}/u`)) || '', t: now(), by: ctx.uid });
      await auth.revokeRefreshTokens(uid);
    } else if (action === 'revoke') {
      if (uid === ctx.uid) fail('failed-precondition', 'CANNOT_REVOKE_SELF');
      const supers = Object.entries(roster).filter(([, v]) => v.role === 'super');
      if (roster[uid]?.role === 'super' && supers.length <= 1) fail('failed-precondition', 'LAST_SUPER');
      const u = await auth.getUser(uid).catch(() => null);
      if (u) { const c = { ...(u.customClaims || {}) }; delete c.admin; delete c.role; delete c.mustChange; await auth.setCustomUserClaims(uid, c); await auth.revokeRefreshTokens(uid); }
      await db.ref(`adminRoster/${uid}`).remove();
    } else fail('invalid-argument', 'BAD_ACTION');
    return { result: { ok: true }, audit: { a: `admin.${action}`, tg: uid, rs: reason, af: { role: role || null } } };
  }

  // ─────────── 대시보드 · 분석(집계 캐시) ───────────
  async function computeSummary() {
    const t = now(); const dayMs = 86400000;
    const summary = { at: t, measured: {}, estimated: {} };
    // Auth 메타데이터: 게스트/정지/가입 추이/활동(최근 로그인 갱신 기준) — 최대 20,000계정까지 집계(그 이상이면 truncated 표시)
    let token; let seen = 0; const reg = {}; const guestReg = {}; let guests = 0; let disabled = 0; let dau = 0; let wau = 0; let mau = 0; let admins = 0;
    try { do {
      const page = await auth.listUsers(1000, token); token = page.pageToken;
      for (const u of page.users) {
        seen += 1; const created = Date.parse(u.metadata?.creationTime || '') || 0; const last = Date.parse(u.metadata?.lastRefreshTime || u.metadata?.lastSignInTime || '') || 0;
        const guest = !u.email && !(u.providerData || []).length;
        if (u.customClaims?.admin) { admins += 1; continue; }
        if (guest) guests += 1; if (u.disabled) disabled += 1;
        const dk = dayKey(created); if (t - created < 95 * dayMs) { (guest ? guestReg : reg)[dk] = ((guest ? guestReg : reg)[dk] || 0) + 1; }
        if (t - last < dayMs) dau += 1; if (t - last < 7 * dayMs) wau += 1; if (t - last < 30 * dayMs) mau += 1;
      }
    } while (token && seen < 20000); } catch (e) { if (e.code !== 'unavailable') throw e; summary.authUnavailable = true; } // 브라우저 직접 모드: Auth 집계 불가(0 으로 위장하지 않고 표시)
    summary.authTruncated = !!token; summary.srv = !summary.authUnavailable; summary.srvAt = t; // srv: 서버(Admin SDK)가 Auth 까지 집계한 값
    summary.measured = { accounts: seen - admins, guests, disabled, dau, wau, mau, admins };
    summary.regDaily = Object.fromEntries(Object.keys({ ...reg, ...guestReg }).sort().map((k) => [k, { m: reg[k] || 0, g: guestReg[k] || 0 }]));
    const [users, online, locs, fr, friends, userChats, events, joinsKeys, reports, reviews, photoQ, mods, tokensKeys] = await Promise.all([
      val('users'), db.ref('online').orderByChild('t').startAt(t - 10 * 60 * 1000).get(), keys('locations'), val('friendRequests'), val('friends'), val('userChats'),
      val('events'), keys('eventJoin'), keys('reports'), keys('reportReview'), keys('photoQueue'), val('moderation'), keys('pushTokens')]);
    const U = Object.values(users || {}); const byCc = {}; const byGd = { m: 0, f: 0, u: 0 }; let pv = 0; let complete = 0;
    U.forEach((p) => { if (p.cc) byCc[p.cc] = (byCc[p.cc] || 0) + 1; byGd[p.gd || 'u'] += 1; if (p.pv) pv += 1; if (p.n && p.i && p.b) complete += 1; });
    const monthAgo = t - 30 * dayMs;
    summary.members = { total: U.length, new1d: U.filter((p) => p.c > t - dayMs).length, new7d: U.filter((p) => p.c > t - 7 * dayMs).length, new30d: U.filter((p) => p.c > monthAgo).length,
      phoneVerified: pv, profileComplete: complete, review: Object.values(mods || {}).filter((m) => m.state === 'review' || m.state === 'restricted').length,
      suspended: Object.values(mods || {}).filter((m) => m.state === 'suspended' || m.state === 'banned').length };
    const onlineRows = entries(online); const onCc = {}; onlineRows.forEach(([, o]) => { onCc[o.cc] = (onCc[o.cc] || 0) + 1; });
    summary.location = { sharing: locs.length, online: onlineRows.length, onlineByCountry: onCc };
    summary.countries = byCc; summary.gender = byGd;
    const pairs = Object.values(friends || {}).reduce((a, f) => a + Object.keys(f).length, 0) / 2;
    const pend = Object.values(fr || {}).reduce((a, f) => a + Object.keys(f).length, 0);
    const chats = Object.values(userChats || {}); const active24 = chats.reduce((a, c) => a + Object.values(c).filter((x) => x.t > t - dayMs).length, 0) / 2;
    const evs = Object.values(events || {});
    summary.social = { friendships: Math.floor(pairs), pendingRequests: pend, conversations: Math.floor(chats.reduce((a, c) => a + Object.keys(c).length, 0) / 2), activeConversations24h: Math.floor(active24),
      groups: evs.length >= 0 ? Object.values(userChats || {}).reduce((a, c) => a + Object.keys(c).filter((k) => String(k).startsWith('g')).length, 0) : 0,
      events: evs.length, eventsActive: evs.filter((e) => e.at > t && !e.dis).length, eventJoinNodes: joinsKeys.length };
    const reviewSet = new Set(reviews);
    summary.safety = { reportsOpen: reports.filter((k) => !reviewSet.has(k)).length, reportsTotal: reports.length, photosPending: photoQ.length, pushRegisteredUsers: tokensKeys.length };
    return summary;
  }
  async function dashboard(ctx, { refresh = false, lite = false } = {}) {
    let s = await val('stats/summary');
    if (lite && s) return { summary: s, cached: true }; // 알림 센터용: 캐시만(재집계·추가 읽기 없음)
    // 서버(GitHub Actions)가 집계한 스냅샷이 3시간 안이면 그대로 쓴다(브라우저 재집계는 Auth 값을 못 채워 0 으로 덮어쓸 수 있음)
    const srvFresh = !!(s && s.srv && now() - s.at < 3 * 3600 * 1000);
    if (!s || (refresh && !(config.browserMode && srvFresh && now() - s.at < 5 * 60 * 1000)) || (!srvFresh && now() - s.at > 5 * 60 * 1000)) {
      const n = await computeSummary();
      if (n.authUnavailable && s && s.srv && s.measured) { // 브라우저 재집계: Auth 기반 값(DAU·게스트·가입 추이)은 직전 서버 스냅샷 값을 유지하고 시각을 표시
        n.measured = s.measured; n.regDaily = s.regDaily; n.authUnavailable = false; n.srv = true; n.srvAt = s.srvAt || s.at; n.authTruncated = !!s.authTruncated;
      }
      s = n; await db.ref('stats/summary').set(s);
    }
    const days = []; for (let i = 13; i >= 0; i -= 1) days.push(dayKey(now() - i * 86400000));
    const daily = (await Promise.all(days.map(async (d) => [d, (await val(`statsDaily/${d}`)) || null]))).filter(([, v]) => v);
    const recent = entries(await db.ref('adminAudit').orderByChild('t').limitToLast(8).get()).map(([id, r]) => ({ id, ...r })).reverse();
    const mods = entries(await db.ref('moderation').orderByChild('state').equalTo('suspended').limitToLast(5).get()).map(([uid, m]) => ({ uid, ...m }));
    return { summary: s, daily, recent, incidents: mods, cached: !refresh };
  }
  async function newsStatus() { // 뉴스 캐시 상태(국가별 마지막 갱신·건수) + 갱신 작업 기록. 키는 다루지 않는다.
    const [nc, jobs] = await Promise.all([valSoft('newsCache'), valSoft('systemJobs')]);
    const rows = Object.entries(nc || {}).map(([cc, v]) => ({ cc, t: v?.t || 0, lt: v?.lt || 0, n: Array.isArray(v?.list) ? v.list.length : (v?.list ? Object.keys(v.list).length : 0), nl: Array.isArray(v?.loc) ? v.loc.length : (v?.loc ? Object.keys(v.loc).length : 0) })).sort((a, b) => b.t - a.t);
    const newest = rows.reduce((a, r) => Math.max(a, r.t, r.lt), 0);
    return { rows, newest, job: jobs?.refreshNews || null, snapshot: jobs?.snapshotStats || null };
  }
  // v6.12.6: 방문자(비로그인 포함) — visits/{yyyymmdd}/{vid}. IP·uid 없음. 실시간 = 최근 3분 내 갱신.
  const LIVE_MS = 180000; const visitDay = (ms) => new Date(ms).toISOString().slice(0, 10).replace(/-/g, '');
  const topN = (m, n) => Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, n);
  async function listVisitors(ctx, { days = 7 } = {}) {
    const nd = Math.max(1, Math.min(90, Math.floor(Number(days)) || 7)); const t1 = now(); const keys = [];
    for (let i = 0; i < nd; i += 1) keys.push(visitDay(t1 - i * 86400000));
    const rows = []; let truncated = false;
    await Promise.all(keys.map(async (k) => {
      const snap = await db.ref(`visits/${k}`).orderByChild('t').limitToLast(3000).get().catch(() => null);
      const e = snap ? entries(snap) : []; if (e.length >= 3000) truncated = true;
      e.forEach(([vid, r]) => { if (r && typeof r === 'object') rows.push({ vid, day: k, ...r }); });
    }));
    rows.sort((a, b) => (b.t || 0) - (a.t || 0));
    const byCountry = {}; const byRegion = {}; const byDay = {}; const byAuth = { n: 0, g: 0, m: 0 }; const byDevice = { m: 0, t: 0, d: 0 }; const byPage = {}; let views = 0;
    rows.forEach((r) => {
      const cc = /^[A-Z]{2}$/.test(r.cc || '') ? r.cc : 'ZZ'; byCountry[cc] = (byCountry[cc] || 0) + 1;
      if (r.rg) { const k = `${cc}|${r.rg}`; byRegion[k] = (byRegion[k] || 0) + 1; }
      byDay[r.day] = (byDay[r.day] || 0) + 1; if (byAuth[r.au] !== undefined) byAuth[r.au] += 1; if (byDevice[r.dv] !== undefined) byDevice[r.dv] += 1;
      if (r.pg) byPage[r.pg] = (byPage[r.pg] || 0) + 1; views += Number(r.n) || 1;
    });
    const live = rows.filter((r) => (r.t || 0) >= t1 - LIVE_MS);
    const pick = (r) => ({ id: String(r.vid).slice(0, 6), day: r.day, f: r.f || 0, t: r.t || 0, cc: r.cc || 'ZZ', rg: r.rg || '', pg: r.pg || '', lg: r.lg || '', dv: r.dv || '', au: r.au || 'n', n: Number(r.n) || 1 });
    return { now: t1, days: nd, liveMs: LIVE_MS, total: rows.length, views, truncated, live: live.slice(0, 200).map(pick), liveCount: live.length,
      byCountry: topN(byCountry, 60), byRegion: topN(byRegion, 60).map(([k, n]) => { const [cc, ...rg] = k.split('|'); return [cc, rg.join('|'), n]; }),
      byDay: Object.keys(byDay).sort().map((d) => ({ d, v: byDay[d] })), byAuth, byDevice, byPage: topN(byPage, 12), recent: rows.slice(0, 200).map(pick) };
  }
  // 오래된 방문 기록 삭제(보관 기간 정책). super 전용. 규칙상 관리자는 visits 삭제 가능.
  async function purgeVisits(ctx, { keepDays = 90 } = {}) {
    const keep = Math.max(7, Math.min(365, Math.floor(Number(keepDays)) || 90)); const cutoff = visitDay(now() - keep * 86400000);
    const snap = await db.ref('visits').get(); const all = snap.exists() ? Object.keys(snap.val()) : []; const old = all.filter((k) => /^[0-9]{8}$/.test(k) && k < cutoff);
    for (const k of old) await db.ref(`visits/${k}`).remove();
    return { result: { removedDays: old.length, keepDays: keep }, audit: { a: 'visits.purge', tg: `keep=${keep}d`, rs: `removed ${old.length} days` } };
  }

  async function analytics(ctx, { from, to } = {}) {
    const toMs = Math.min(now(), Number(to) || now()); const fromMs = Math.max(toMs - 365 * 86400000, Number(from) || toMs - 30 * 86400000);
    if (fromMs > toMs) fail('invalid-argument', 'BAD_RANGE');
    const s = (await val('stats/summary')) || (await (async () => { const x = await computeSummary(); await db.ref('stats/summary').set(x); return x; })());
    const days = []; for (let t = fromMs; t <= toMs; t += 86400000) days.push(dayKey(t));
    const daily = (await Promise.all(days.slice(-120).map(async (d) => [d, (await val(`statsDaily/${d}`)) || {}]))).map(([d, v]) => ({ d, ...v }));
    const reg = Object.entries(s.regDaily || {}).filter(([d]) => d >= dayKey(fromMs) && d <= dayKey(toMs)).map(([d, v]) => ({ d, ...v }));
    const mod = entries(await db.ref('adminAudit').orderByChild('t').startAt(fromMs).endAt(toMs).limitToLast(2000).get()).map(([, r]) => r).filter((r) => String(r.a).startsWith('moderation.') || String(r.a).startsWith('report.'));
    const modDaily = {}; mod.forEach((r) => { const d = dayKey(r.t); modDaily[d] = (modDaily[d] || 0) + 1; });
    const m = s.members || {}; const me = s.measured || {};
    return { summary: s, reg, daily, modDaily: Object.entries(modDaily).map(([d, n]) => ({ d, n })).sort((a, b) => (a.d < b.d ? -1 : 1)),
      kpi: { profileCompletion: m.total ? m.profileComplete / m.total : null, phoneRate: m.total ? m.phoneVerified / m.total : null,
        retention30: me.mau && me.accounts ? me.mau / me.accounts : null, // 근사치: 최근 30일 내 활동 계정 / 전체 계정 (추정)
        stickiness: me.mau ? me.dau / me.mau : null },
      notes: { measured: ['members', 'location', 'social', 'safety', 'dau/wau/mau(Auth 최근 갱신 기준)', 'messages/calls/reports(일별 카운터, 배포 이후부터)'], estimated: ['retention30'], truncated: !!s.authTruncated } };
  }

  // ─────────── 감사 조회 · 시스템 ───────────
  async function auditList(ctx, { action = '', target = '', by = '', from = 0, to = 0, limit = 100, cursor = null } = {}) {
    limit = Math.min(200, limit);
    let q = db.ref('adminAudit').orderByChild('t');
    if (to) q = q.endAt(Number(to)); else if (cursor) q = q.endBefore(cursor);
    if (from) q = q.startAt(Number(from));
    const arr = entries(await q.limitToLast(limit * 3).get()).map(([id, r]) => ({ id, ...r })).reverse()
      .filter((r) => (!action || String(r.a).includes(action)) && (!target || String(r.tg).includes(target)) && (!by || r.by === by || r.bn === by)).slice(0, limit);
    return { rows: arr, next: arr.length === limit ? arr[arr.length - 1].t : null };
  }
  async function system() {
    const t0 = Date.now(); await db.ref('stats/summary/at').get(); const dbMs = Date.now() - t0;
    const t1 = Date.now(); const authOk = await auth.listUsers(1).then(() => true, () => false); const authMs = Date.now() - t1;
    const [logs, jobs, fails] = await Promise.all([db.ref('systemLog').orderByChild('t').limitToLast(30).get(), val('systemJobs'), db.ref('adminAudit').orderByChild('t').startAt(now() - 86400000).limitToLast(500).get()]);
    const failures24h = entries(fails).filter(([, r]) => r.ok === false).length;
    return { time: now(), db: { ok: true, ms: dbMs }, auth: { ok: authOk, ms: authMs }, functions: { ok: true, revision: config.revision || null, node: process.version, region: config.region || null },
      deployed: config.deployedVersion || null, failures24h, jobs: jobs || {}, logs: entries(logs).map(([id, r]) => ({ id, ...r })).reverse(), fcm: { configured: !!messaging } };
  }
  async function whoami(ctx) { const r = (await val(`adminRoster/${ctx.uid}`)) || {}; return { uid: ctx.uid, role: ctx.role, id: r.id || ctx.id || '', mustChange: false, pwAt: r.pwAt || 0 }; }

  // ─────────── 회원 신뢰·안전(v5.6.0) ───────────
  const trust = makeTrust({ db, now, val, entries, audit, fail, clip, applyModeration, regUids, ROLE_RANK, TS });

  // ─────────── 디스패처(권한·속도제한·감사의 단일 관문) ───────────
  const { trustSweep, _x: trustX, ...trustH } = trust;
  const HANDLERS = { ...trustH, whoami, dashboard, analytics, listVisitors, purgeVisits, listMembers, memberStats, getMember, attendGet, attendSet, updateMember, createMember, deleteMember, accountAction, moderate, listLocations, locationAction, listSocial, socialAction,
    listChats, listEvents, eventAction, listReports, reportAction, listPhotos, photoAction, sendNotification, listNotifications, newsStatus, getSettings, setSettings, system, audit: auditList, listAdmins, manageAdmin };
  async function call(action, tokenInfo, data) {
    const h = HANDLERS[action]; if (!h || !MIN_ROLE[action] && action !== 'listNotifications') fail('not-found', 'NO_SUCH_ACTION');
    const token = tokenInfo?.token; const uid = tokenInfo?.uid;
    if (!uid) fail('unauthenticated', 'LOGIN_REQUIRED');
    const role = roleOf(token); // ★ 권한은 Firebase ID 토큰의 커스텀 클레임(admin===true)으로만 판정
    if (!role) fail('permission-denied', 'NOT_ADMIN');
    if (token.mustChange === true) fail('permission-denied', 'PASSWORD_CHANGE_REQUIRED');
    if (ROLE_RANK[role] < ROLE_RANK[MIN_ROLE[action] || 'admin']) fail('permission-denied', 'INSUFFICIENT_ROLE');
    // 토큰은 유효하지만 권한이 이미 회수된 경우(만료 전)에도 즉시 차단: 서버 명단과 대조
    const roster = (await db.ref(`adminRoster/${uid}`).get()).val();
    if (!roster) fail('permission-denied', 'ADMIN_REVOKED');
    const ctx = { uid, role, id: roster.id || '' };
    if (config.browserMode && SERVER_ONLY.has(action)) fail('unavailable', 'SERVER_REQUIRED'); // 브라우저 모드: 서버(Admin SDK) 전용 동작
    if (!config.browserMode) await rateLimit(uid, HEAVY.has(action) ? 'heavy' : WRITE_ACTIONS.has(action) ? 'write' : 'read'); // adminRate 는 클라이언트 접근 불가
    try {
      const out = await h(ctx, data || {});
      if (WRITE_ACTIONS.has(action) && out && out.audit) { await audit(ctx, { ...out.audit, ok: out.audit.ok !== false }); return out.result; }
      if (SENSITIVE_READS.has(action)) await audit(ctx, { a: `view.${action}`, tg: String(data?.uid || data?.target || data?.action || ''), rs: '' });
      return out;
    } catch (e) {
      if (WRITE_ACTIONS.has(action)) await audit(ctx, { a: action, tg: String(data?.uid || data?.id || ''), ok: false, err: e.message, rs: data?.reason });
      if (!(e instanceof AdminError)) await sysLog(`admin.${action}`, e.message);
      throw e;
    }
  }

  return { call, trustSweep, trustX, adminSignIn, adminRecover, adminChangePassword, audit, sysLog, eraseMember, computeSummary, applyModeration, loginBlocked,
    _h: HANDLERS, DEFAULT_SETTINGS };
}

module.exports = { createCore, AdminError, passwordProblem, randomPassword, sha256, ROLE_RANK, MIN_ROLE, SETTING_SCHEMA, DEFAULT_SETTINGS, PROFILE_RULES, MOD_STATES };
