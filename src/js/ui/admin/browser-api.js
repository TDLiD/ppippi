// 관리자 '브라우저 직접 모드' — 서버(Cloud Functions/내 PC 서버) 없이 Firebase 로그인만으로 관리자 센터를 쓴다.
// 구조: ① Firebase Auth 이메일+비밀번호로 직접 로그인 ② 서버와 같은 관리자 코어(vendor/admin-core.src.txt)를 브라우저에서 실행
//       ③ 권한은 ID 토큰의 admin/role 클레임 + 서버 명단(adminRoster) + DB 규칙(firebase/database.rules.json)이 강제한다.
// 한계(솔직하게): Admin SDK 가 없으므로 Auth 계정 조작(정지/삭제/생성/관리자 지정/푸시 발송)은 실행하지 않고 'SERVER_REQUIRED' 로 거절한다.
import { sha256hex } from './sha256.js';
import { appCheckSiteKey } from '../../config/firebase-config.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.14.1/';
const loadScript = (src) => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('SDK_LOAD')); document.head.append(s); });

// Node 의 require('node:crypto') 대체: 코어가 쓰는 createHash('sha256') / randomInt 만 제공
const cryptoShim = {
  createHash: () => { let acc = ''; const o = { update(s) { acc += String(s); return o; }, digest() { return sha256hex(acc); } }; return o; },
  randomInt: (n) => { const a = new Uint32Array(1); const lim = 4294967296 - (4294967296 % n); let x; do { crypto.getRandomValues(a); x = a[0]; } while (x >= lim); return x % n; },
};
export async function loadCore() {
  const run = (src, req) => { const mod = { exports: {} }; new Function('require', 'module', 'exports', 'process', src)(req, mod, mod.exports, { version: 'browser' }); return mod.exports; };
  const [src, tsrc] = await Promise.all(['admin-core', 'trust-core'].map(async (n) => (await fetch(new URL(`src/js/ui/admin/vendor/${n}.src.txt`, document.baseURI), { cache: 'no-cache' })).text()));
  const trust = run(tsrc, (id) => { throw new Error(`NO_MODULE:${id}`); });
  return run(src, (id) => { if (id === 'node:crypto' || id === 'crypto') return cryptoShim; if (id === './trust-core') return trust; throw new Error(`NO_MODULE:${id}`); });
}

const unavailable = () => Object.assign(new Error('AUTH_ADMIN_UNAVAILABLE'), { code: 'unavailable' });
// Admin Auth 대용: 읽기성 호출은 '없음/불가'로, 변경 호출은 불가 오류로. (코어는 SERVER_ONLY 동작을 이 단계 전에 거절한다)
const authStub = {
  unavailable: true,
  getUser: async () => { throw unavailable(); }, getUsers: async () => ({ users: [] }), listUsers: async () => { throw unavailable(); },
  getUserByEmail: async () => { throw unavailable(); }, getUserByPhoneNumber: async () => { throw unavailable(); },
  updateUser: async () => { throw unavailable(); }, createUser: async () => { throw unavailable(); }, deleteUser: async () => { throw unavailable(); },
  setCustomUserClaims: async () => { throw unavailable(); }, revokeRefreshTokens: async () => { throw unavailable(); }, generatePasswordResetLink: async () => { throw unavailable(); },
  createCustomToken: async () => { throw unavailable(); },
};

export async function createBrowserApi({ firebaseConfig }) {
  await loadScript(`${SDK}firebase-app-compat.js`); await Promise.all([loadScript(`${SDK}firebase-auth-compat.js`), loadScript(`${SDK}firebase-database-compat.js`)]);
  const fb = globalThis.firebase; const app = fb.initializeApp(firebaseConfig, 'ppippi-admin');
  // v6.12.3: 일반 앱과 같은 App Check(Fraud Defense). 이 연결에도 없으면 '적용'을 켠 뒤 관리자 로그인이 막힌다. 실패해도 계속 진행.
  if (appCheckSiteKey) {
    try {
      if (['localhost', '127.0.0.1'].includes(location.hostname)) self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
      await loadScript(`${SDK}firebase-app-check-compat.js`);
      app.appCheck().activate(new fb.appCheck.ReCaptchaEnterpriseProvider(appCheckSiteKey), true);
    } catch (e) { console.warn('[ppippi-admin] App Check 초기화 실패(계속 진행)', e); }
  }
  const auth = app.auth(); const db = app.database();
  await auth.setPersistence(fb.auth.Auth.Persistence.SESSION); // 탭을 닫으면 관리자 세션 종료
  const { createCore, AdminError, passwordProblem } = await loadCore();
  const core = createCore({ db, auth: authStub, messaging: null, ServerValue: fb.database.ServerValue, config: { browserMode: true } });
  const cbs = new Set(); let sess = null;
  const err = (message, code = 'internal') => Object.assign(new Error(message), { code });
  /** v6.13.6: 회원 생성 — 서버(Admin SDK) 없이. 별도 Firebase 앱(임시 이름)으로 새 계정을 만들어 '본인 권한'으로 가입 기록(accounts·loginIds·usernames·emailIdx)을 쓴다.
   *  관리자 로그인 세션은 그대로 유지된다. 프로필·나이 동의는 회원이 처음 로그인할 때 직접 채운다(관리자가 대신 동의할 수 없다). 비밀번호는 저장하지 않는다. */
  async function createMemberDirect(token, uid, d) {
    if (!['admin', 'super'].includes(token.role)) throw err('INSUFFICIENT_ROLE', 'permission-denied');
    const loginId = String(d.loginId || '').toLowerCase().trim(); const email = String(d.email || '').trim().toLowerCase(); const nickname = String(d.nickname || '').trim();
    const status = d.status || 'active'; const mode = d.mode === 'temp' ? 'temp' : 'invite';
    if (!/^[a-z0-9_]{3,20}$/.test(loginId)) throw err('BAD_ID', 'invalid-argument');
    if (!/^[^ @]+@[^ @]+\.[^ @]{2,}$/.test(email) || email.length > 100) throw err('BAD_EMAIL', 'invalid-argument');
    if (nickname.length < 1 || nickname.length > 20) throw err('BAD_NICKNAME', 'invalid-argument');
    if (!['active', 'review', 'restricted'].includes(status)) throw err('BAD_STATUS', 'invalid-argument');
    const h = sha256hex(email);
    const taken = async (path) => (await db.ref(path).get()).exists();
    if (await taken(`usernames/${loginId}`) || await taken(`loginIds/${loginId}`)) throw err('ID_TAKEN', 'already-exists');
    if (await taken(`emailIdx/${h}`)) throw err('EMAIL_TAKEN', 'already-exists');
    const pick = (s) => s[cryptoShim.randomInt(s.length)];
    const all = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%^&*';
    const chars = [pick('abcdefghijkmnpqrstuvwxyz'), pick('ABCDEFGHJKLMNPQRSTUVWXYZ'), pick('23456789'), pick('!@#$%^&*')]; while (chars.length < 14) chars.push(pick(all));
    for (let i = chars.length - 1; i > 0; i -= 1) { const j = cryptoShim.randomInt(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
    const tempPw = chars.join('');
    const sec = fb.initializeApp(firebaseConfig, `ppippi-create-${Date.now()}`);
    let created = null;
    try {
      if (appCheckSiteKey) { try { sec.appCheck().activate(new fb.appCheck.ReCaptchaEnterpriseProvider(appCheckSiteKey), true); } catch { /* 계속 진행 */ } }
      const sa = sec.auth(); await sa.setPersistence(fb.auth.Auth.Persistence.NONE);
      try { created = (await sa.createUserWithEmailAndPassword(email, tempPw)).user; }
      catch (e) { throw err(/email-already-in-use/.test(e?.code) ? 'EMAIL_TAKEN' : /weak-password/.test(e?.code) ? 'INTERNAL' : /network/.test(e?.code) ? 'NETWORK' : 'INTERNAL', /email-already-in-use/.test(e?.code) ? 'already-exists' : 'internal'); }
      try { await created.updateProfile({ displayName: nickname }); } catch { /* 표시 이름은 선택 */ }
      try {
        await sec.database().ref().update({ [`usernames/${loginId}`]: created.uid, [`loginIds/${loginId}`]: { u: created.uid, e: email }, [`emailIdx/${h}`]: created.uid, [`accounts/${created.uid}`]: { id: loginId, em: email, c: Date.now() } });
      } catch (e) { try { await created.delete(); } catch { /* 무시 */ } created = null; throw err(/PERMISSION_DENIED/i.test(String(e?.code || e?.message)) ? 'ID_TAKEN' : 'INTERNAL', /PERMISSION_DENIED/i.test(String(e?.code || e?.message)) ? 'already-exists' : 'internal'); }
      const out = { uid: created.uid, loginId, direct: true };
      if (mode === 'invite') { try { await sa.sendPasswordResetEmail(email); out.mailSent = true; } catch { out.mailSent = false; } } else out.tempPassword = tempPw;
      try { await sa.signOut(); } catch { /* 무시 */ }
      if (status !== 'active') { try { await core.call('moderate', { token, uid }, { uid: out.uid, state: status, reason: String(d.reason || 'created with restriction') }); } catch { out.modFailed = true; } }
      try { await core.audit({ uid, id: '', role: token.role }, { a: 'member.create', tg: out.uid, rs: String(d.reason || ''), ok: true, af: { loginId, status, mode, direct: true } }); } catch { /* 기록 실패는 생성을 되돌리지 않는다 */ }
      return out;
    } finally { try { await sec.delete(); } catch { /* 무시 */ } }
  }
  async function read(user) {
    if (!user) return null;
    const c = (await user.getIdTokenResult()).claims;
    return c.admin === true ? { uid: user.uid, role: c.role || 'moderator', mustChange: c.mustChange === true, id: '' } : { uid: user.uid, denied: true };
  }
  async function publish(user) { sess = await read(user); cbs.forEach((cb) => cb(sess)); }
  auth.onAuthStateChanged((u) => { publish(u).catch(() => publish(null)); });
  setInterval(async () => { if (auth.currentUser) { try { await auth.currentUser.getIdToken(true); await publish(auth.currentUser); } catch { await auth.signOut(); } } }, 5 * 60 * 1000); // 권한 회수 반영
  const authErr = (e) => {
    const c = String(e?.code || '');
    console.warn('[ppippi-admin] 로그인 오류 코드:', c); // 화면에는 항상 같은 문구를 보이지만, 원인 구분용으로 코드만 콘솔에 남긴다(비밀번호는 기록하지 않음)
    if (/too-many-requests/.test(c)) return err('LOCKED', 'resource-exhausted');
    if (/network/.test(c)) return err('NETWORK', 'unavailable');
    if (/user-disabled|invalid-credential|wrong-password|user-not-found|invalid-email|invalid-login/.test(c)) return err('BAD_CREDENTIALS', 'unauthenticated');
    return err('BAD_CREDENTIALS', 'unauthenticated');
  };
  return {
    mode: 'live', transport: 'browser',
    onSession(cb) { cbs.add(cb); if (sess !== null || auth.currentUser === null) Promise.resolve().then(() => cb(sess)); return () => cbs.delete(cb); },
    async signIn(email, password) { // 로그인 입력은 '관리자 이메일'(ID→이메일 조회는 서버 전용 노드라 브라우저에서 불가)
      if (!/^[^ @]+@[^ @]+\.[^ @]{2,}$/.test(email)) throw err('NEED_EMAIL', 'invalid-argument');
      let cred; try { cred = await auth.signInWithEmailAndPassword(email, password); } catch (e) { throw authErr(e); }
      const r = await cred.user.getIdTokenResult(true);
      if (r.claims.admin !== true) { await auth.signOut(); throw err('BAD_CREDENTIALS', 'unauthenticated'); } // 일반 회원 계정은 동일한 오류(존재 여부 비노출)
      try { await core.audit({ uid: cred.user.uid, id: '', role: r.claims.role }, { a: 'admin.login', tg: cred.user.uid.slice(0, 8), ok: true, rs: '' }); } catch { /* 규칙 미배포 등: 로그인은 막지 않음 */ }
      return { mustChange: r.claims.mustChange === true, role: r.claims.role || 'moderator' };
    },
    async recover(email) { try { if (/^[^ @]+@[^ @]+\.[^ @]{2,}$/.test(email)) await auth.sendPasswordResetEmail(email); } catch { /* 항상 같은 안내 */ } },
    async changePassword(newPassword) {
      const u = auth.currentUser; if (!u) throw err('LOGIN_REQUIRED', 'unauthenticated');
      if ((await u.getIdTokenResult()).claims.mustChange === true) throw err('MUST_CHANGE_PC', 'failed-precondition'); // 클레임 해제는 Admin SDK(내 PC 스크립트)만 가능
      const p = passwordProblem(newPassword, { loginId: '' }); if (p) throw err(`WEAK_PASSWORD:${p}`, 'invalid-argument');
      try { await u.updatePassword(newPassword); } catch (e) { throw err(/requires-recent-login/.test(e?.code) ? 'RELOGIN_REQUIRED' : 'INTERNAL', 'failed-precondition'); }
      await auth.signOut();
    },
    async signOut() { await auth.signOut(); },
    async call(action, data) {
      const u = auth.currentUser; if (!u) throw err('LOGIN_REQUIRED', 'unauthenticated');
      const token = (await u.getIdTokenResult()).claims;
      if (action === 'createMember') { try { return await createMemberDirect(token, u.uid, data || {}); } catch (e) { if (e?.code && e.message) throw e; throw err(e?.message || 'INTERNAL'); } } // v6.13.6
      try { return await core.call(action, { token, uid: u.uid }, data); }
      catch (e) {
        if (e instanceof AdminError && e.message === 'SERVER_REQUIRED') import('./pc-dialog.js').then((m) => m.openPcDialog(m.pcSpec(action, data))).catch(() => {}); // v6.12.4: 오류 문구 대신 PC 명령 안내 창
        if (e instanceof AdminError) { if (['permission-denied', 'unauthenticated'].includes(e.code) && !/INSUFFICIENT_ROLE|NEEDS_ADMIN|CANNOT_|CONFIRM_/.test(e.message)) await auth.signOut().catch(() => {}); throw err(e.message, e.code); }
        if (/PERMISSION_DENIED/i.test(String(e?.code || e?.message))) throw err('RULES_DENIED', 'permission-denied'); // DB 규칙이 거절(역할 부족·규칙 미배포 등)
        throw err(e?.message || 'INTERNAL');
      }
    },
  };
}
