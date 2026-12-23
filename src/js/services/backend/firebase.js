// Firebase(Auth + Realtime Database) 백엔드. SDK 는 CDN ES 모듈을 필요할 때만 동적 로딩한다.
// DB 구조와 보안 규칙: docs/ARCHITECTURE.md, firebase/database.rules.json

import { emailHash } from '../../utils/emailhash.js';
import { fetchNet, ipGroupHash } from '../../utils/netinfo.js';
import { startVisitLog } from '../visits.js';
import { isChatImgUri } from '../../utils/image.js';
import { getLang } from '../../i18n/index.js';
import { firebaseConfig, appCheckSiteKey } from '../../config/firebase-config.js';
import { GEO, LIMITS, PUSH } from '../../config/constants.js';
import { coverPrefixes, queryWithSplit } from '../../utils/geohash.js';
import { pairId } from '../../utils/geo.js';
import { load, save } from '../../utils/storage.js';
import { isSafariLike } from '../../utils/browser.js';
import { googleAccessToken, facebookAccessToken } from '../social-sdk.js';
import { SOCIAL } from '../../config/social.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.14.1/';

/** v6.12.1: App Check(Fraud Defense). 실패해도 앱은 그대로 동작한다(적용 여부는 콘솔의 Enforce 설정이 정한다).
 *  로컬(localhost)에서는 디버그 토큰을 쓴다: 첫 실행 때 콘솔에 출력되는 토큰을 Firebase 콘솔 → App Check → 앱 → 디버그 토큰 관리에 등록(저장소에 커밋 금지). */
async function startAppCheck(app, acImport) {
  if (!appCheckSiteKey) return;
  try {
    const host = typeof location !== 'undefined' ? location.hostname : '';
    if (host === 'localhost' || host === '127.0.0.1') self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    const AC = await acImport;
    if (!AC) throw new Error('app-check SDK 를 받지 못함');
    AC.initializeAppCheck(app, { provider: new AC.ReCaptchaEnterpriseProvider(appCheckSiteKey), isTokenAutoRefreshEnabled: true });
  } catch (e) {
    console.warn('[ppippi] App Check 초기화 실패(무시하고 계속)', e);
  }
}

export async function createFirebaseBackend() {
  // v6.14.3: App Check SDK 도 다른 SDK 와 동시에 받는다(이전엔 세 개를 다 받은 뒤에야 요청해서 대시보드 표시가 그만큼 밀렸다). 초기화 순서는 그대로(인증·DB 보다 먼저)
  const [appMod, A, D, acMod] = await Promise.all([
    import(`${SDK}firebase-app.js`),
    import(`${SDK}firebase-auth.js`),
    import(`${SDK}firebase-database.js`),
    appCheckSiteKey ? import(`${SDK}firebase-app-check.js`).catch(() => null) : null,
  ]);
  const app = appMod.initializeApp(firebaseConfig);
  await startAppCheck(app, acMod);
  // v5.2.3: getAuth() 는 시작할 때 팝업/리다이렉트 리졸버를 같이 초기화해 gapi 스크립트·인증 iframe 을 받아 온다(로그인 상태 확인이 그만큼 늦어짐, 모바일에서 수 초).
  // initializeAuth + 지속성만 지정하고, 리졸버는 팝업 로그인을 실제로 할 때만 넘긴다.
  // v6.20.1: Safari/iPhone 은 팝업이 '탭 직후'가 아니면 차단된다. 리졸버를 initializeAuth 에 넘기면 Firebase 가 로그인 창 준비를 시작 때 미리 끝내 둔다(Safari 한정 — 시작이 조금 느려지는 대신 로그인이 열린다).
  // v6.20.4: Google·Facebook 을 토큰 직접 방식으로 쓰면 팝업 리졸버(firebaseapp.com 의 gapi·iframe)가 필요 없다. 미리 받으면 시작 화면의 '연결 준비 중'이 iPhone 에서 수 초 길어지므로 건너뛴다
  const tokenLogin = Boolean(SOCIAL.googleClientId && SOCIAL.facebookAppId);
  const auth = A.initializeAuth(app, { persistence: [A.indexedDBLocalPersistence, A.browserLocalPersistence, A.browserSessionPersistence], ...(isSafariLike() && !tokenLogin ? { popupRedirectResolver: A.browserPopupRedirectResolver } : {}) });
  const db = D.getDatabase(app);
  D.onValue(D.ref(db, '.info/connected'), () => {}); // 소켓 선연결: 인증 확인과 병렬로 WebSocket 핸드셰이크를 끝내 둔다
  startVisitLog({ D, db, auth, lang: getLang }); // v6.12.6: 익명 방문 기록(비로그인 포함, 실패해도 무시)
  // 이전 로그인 uid 가 있으면 인증 확인과 병렬로 내 프로필/계정을 미리 읽는다(요청은 SDK 가 인증 토큰이 준비된 뒤 전송 → 사람 계정이 다르면 거절되어 무시)
  const lastUid = String(load('lastUid', '') || '');
  const pre = lastUid ? { uid: lastUid, at: Date.now(), profile: D.get(D.ref(db, `users/${lastUid}`)).catch(() => null), account: D.get(D.ref(db, `accounts/${lastUid}`)).catch(() => null) } : null;
  const takePre = (kind, uid) => { if (!pre || pre.uid !== uid || Date.now() - pre.at > 60000 || !pre[kind]) return null; const p = pre[kind]; pre[kind] = null; return p; };
  const root = D.ref(db);
  const ref = (path) => D.ref(db, path);
  /** 메시지 수신자 uid 목록(나 포함). 그룹은 현재 멤버를 서버에서 읽는다 */
  const recipients = async (chatId, uid, peerUid, group) => {
    if (!group) return [uid, peerUid];
    const snap = await D.get(ref(`chats/${chatId}/members`));
    const ids = snap.exists() ? Object.keys(snap.val()) : [uid];
    return ids.includes(uid) ? ids : [uid, ...ids];
  };
  const ts = () => D.serverTimestamp();
  /** geohash '접두 일치' 범위 쿼리의 끝 문자. 반드시 이스케이프로 쓴다(눈에 안 보이는 문자라 직접 붙여 넣으면 편집 중 사라져 접두 조회가 0건이 된다) */
  const PREFIX_END = '\uf8ff';

  // 인증 이벤트 중계: 가입/로그인 같은 다단계 작업 중의 중간 상태(임시 익명 세션)는 앱에 알리지 않는다
  const cbs = new Set();
  let authBusy = false;
  const mapUser = (u) => (u ? { uid: u.uid, name: u.displayName || '', anonymous: u.isAnonymous, email: u.email || '', phone: u.phoneNumber || '', emailVerified: u.emailVerified === true } : null);
  /** v6.13.5: 구글 등 소셜 로그인 회원의 이메일·로그인 방식을 본인 기록(socialAccounts/{uid})에 남겨 관리자 목록에 보이게 한다. 실패해도 로그인은 유지 */
  const syncSocial = async (u) => {
    try {
      if (!u || u.isAnonymous || !u.email) return;
      const pd = (u.providerData || []).map((x) => x.providerId);
      if (pd.includes('password')) return; // 이메일 가입 회원은 accounts 에 이미 있다
      const p = pd.find((x) => x && x !== 'password') || 'social';
      const r = ref(`socialAccounts/${u.uid}`); const cur = (await D.get(r)).val();
      if (cur && cur.em === u.email && cur.p === p) return;
      await D.set(r, { em: String(u.email).slice(0, 100), p: p.slice(0, 30), c: Number(cur?.c) || Date.now() });
    } catch (e) { console.warn('[auth] social sync', e?.code || e); }
  };
  A.onAuthStateChanged(auth, (u) => { if (u && !u.isAnonymous) syncSocial(u); }); // 이미 로그인된 구글 회원은 다음 접속 때 한 번 채운다
  const firstAuth = new Promise((res) => { let first = true; A.onAuthStateChanged(auth, (u) => { if (first) { first = false; res(); return; } if (!authBusy && (u?.uid || null) === (auth.currentUser?.uid || null)) cbs.forEach((cb) => cb(mapUser(u))); }); }); // 비동기로 늦게 도착하는 중간 상태(임시 익명 세션 등)는 현재 사용자와 다르면 버린다
  const emitAuth = () => cbs.forEach((cb) => cb(mapUser(auth.currentUser)));
  async function withBusy(fn) { authBusy = true; try { return await fn(); } finally { authBusy = false; } }
  // 읽기 전용 조회(중복 확인/아이디→이메일)를 위한 임시 익명 세션. 만든 경우에만 작업 후 정리한다.
  async function ensureSession() { if (auth.currentUser) return false; await A.signInAnonymously(auth); return true; }
  async function releaseTemp(created) { if (!created) return; const u = auth.currentUser; try { await A.deleteUser(u); } catch { try { await A.signOut(auth); } catch { /* 무시 */ } } }
  let phoneConf = null; let phoneVerifier = null;
  let reauthAt = 0; // v6.19.0: 마지막 본인 확인 시각(메모리)
  let pendingFb = null; // v6.18.1: 메모리에만 잠깐 보관(저장하지 않음)
  const authError = (code) => Object.assign(new Error(code), { code });

  return {
    kind: 'firebase',

    // ───── 인증 ─────
    onAuth(cb) {
      cbs.add(cb);
      firstAuth.then(() => { if (cbs.has(cb) && !authBusy) cb(mapUser(auth.currentUser)); });
      return () => cbs.delete(cb);
    },
    async signInGoogle() {
      // v6.20.3: 토큰을 직접 받는 방식(iPhone 에서 빠름). SDK/설정이 없으면 null → 기존 Firebase 팝업. 첫 줄은 클릭과 같은 틱이어야 하므로 await 앞에서 호출한다
      const tp = googleAccessToken();
      if (tp) await A.signInWithCredential(auth, A.GoogleAuthProvider.credential(null, await tp));
      else await A.signInWithPopup(auth, new A.GoogleAuthProvider(), A.browserPopupRedirectResolver);
      // v6.18.1: 직전에 Facebook 로그인이 '같은 이메일의 다른 방식 계정' 때문에 막혔다면, Google 로그인 직후 그 Facebook 을 같은 계정에 연결한다(이메일이 같을 때만)
      const pc = pendingFb; pendingFb = null;
      if (pc && auth.currentUser && !auth.currentUser.isAnonymous && String(auth.currentUser.email || '').toLowerCase() === pc.email) { try { await A.linkWithCredential(auth.currentUser, pc.cred); } catch (e) { console.warn('[auth] fb link', e?.code || e); } }
      await syncSocial(auth.currentUser);
    },
    /** v6.18.0: Facebook 로그인(Firebase 콘솔에서 Facebook 제공업체 활성화 필요). 이메일이 없는 계정도 허용 — syncSocial 은 이메일이 없으면 건너뛴다 */
    async signInFacebook() {
      const p = new A.FacebookAuthProvider(); p.addScope('email');
      const tp = facebookAccessToken(); // v6.20.3: Facebook JS SDK 로 토큰을 직접 받는다(없으면 null → Firebase 팝업)
      try { if (tp) await A.signInWithCredential(auth, A.FacebookAuthProvider.credential(await tp)); else await A.signInWithPopup(auth, p, A.browserPopupRedirectResolver); } catch (e) {
        if (e?.code === 'auth/account-exists-with-different-credential') { const cred = A.FacebookAuthProvider.credentialFromError(e); const email = String(e?.customData?.email || '').toLowerCase(); pendingFb = cred && email ? { cred, email } : null; }
        throw e;
      }
      await syncSocial(auth.currentUser);
    },
    async signInGuest() { await A.signInAnonymously(auth); },

    // ───── v3.14.0: 전화 인증(현재 계정에 전화번호를 연결) ─────
    // 이미 다른 계정에 연결된 번호는 Firebase 가 auth/credential-already-in-use 로 거절한다 → 중복 계정 방지
    async phoneStart(phone, containerId) {
      if (!auth.currentUser) throw authError('auth/no-user');
      try {
        phoneVerifier ??= new A.RecaptchaVerifier(auth, containerId, { size: 'invisible' });
        phoneConf = await A.linkWithPhoneNumber(auth.currentUser, phone, phoneVerifier);
      } catch (e) { try { phoneVerifier?.clear(); } catch { /* 무시 */ } phoneVerifier = null; throw e; }
    },
    async phoneConfirm(code) {
      if (!phoneConf) throw authError('auth/no-pending');
      await phoneConf.confirm(code);
      phoneConf = null;
      await auth.currentUser.getIdToken(true); // 규칙이 auth.token.phone_number 를 보도록 토큰 갱신
      emitAuth();
      return auth.currentUser.phoneNumber || '';
    },
    async setPhoneVerified(uid) { await D.update(ref(`users/${uid}`), { pv: true }); },
    async signOut() { await A.signOut(auth); },

    // ───── 이메일 계정(회원가입/로그인) ─────
    // 계정은 Firebase Auth(이메일+비밀번호)에 저장되고, 아이디는 usernames/loginIds, 이메일·가입 정보는 accounts/{uid}(본인만 읽기)에 저장된다.
    // 가입 전 중복 확인/아이디 조회에는 읽기 권한이 필요하므로 임시 익명 세션을 만든다(인증 이벤트는 authBusy 동안 앱에 전달하지 않음).
    async checkIdAvailable(id) {
      return withBusy(async () => {
        const temp = await ensureSession();
        try { return !(await D.get(ref(`usernames/${id}`))).exists(); } finally { await releaseTemp(temp); }
      });
    },
    /** 이메일 사용 가능 여부(색인 emailIdx 기준). 색인 도입 전 가입자는 가입 시점의 'email-already-in-use' 오류가 마지막 방어선이다 */
    async checkEmailAvailable(email) {
      const h = await emailHash(email);
      return withBusy(async () => {
        const temp = await ensureSession();
        try { return !(await D.get(ref(`emailIdx/${h}`))).exists(); } finally { await releaseTemp(temp); }
      });
    },
    async signUpEmail({ id, email, password }) {
      const done = await withBusy(async () => {
        const temp = await ensureSession();
        if ((await D.get(ref(`usernames/${id}`))).exists()) { await releaseTemp(temp); throw authError('auth/id-taken'); }
        const user = auth.currentUser;
        if (!user.isAnonymous) throw authError('auth/invalid-session');
        const writeAccount = async (u) => D.update(root, {
          [`usernames/${id}`]: u.uid,
          [`loginIds/${id}`]: { u: u.uid, e: email },
          [`emailIdx/${await emailHash(email)}`]: u.uid,
          [`accounts/${u.uid}`]: { id, em: email, c: Date.now() },
        });
        let target = user;
        try { await A.linkWithCredential(user, A.EmailAuthProvider.credential(email, password)); } // 같은 uid 로 이메일 계정 승격
        catch (e) {
          if (e?.code !== 'auth/email-already-in-use') { await releaseTemp(temp); throw e; }
          // 이메일은 Firebase Auth 전체에서 유일해야 한다(게스트는 이메일이 없어 영향 없음). 이미 있는 계정이 '가입 도중 끊겨 DB 기록이 없는 고아 계정'이고
          // 방금 입력한 비밀번호와 일치하면(= 본인) 그 계정으로 가입을 마무리한다. 진짜 가입된 계정이거나 비밀번호가 다르면 기존대로 '이미 가입' 오류.
          try {
            const cred = await A.signInWithEmailAndPassword(auth, email, password);
            const hasRec = (await D.get(ref(`accounts/${cred.user.uid}`))).exists();
            if (hasRec) { try { await A.signOut(auth); } catch { /* 무시 */ } throw e; }
            target = cred.user;
          } catch (e2) { if (e2 === e) throw e; await releaseTemp(temp); throw e; }
        }
        try { await writeAccount(target); try { await A.sendEmailVerification(target); } catch (e3) { console.warn('[auth] verify mail', e3); } } // v6.12.0: 가입 직후 인증 메일(실패해도 가입은 유지, 나중에 다시 보내기 가능)
        catch (e) { // 경쟁으로 아이디를 뺏긴 경우 등: 방금 만든 계정을 되돌린다
          try { await A.deleteUser(target); } catch { /* 무시 */ }
          throw authError('auth/id-taken');
        }
        return true;
      });
      emitAuth();
      return done;
    },
    async resendVerification() { const u = auth.currentUser; if (!u || u.isAnonymous || !u.email) throw authError('auth/invalid-session'); await A.sendEmailVerification(u); return true; },
    async refreshVerified() { const u = auth.currentUser; if (!u) return false; await u.reload(); return auth.currentUser?.emailVerified === true; },
    /** idOrEmail: '@' 가 있으면 이메일, 없으면 아이디(→ 이메일 조회) */
    async signInWithId(idOrEmail, password) {
      const raw = String(idOrEmail).trim();
      await withBusy(async () => {
        let email = raw;
        const idKey = raw.toLowerCase();
        // v6.0.1: 이 기기에서 전에 성공한 아이디는 이메일을 기억해 두었다가 '임시 세션 → 아이디 조회 → 정리' 왕복(느린 모바일망에서 수 초)을 건너뛴다.
        //  비밀번호는 저장하지 않는다. 실패하면(이메일 변경/오타 등) 기존 방식으로 한 번 더 시도한다.
        const memo = () => { try { return JSON.parse(localStorage.getItem('ppippi.loginEmail') || '{}'); } catch { return {}; } };
        if (!raw.includes('@')) {
          const known = memo()[idKey];
          if (typeof known === 'string' && known.includes('@')) {
            try { await A.signInWithEmailAndPassword(auth, known, password); return; } catch (e) { if (!/invalid-credential|user-not-found|wrong-password|invalid-email/.test(String(e?.code || ''))) throw e; }
          }
          // 아이디 → 이메일 조회에는 읽기 권한이 필요해 임시 익명 세션을 쓴다. 조회가 끝나면 **로그인 전에** 먼저 정리한다.
          // (v3.8.0 수정) 예전에는 로그인 후에 deleteUser(익명) 를 호출했는데, Firebase SDK 의 deleteUser 는 대상이
          //  현재 사용자가 아니어도 auth.signOut() 을 수행해 방금 로그인한 계정까지 로그아웃되어 로그인 화면으로 튕겼다.
          const temp = await ensureSession();
          let s;
          try { s = await D.get(ref(`loginIds/${idKey}`)); } catch (e) { await releaseTemp(temp); throw e; }
          await releaseTemp(temp);
          if (!s.exists()) throw authError('auth/invalid-credential'); // 존재 여부를 구분해 알려주지 않는다(계정 열거 방지)
          email = s.val().e;
        }
        await A.signInWithEmailAndPassword(auth, email, password);
        if (!raw.includes('@')) { try { localStorage.setItem('ppippi.loginEmail', JSON.stringify({ ...memo(), [idKey]: email })); } catch { /* 저장 실패는 무시 */ } }
      });
      emitAuth();
    },
    async sendPasswordReset(idOrEmail) {
      const raw = String(idOrEmail).trim();
      let email = raw;
      if (!raw.includes('@')) {
        email = await withBusy(async () => {
          const temp = await ensureSession();
          try { const s = await D.get(ref(`loginIds/${raw.toLowerCase()}`)); return s.exists() ? s.val().e : null; } finally { await releaseTemp(temp); }
        });
      }
      if (!email) return { sent: true }; // 계정 존재 여부를 노출하지 않고 동일하게 응답
      try { await A.sendPasswordResetEmail(auth, email); } catch (e) { if (e.code !== 'auth/user-not-found') throw e; }
      return { sent: true };
    },
    /** v6.9.9: 비밀번호 변경 — 현재 비밀번호로 재인증한 뒤 새 비밀번호로 바꾼다(이메일 계정만) */
    async changePassword(current, next) {
      const u = auth.currentUser;
      if (!u || u.isAnonymous || !u.email) throw Object.assign(new Error('auth/no-password-account'), { code: 'auth/no-password-account' });
      await A.reauthenticateWithCredential(u, A.EmailAuthProvider.credential(u.email, current));
      await A.updatePassword(u, next);
    },
    async getAccount(uid) {
      const s = (await takePre('account', uid)) || await D.get(ref(`accounts/${uid}`));
      return s.exists() ? { id: s.val().id, email: s.val().em } : null;
    },

    // ───── 프로필 ─────
    async getMyProfile(uid) {
      const s = (await takePre('profile', uid)) || await D.get(ref(`users/${uid}`));
      return s.exists() ? s.val() : null;
    },
    // ───── v3.20.0 안전 알림 (alerts/{수신자}/{id}) ─────
    async alertSend(to, me, a) {
      const id = D.push(ref(`alerts/${to}`)).key;
      const rec = { from: me.uid, n: String(me.n || '').slice(0, 20), e: String(me.e || '').slice(0, 8), k: a.k, t: ts() };
      if (a.p) rec.p = String(a.p).slice(0, 40); if (a.at) rec.at = a.at; if (a.a != null) { rec.a = a.a; rec.o = a.o; }
      await D.set(ref(`alerts/${to}/${id}`), rec);
    },
    onAlerts(uid, cb) {
      return D.onValue(D.query(ref(`alerts/${uid}`), D.limitToLast(20)), (snap) => { const out = []; snap.forEach((c) => { const v = c.val(); if (v) out.push({ id: c.key, ...v, t: Number(v.t) || Date.now() }); }); cb(out.reverse()); });
    },
    // ───── v3.21.0 안부 확인 (checkins/{uid} = 마지막 안부 시각) ─────
    async checkinSet(uid) { await D.set(ref(`checkins/${uid}`), ts()); },
    // ───── v6.11.0 출석 체크인 (attend/{uid}/{YYYY-MM-DD} = 서버 시각, 한 번 쓰면 못 지움) ─────
    /** 출석한 날짜 키 배열. 읽기 실패(규칙 미배포 등)는 null — 빈 목록과 구분한다. */
    async attendLoad(uid) { try { const s = await D.get(ref(`attend/${uid}`)); return s.exists() ? Object.keys(s.val()) : []; } catch { return null; } },
    /** 관리자 조정값 {pa: 포인트 가감, lv: 최소 계급}. 없으면 {pa:0, lv:0}, 읽기 실패는 null */
    async attendAdjLoad(uid) { try { const s = await D.get(ref(`attendAdj/${uid}`)); const v = s.exists() ? s.val() : {}; return { pa: Number.isInteger(v?.pa) ? v.pa : 0, lv: Number.isInteger(v?.lv) ? v.lv : 0 }; } catch { return null; } },
    /** 'ok' | 'exists'(이미 출석) | 'fail' */
    async attendCheckIn(uid, key) {
      try { const cur = await D.get(ref(`attend/${uid}/${key}`)); if (cur.exists()) return 'exists'; } catch { /* 읽기 실패면 쓰기를 시도 */ }
      try { await D.set(ref(`attend/${uid}/${key}`), ts()); return 'ok'; } catch { return 'fail'; }
    },
    async checkinGet(uid) { try { const s = await D.get(ref(`checkins/${uid}`)); return s.exists() ? Number(s.val()) || 0 : 0; } catch { return 0; } },
    async alertClear(uid, id) { await D.remove(ref(`alerts/${uid}/${id}`)); },
    // ───── v3.19.0 동네 모임 (events/{id}, eventJoin/{id}/{uid}) ─────
    async eventCreate(ev) {
      // v6.0.2: 모임 대화방 생성이 규칙에서 거부돼도(배포된 규칙이 앱과 다를 때) 모임 자체는 만들어지게 한다. 대화방은 첫 승인 때 다시 시도한다.
      let gid = '';
      try { gid = await this.createGroup({ uid: ev.h, n: ev.hn, e: ev.he }, String(ev.t).slice(0, 20), []); } // 대화방 이름 규칙은 20자(모임 제목은 30자)
      catch (e) { console.warn('[event] 모임 대화방을 만들지 못했어요 — 모임만 먼저 만듭니다 · 거부된 경로:', e?.where || '?', e?.code || e?.message || e); }
      const id = D.push(ref('events')).key;
      const rec = { h: ev.h, hn: ev.hn, he: ev.he, t: ev.t, p: ev.p, at: ev.at, cap: ev.cap, g: ev.g, c: ts(), m: 0 };
      if (gid) rec.gid = gid;
      if (ev.d) rec.d = ev.d; if (ev.i) rec.i = ev.i; if (ev.pv) rec.pv = true;
      await D.set(ref(`events/${id}`), rec);
      return { id, noGroup: !gid };
    },
    _evRows(snaps) {
      const out = []; const seen = new Set();
      for (const sn of snaps) sn.forEach((c) => { if (seen.has(c.key)) return; seen.add(c.key); const v = c.val(); if (v && typeof v.t === 'string') out.push({ id: c.key, ...v, at: Number(v.at) || 0, m: Number(v.m) || 0, cap: Number(v.cap) || 2 }); });
      return out;
    },
    async eventsNearby(lat, lng, radiusM) {
      const { prefixes } = coverPrefixes(lat, lng, radiusM);
      const snaps = await Promise.all(prefixes.map((p) => D.get(D.query(ref('events'), D.orderByChild('g'), D.startAt(p), D.endAt(p + PREFIX_END), D.limitToFirst(30)))));
      return this._evRows(snaps);
    },
    async eventsMine(uid) { return this._evRows([await D.get(D.query(ref('events'), D.orderByChild('h'), D.equalTo(uid), D.limitToLast(10)))]); },
    async eventJoinGet(id, uid) { const s = await D.get(ref(`eventJoin/${id}/${uid}`)); return s.exists() ? { s: s.val().s } : null; },
    async eventJoinSet(id, uid, card) { await D.set(ref(`eventJoin/${id}/${uid}`), { n: String(card.n || '').slice(0, 20), e: String(card.e || '').slice(0, 8), s: 'req', t: ts() }); },
    async eventJoinDel(id, uid) { await D.remove(ref(`eventJoin/${id}/${uid}`)); },
    async eventJoinList(id) { const s = await D.get(ref(`eventJoin/${id}`)); const out = []; s.forEach((c) => { const v = c.val(); out.push({ uid: c.key, n: v.n, e: v.e, s: v.s, t: Number(v.t) || 0 }); }); return out.sort((a, b) => a.t - b.t); },
    /** 주최자: 승인(그룹 초대 + 인원 수 갱신) 또는 거절 */
    async eventDecide(ev, target, ok, me) {
      if (!ok) { await D.remove(ref(`eventJoin/${ev.id}/${target.uid}`)); return; }
      // v5.9: 정원은 화면에 있던 옛 인원 수(ev.m)가 아니라 실제 승인 목록으로 다시 센다 → 동시 승인·새로고침 전 화면에서도 정원 초과 방지, 어긋난 인원 수도 바로잡힘
      const all = await D.get(ref(`eventJoin/${ev.id}`)); let okN = 0; all.forEach((c) => { if (c.key !== target.uid && c.val()?.s === 'ok') okN += 1; });
      if (okN >= ev.cap - 1) { const e = new Error('EVENT_FULL'); e.code = 'EVENT_FULL'; throw e; }
      await D.set(ref(`events/${ev.id}/m`), okN); // 규칙: 이 값이 정원 미만일 때만 승인 기록(s='ok')을 쓸 수 있다
      await D.set(ref(`eventJoin/${ev.id}/${target.uid}/s`), 'ok');
      let gid = ev.gid;
      if (!gid) { // 만들 때 대화방이 안 만들어졌다면 지금 다시 시도
        try { gid = await this.createGroup(me, String(ev.t).slice(0, 20), []); await D.set(ref(`events/${ev.id}/gid`), gid); } catch (e) { gid = ''; console.warn('[event] 모임 대화방 생성 재시도 실패', e?.code || e?.message || e); }
      }
      if (gid) await this.inviteToGroup(me, gid, String(ev.t).slice(0, 20), [target.uid]);
      await D.set(ref(`events/${ev.id}/m`), okN + 1);
    },
    async eventCancel(id) { await D.remove(ref(`eventJoin/${id}`)).catch(() => {}); await D.remove(ref(`events/${id}`)); },
    // ───── v3.18.0 음성 통화 시그널링 (calls/{chatId}: 세션 + msg 목록, callInbox/{수신자}/{chatId}: 수신 알림) ─────
    async callRing(chatId, from, toUid) {
      await D.remove(ref(`calls/${chatId}`)).catch(() => {});
      await D.set(ref(`calls/${chatId}`), { a: from.uid, b: toUid, t: ts() });
      const r = ref(`callInbox/${toUid}/${chatId}`);
      await D.set(r, { from: from.uid, n: String(from.n || '').slice(0, 20), e: String(from.e || '').slice(0, 8), t: ts() });
      D.onDisconnect(r).remove().catch(() => {});
    },
    callSignal(chatId, uid) {
      const base = ref(`calls/${chatId}/msg`);
      return {
        send: (m) => D.push(base, { u: uid, k: m.k, d: m.d === undefined ? '' : JSON.stringify(m.d).slice(0, 7000), t: ts() }),
        subscribe: (cb) => D.onChildAdded(base, (snap) => {
          const v = snap.val(); if (!v || v.u === uid) return;
          let d; try { d = v.d ? JSON.parse(v.d) : undefined; } catch { return; }
          cb({ k: v.k, d });
        }),
      };
    },
    onCallInbox(uid, cb) {
      const q = ref(`callInbox/${uid}`);
      return D.onValue(q, (snap) => { const out = []; snap.forEach((c) => { const v = c.val(); if (v) out.push({ chatId: c.key, from: v.from, n: v.n, e: v.e, t: Number(v.t) || Date.now() }); }); cb(out); });
    },
    async callInboxClear(uid, chatId) { await D.remove(ref(`callInbox/${uid}/${chatId}`)); },
    /** 발신자가 통화 종료: 수신 알림·세션 기록 정리 */
    async callEnd(chatId, peerUid) { await Promise.all([D.remove(ref(`callInbox/${peerUid}/${chatId}`)).catch(() => {}), D.remove(ref(`calls/${chatId}`)).catch(() => {})]); },
    // ───── 운영자 표시용(권한 판정은 서버/규칙) ─────
    async isAdmin() { try { return (await A.getIdTokenResult(auth.currentUser)).claims.admin === true; } catch { return false; } },
    /** 운영 공지/점검/최소 버전(settings/public — 누구나 읽기, 쓰기는 서버만) */
    async getPublicSettings() { try { return (await D.get(ref('settings/public'))).val() || {}; } catch { return {}; } },
    // v5.0.0: 신고 검토·제재·사진 검수 쓰기는 서버(Cloud Functions adminApi)만 수행한다 — 관리자 센터(src/js/ui/admin)가 호출. 이 백엔드는 클레임 표시만 한다.
    /** 사진 아바타: photos/{uid} = {d: JPEG data URI, t}. 없으면 '' */
    async getPhoto(uid) {
      try { // v5.9: 사진 승인 게이트(settings/public/photoGate)가 켜져 있고 아직 승인 전이면 규칙이 거부한다 → 사진 없음으로 처리(이모지 아바타)
        const s = await D.get(ref(`photos/${uid}`));
        return s.exists() && typeof s.val().d === 'string' ? s.val().d : '';
      } catch (e) { if (e?.code === 'PERMISSION_DENIED' || /permission_denied/i.test(String(e?.message))) return ''; throw e; }
    },
    async saveProfile(uid, p, isNew, photo) {
      // 사진은 프로필(e 가 사진을 가리킴)보다 먼저 저장해, e 가 없는 사진을 가리키는 상태를 만들지 않는다
      if (typeof photo === 'string') { await D.set(ref(`photos/${uid}`), { d: photo, t: ts() }); D.set(ref(`photoQueue/${uid}`), { t: ts() }).catch(() => {}); } // 운영자 사진 검수 대기열
      else if (photo === null) await D.remove(ref(`photos/${uid}`));
      // l/s/sx 는 비우면 null → 필드 삭제 (update 의 null = 삭제)
      const data = { n: p.n, e: p.e, b: p.b, q: p.q || null, m: p.m || null, i: p.i, gd: p.gd || null, cc: p.cc || null, l: p.l || null, w: p.w || null, r: p.r || null, s: p.s || null, sx: p.s ? p.sx : null };
      if (isNew) { data.c = ts(); if (p.ag) { data.ag = p.ag; data.a18 = true; } if (p.u) data.u = p.u; } // 동의 시각·만 18세 확인·(이메일 가입) 아이디
      await D.update(ref(`users/${uid}`), data);
    },
    /** v6.19.0: 탈퇴 전 본인 확인 방식. anonymous(게스트: 불필요) | password | google | facebook | other */
    reauthKind() {
      const u = auth.currentUser; if (!u || u.isAnonymous) return 'anonymous';
      const ids = (u.providerData || []).map((x) => x.providerId);
      return ids.includes('password') ? 'password' : ids.includes('google.com') ? 'google' : ids.includes('facebook.com') ? 'facebook' : 'other';
    },
    /** 비밀번호 회원은 비밀번호로, Google/Facebook 회원은 팝업으로 다시 로그인해 '최근 로그인' 상태를 만든다. 잘못된 비밀번호는 auth/invalid-credential 등으로 던진다 */
    async reauthenticate(password = '') {
      const u = auth.currentUser; const kind = this.reauthKind();
      if (kind === 'anonymous') return;
      if (kind === 'password') await A.reauthenticateWithCredential(u, A.EmailAuthProvider.credential(u.email, password));
      else if (kind === 'google') await A.reauthenticateWithPopup(u, new A.GoogleAuthProvider(), A.browserPopupRedirectResolver);
      else if (kind === 'facebook') await A.reauthenticateWithPopup(u, new A.FacebookAuthProvider(), A.browserPopupRedirectResolver);
      else throw Object.assign(new Error('REAUTH_REQUIRED'), { code: 'auth/requires-recent-login' });
      reauthAt = Date.now();
    },
    async deleteMyData(uid, { friendUids = [], username = '' } = {}) {
      const u = auth.currentUser;
      // 최근 로그인 요구: 익명(게스트) 계정은 예외. 오래된 세션이면 데이터를 지우기 전에 중단한다(부분 삭제 방지). 방금 본인 확인(reauthenticate)을 했다면 통과.
      if (u && !u.isAnonymous && Date.now() - reauthAt > 4 * 60 * 1000 && Date.now() - Date.parse(u.metadata.lastSignInTime || 0) > 5 * 60 * 1000) throw new Error('REAUTH_REQUIRED');
      const del = { [`accounts/${uid}`]: null, [`socialAccounts/${uid}`]: null, [`userChats/${uid}`]: null, [`friendRequests/${uid}`]: null, [`users/${uid}`]: null, [`locations/${uid}`]: null, [`online/${uid}`]: null, [`ipLog/${uid}`]: null, [`photos/${uid}`]: null, [`waves/${uid}`]: null, [`blocks/${uid}`]: null, [`friends/${uid}`]: null, [`shareState/${uid}`]: null, [`shares/${uid}`]: null };
      for (const f of friendUids) { del[`friends/${f}/${uid}`] = null; del[`shares/${f}/${uid}`] = null; }
      if (username) { del[`usernames/${username}`] = null; del[`loginIds/${username}`] = null; }
      try { await D.update(root, del); } catch (e) {
        if (!/PERMISSION_DENIED/i.test(String(e?.code || e?.message))) throw e;
        // 일괄 삭제가 규칙에 막히면 경로별로 다시 시도해 '어느 경로가 거부됐는지' 알아낸다(허용된 경로는 지워진다 — 재시도해도 안전).
        const keys = Object.keys(del);
        const rs = await Promise.allSettled(keys.map((k) => D.set(ref(k), null)));
        const bad = keys.filter((_, i) => rs[i].status === 'rejected');
        if (bad.length) { console.warn('[delete] 규칙이 거부한 경로(DB 규칙 배포 확인):', bad.map((k) => k.replace(uid, '<uid>'))); throw e; }
      }
      await A.deleteUser(auth.currentUser); // 실패 시 예외 → 호출자는 '삭제 완료'를 표시하지 않는다
    },

    // ───── 위치(격자) ─────
    async publishLocation(uid, g, card) {
      const r = ref(`locations/${uid}`);
      await D.set(r, { g, t: ts(), n: card.n, e: card.e, b: card.b, i: card.i, ...(card.q ? { q: card.q } : {}), ...(card.m ? { m: card.m } : {}), ...(card.l ? { l: card.l } : {}), ...(card.w ? { w: card.w } : {}), ...(card.r ? { r: card.r } : {}), ...(card.cc ? { cc: card.cc } : {}), ...(card.gd ? { gd: card.gd } : {}), ...(card.s ? { s: card.s, sx: card.sx } : {}), ...(card.pv ? { pv: true } : {}) });
      await D.onDisconnect(r).remove(); // 연결이 끊기면 서버가 위치를 자동 삭제
    },
    /** 국가별 접속자 게시 — 위치(GPS)와 무관. 연결이 끊기면 서버가 자동 삭제한다 */
    /** FCM 웹 푸시 토큰 등록(PUSH.VAPID_KEY 가 있을 때만). 토큰은 pushTokens/{uid}/{해시} 에 저장. 실패해도 앱 동작에는 영향 없음 */
    async registerPush(uid) {
      if (!PUSH.VAPID_KEY || !('serviceWorker' in navigator)) return { ok: false, reason: 'not-configured' };
      try {
        const M = await import(`${SDK}firebase-messaging.js`);
        if (!(await M.isSupported())) return { ok: false, reason: 'unsupported' };
        const reg = await navigator.serviceWorker.getRegistration();
        const token = await M.getToken(M.getMessaging(app), { vapidKey: PUSH.VAPID_KEY, serviceWorkerRegistration: reg });
        if (!token) return { ok: false, reason: 'no-token' };
        const key = token.slice(-24).replace(/[^A-Za-z0-9_-]/g, '_');
        await D.set(ref(`pushTokens/${uid}/${key}`), { k: token, t: D.serverTimestamp() });
        return { ok: true };
      } catch (e) { return { ok: false, reason: String(e?.code || e) }; }
    },
    /** 마지막 접속 IP 의 국가·묶음 해시를 기록(관리자 전용 열람). 기기당 6시간에 한 번만, 실패해도 조용히 무시 */
    async reportNetwork(uid) {
      try {
        const cu = auth.currentUser; // 로그인 방식: 관리자 화면의 '정식/게스트' 분류에 쓴다(익명=게스트)
        const prov = !cu || cu.isAnonymous ? 'anonymous' : (cu.providerData || []).some((x) => x.providerId === 'google.com') ? 'google' : (cu.providerData || []).some((x) => x.providerId === 'password') ? 'password' : 'other';
        // 규칙이 아직 'p' 필드를 모르는 옛 버전이면 PERMISSION_DENIED → p 없이 한 번 더 기록한다(관리자 화면의 국가·IP 표시는 유지, 로그인 방식 분류만 빠짐)
        const put = async (rec) => { try { await D.set(ref(`ipLog/${uid}`), rec); } catch (e) { if (!/PERMISSION_DENIED/i.test(String(e?.code || e?.message)) || !('p' in rec)) throw e; const { p: _p, ...rest } = rec; await D.set(ref(`ipLog/${uid}`), rest); } };
        const last = load('netSent', null);
        const fresh = last && last.uid === uid && last.p === prov && Date.now() - (last.t || 0) < (last.fail ? 30 * 60 * 1000 : 6 * 3600 * 1000);
        if (fresh) return;
        const n = await fetchNet();
        if (!n) { // 조회 실패: 이 기기에서 성공 기록이 없으면 'ZZ' 진단 기록을 남겨 관리자가 '쓰기는 되지만 조회가 막힘'을 구분하게 한다
          console.warn('[ppippi] IP 국가 조회 실패(광고 차단기/네트워크/비공개 릴레이 확인)');
          if (!last || last.uid !== uid || last.fail) { await put({ h: await ipGroupHash(`unknown:${uid}`), cc: 'ZZ', t: ts(), p: prov }); save('netSent', { uid, p: prov, t: Date.now(), fail: true }); }
          return;
        }
        await put({ h: await ipGroupHash(n.ip), cc: n.cc, t: ts(), p: prov });
        save('netSent', { uid, p: prov, t: Date.now() });
      } catch (e) { console.warn('[ppippi] 접속 국가 기록 실패:', e?.code || e?.message || e); /* 규칙 미배포(PERMISSION_DENIED)·오프라인 등: 앱 동작에는 영향 없음 */ }
    },
    /** 내 위치 카드용 서버 데이터: 네이버 뉴스 캐시(newsCache/{cc}, Cloud Function 이 채움)와 관리자가 넣은 매매기준율(fxRef/{현지통화_내통화}). 없으면 null */
    async placeData(cc, pair) {
      const [n, f] = await Promise.all([/^[A-Z]{2}$/.test(cc || '') ? D.get(ref(`newsCache/${cc}`)).catch(() => null) : null, /^[A-Z]{3}_[A-Z]{3}$/.test(pair || '') ? D.get(ref(`fxRef/${pair}`)).catch(() => null) : null]);
      return { news: n?.val() || null, fx: f?.val() || null };
    },
    async publishOnline(uid, cc, card) {
      const r = ref(`online/${uid}`);
      await D.set(r, { cc, t: ts(), n: card.n, e: card.e, b: card.b, i: card.i, ...(card.q ? { q: card.q } : {}), ...(card.m ? { m: card.m } : {}), ...(card.gd ? { gd: card.gd } : {}), ...(card.l ? { l: card.l } : {}), ...(card.w ? { w: card.w } : {}), ...(card.r ? { r: card.r } : {}), ...(card.s ? { s: card.s, sx: card.sx } : {}), ...(card.pv ? { pv: true } : {}) });
      await D.onDisconnect(r).remove();
    },
    /** v6.3.0: 내 접속/위치 노드를 지켜본다. 연결이 끊겼다 붙을 때 '예전 연결'의 onDisconnect 가 새 연결 뒤에 실행돼 내 노드가 지워지는 경우가 있어, 사라지면 cb(false) 로 알려 즉시 다시 게시하게 한다. 반환: 해제 함수 */
    watchSelf(uid, cb) {
      const offs = ['online', 'locations'].map((k) => D.onValue(ref(`${k}/${uid}`), (snap) => { try { cb(k, snap.exists()); } catch (e) { console.warn('[presence] watchSelf', e); } }, () => {}));
      return () => offs.forEach((f) => { try { f(); } catch { /* 이미 해제 */ } });
    },
    /** 소켓이 끊겼다가 다시 붙을 때마다 cb() — 끊기는 순간 서버가 onDisconnect 로 내 위치·접속 노드를 지우므로, 다시 붙으면 곧바로 다시 게시해야 한다. 처음 연결은 제외. 반환: 해제 함수 */
    onReconnect(cb) {
      let was = null;
      return D.onValue(D.ref(db, '.info/connected'), (snap) => { const on = snap.val() === true; if (on && was === false) { try { cb(); } catch (e) { console.warn('[presence] reconnect handler', e); } } was = on; });
    },
    async removeOnline(uid) {
      const r = ref(`online/${uid}`);
      await D.onDisconnect(r).cancel();
      await D.remove(r);
    },
    /** cc='ALL' → 최근 접속순 상위 limit, 그 외 → 해당 국가(.indexOn cc) */
    async queryCountry(cc, limit = 100) {
      const q = cc === 'ALL'
        ? D.query(ref('online'), D.orderByChild('t'), D.limitToLast(limit))
        : D.query(ref('online'), D.orderByChild('cc'), D.equalTo(cc), D.limitToFirst(limit));
      const snap = await D.get(q);
      const out = [];
      snap.forEach((c) => {
        const v = c.val();
        if (v && typeof v.cc === 'string' && /^[A-Z]{2}$/.test(v.cc)) {
          const card = { uid: c.key, cc: v.cc, t: Number(v.t) || 0, n: v.n, e: v.e, b: v.b || '', i: v.i || '' };
          if (typeof v.q === 'string') card.q = v.q.slice(0, 60);
          if (typeof v.m === 'string') card.m = v.m.slice(0, 40);
          if (typeof v.l === 'string') card.l = v.l.slice(0, 20);
          if (typeof v.w === 'string') card.w = v.w.slice(0, 20);
          if (typeof v.r === 'string') card.r = v.r.slice(0, 40);
            if (v.gd === 'm' || v.gd === 'f') card.gd = v.gd;
          if (v.pv === true) card.pv = true;
          if (typeof v.s === 'string' && Number(v.sx) > Date.now()) { card.s = v.s; card.sx = Number(v.sx); }
          out.push(card);
        }
      });
      return out;
    },
    async removeLocation(uid) {
      const r = ref(`locations/${uid}`);
      await D.onDisconnect(r).cancel();
      await D.remove(r);
    },
    /** geohash prefix 범위 쿼리 최대 9개를 병렬 get. 서버는 거리 계산을 하지 않는다(= 거리 오라클 없음). */
    async queryNearby(lat, lng, radiusM) {
      const { prefixes } = coverPrefixes(lat, lng, radiusM);
      // 칸마다 limitToFirst(60) 은 키(=geohash) 순서라, 밀집 지역에서 상한에 걸리면 먼 쪽이 잘린다 → 걸린 칸만 한 단계 더 잘게 조회
      const { rows: snaps, saturated } = await queryWithSplit(async (p) => {
        const s = await D.get(D.query(ref('locations'), D.orderByChild('g'), D.startAt(p), D.endAt(p + PREFIX_END), D.limitToFirst(GEO.PER_CELL_LIMIT)));
        const arr = []; s.forEach((c) => { arr.push(c); }); return arr;
      }, prefixes, GEO.PER_CELL_LIMIT, GEO.STORE_PRECISION);
      if (saturated) console.warn('[nearby] 격자 상한(60)에 걸린 칸:', saturated);
      const out = [];
      const seen = new Set();
      {
        snaps.forEach((c) => {
          if (seen.has(c.key)) return;
          seen.add(c.key);
          const v = c.val();
          if (v && typeof v.g === 'string') {
            const card = { uid: c.key, g: v.g, t: Number(v.t) || 0, n: v.n, e: v.e, b: v.b, i: v.i };
            if (typeof v.q === 'string') card.q = v.q.slice(0, 60);
          if (typeof v.m === 'string') card.m = v.m.slice(0, 40);
            if (typeof v.cc === 'string' && /^[A-Z]{2}$/.test(v.cc)) card.cc = v.cc;
            if (typeof v.l === 'string') card.l = v.l.slice(0, 20);
          if (typeof v.w === 'string') card.w = v.w.slice(0, 20);
          if (typeof v.r === 'string') card.r = v.r.slice(0, 40);
            if (v.gd === 'm' || v.gd === 'f') card.gd = v.gd;
            if (v.pv === true) card.pv = true;
            if (typeof v.s === 'string' && Number(v.sx) > Date.now()) { card.s = v.s; card.sx = Number(v.sx); } // 만료된 활동 상태는 버림
            out.push(card);
          }
        });
      }
      return out;
    },

    // ───── 인사(wave) ─────
    async sendWave(toUid, fromUid, card) {
      await D.set(ref(`waves/${toUid}/${fromUid}`), { n: card.n, e: card.e, t: ts() });
    },
    onWaves(uid, cb) {
      const q = D.query(ref(`waves/${uid}`), D.limitToLast(50));
      return D.onValue(q, (snap) => {
        const arr = [];
        snap.forEach((c) => { const v = c.val(); arr.push({ from: c.key, n: v.n, e: v.e, t: Number(v.t) || Date.now() }); });
        cb(arr.reverse());
      });
    },
    async declineWave(meUid, fromUid) {
      await D.remove(ref(`waves/${meUid}/${fromUid}`));
    },
    /** 수락: ①채팅방 생성 + 내 목록 + 인사 삭제 (원자적) → ②상대 목록 기록 */
    async acceptWave(me, from) {
      const chatId = pairId(me.uid, from.uid);
      const now = ts();
      await D.update(root, {
        [`chats/${chatId}`]: { a: me.uid, f: from.uid, members: { [me.uid]: true, [from.uid]: true }, t: now },
        [`userChats/${me.uid}/${chatId}`]: { w: from.uid, n: from.n, e: from.e, t: now, l: '' },
        [`waves/${me.uid}/${from.uid}`]: null,
      });
      await D.update(root, { [`userChats/${from.uid}/${chatId}`]: { w: me.uid, n: me.n, e: me.e, t: now, l: '' } });
      return chatId;
    },

    // ───── 채팅 ─────
    onChats(uid, cb) {
      const q = D.query(ref(`userChats/${uid}`), D.orderByChild('t'), D.limitToLast(50));
      return D.onValue(q, (snap) => {
        const arr = [];
        snap.forEach((c) => { const v = c.val(); arr.push({ id: c.key, w: v.w, n: v.n, e: v.e, l: v.l || '', t: Number(v.t) || 0, h: Number(v.h) || 0, g: v.g === true, lu: typeof v.lu === 'string' ? v.lu : '', r: Number(v.r) || 0, pn: typeof v.pn === 'string' ? v.pn.slice(0, 20) : '', pin: Number(v.pin) || 0, u: Math.max(0, Number(v.u) || 0) }); });
        arr.sort((x, y) => y.t - x.t);
        cb(arr);
      });
    },
    onMessages(chatId, cb, onError) {
      const q = D.query(ref(`messages/${chatId}`), D.limitToLast(LIMITS.CHAT_HISTORY));
      const parse = (s) => {
        const v = s.val(); const m = { id: s.key, u: v.u, x: v.x, t: Number(v.t) || Date.now() };
        if (typeof v.un === 'string') m.un = v.un.slice(0, 20);
        if (v.d === true) { m.d = true; return m; } // v6.13.0: 삭제된 메시지는 내용을 싣지 않는다
        if (typeof v.rp === 'string' && typeof v.rq === 'string') { m.rp = v.rp.slice(0, 30); m.rq = v.rq.slice(0, 60); }
        if (v.k === 'img' && isChatImgUri(v.im)) { m.k = 'img'; m.im = v.im; }
        if (v.k === 'meet') { m.k = 'meet'; m.mt = Number(v.mt) || 0; m.mp = String(v.mp || '').slice(0, 40); m.mn = String(v.mn || '').slice(0, 80); if (Number.isFinite(v.mla) && Number.isFinite(v.mlo)) { m.mla = v.mla; m.mlo = v.mlo; } }
        return m;
      };
      const u1 = D.onChildAdded(q, (s) => cb(parse(s)), (err) => onError?.(err));
      const u2 = D.onChildChanged(q, (s) => { const m = parse(s); if (m.d) cb({ ...m, upd: true }); }, () => {}); // 삭제 표시만 반영
      return () => { u1(); u2(); };
    },
    /** v6.13.0: 읽음 표시 — 내 목록의 안 읽음 계산용(userChats/r)과 상대에게 보이는 읽음 시각(reads). quiet=true 면 reads 는 쓰지 않는다(읽음 표시 끄기) */
    async markRead(chatId, uid, { quiet = false } = {}) {
      const now = ts(); const up = { [`userChats/${uid}/${chatId}/r`]: now, [`userChats/${uid}/${chatId}/u`]: 0 }; // v6.13.4: 안 읽은 개수 0 으로
      if (!quiet) up[`reads/${chatId}/${uid}`] = now;
      await D.update(root, up);
    },
    onReads(chatId, cb) {
      return D.onValue(ref(`reads/${chatId}`), (snap) => { const o = {}; snap.forEach((c) => { const n = Number(c.val()); if (n) o[c.key] = n; }); cb(o); }, () => cb({}));
    },
    /** v6.13.0: 내가 보낸 메시지 삭제(표시만 — 원문은 신고 검토용으로 남고 화면에서만 가려진다. 사진은 용량 절약을 위해 지운다) */
    async deleteMessage(chatId, uid, mid, { img = false, last = false, peerUid, group = false } = {}) {
      const up = { [`messages/${chatId}/${mid}/d`]: true };
      if (img) up[`messages/${chatId}/${mid}/im`] = null;
      if (last) for (const m of await recipients(chatId, uid, peerUid, group)) up[`userChats/${m}/${chatId}/l`] = '🗑';
      await D.update(root, up);
    },
    /** opts.group=true 면 현재 멤버 전원의 채팅 목록(미리보기/시각/마지막 발신자)을 갱신한다 */
    async sendMessage(chatId, uid, text, peerUid, opts = {}) {
      const key = D.push(ref(`messages/${chatId}`)).key;
      const now = ts();
      const preview = (opts.group && opts.name ? `${opts.name}: ${text}` : text).slice(0, 40);
      const msg = { u: uid, x: text, t: now };
      if (opts.group && opts.name) msg.un = String(opts.name).slice(0, 20);
      if (opts.reply?.id && opts.reply?.q) { msg.rp = String(opts.reply.id).slice(0, 30); msg.rq = String(opts.reply.q).slice(0, 60); }
      const up = { [`messages/${chatId}/${key}`]: msg };
      for (const m of await recipients(chatId, uid, peerUid, opts.group)) {
        up[`userChats/${m}/${chatId}/l`] = preview; up[`userChats/${m}/${chatId}/t`] = now; up[`userChats/${m}/${chatId}/lu`] = uid; if (m !== uid) up[`userChats/${m}/${chatId}/u`] = D.increment(1);
      }
      await D.update(root, up);
    },

    // ───── v2: 사용자명 / 친구 ─────
    async claimUsername(uid, name, prev) {
      const up = { [`usernames/${name}`]: uid, [`users/${uid}/u`]: name };
      if (prev && prev !== name) up[`usernames/${prev}`] = null;
      await D.update(root, up); // 이미 사용 중이면 규칙이 거부 → 전체 실패(원자적)
    },
    async findByUsername(name) {
      const s = await D.get(ref(`usernames/${name}`));
      if (!s.exists()) return null;
      const uid = s.val();
      const u = await D.get(ref(`users/${uid}`));
      return u.exists() ? { uid, n: u.val().n, e: u.val().e, u: name } : null;
    },
    onFriendRequests(uid, cb) {
      const q = D.query(ref(`friendRequests/${uid}`), D.limitToLast(50));
      return D.onValue(q, (snap) => {
        const out = [];
        snap.forEach((c) => { out.push({ from: c.key, ...c.val() }); });
        cb(out.sort((a, b) => b.t - a.t));
      });
    },
    // ───── v5.6.0 신뢰·평판 (전부 읽기 전용. 점수·경고·제한은 서버/관리자만 쓸 수 있다 — firebase/database.rules.json) ─────
    onTrust(uid, cb) { return D.onValue(ref(`trust/${uid}`), (snap) => cb(snap.val()), () => cb(null)); },
    onTrustTx(uid, cb) {
      return D.onValue(D.query(ref(`trustTx/${uid}`), D.orderByChild('t'), D.limitToLast(50)), (snap) => {
        const out = []; snap.forEach((c) => { const v = c.val(); if (v && !v.pend) out.push({ id: c.key, ...v }); }); cb(out.reverse());
      }, () => cb([]));
    },
    onTrustWarns(uid, cb) { return D.onValue(ref(`trustWarn/${uid}`), (snap) => { const out = []; snap.forEach((c) => { out.push({ id: c.key, ...c.val() }); }); cb(out.sort((a, b) => b.t - a.t)); }, () => cb([])); },
    onTrustNotes(uid, cb) { return D.onValue(D.query(ref(`trustNote/${uid}`), D.orderByChild('t'), D.limitToLast(30)), (snap) => { const out = []; snap.forEach((c) => { out.push({ id: c.key, ...c.val() }); }); cb(out.reverse()); }, () => cb([])); },
    onAppeals(uid, cb) { return D.onValue(ref(`trustAppeal/${uid}`), (snap) => cb(snap.val() || {}), () => cb({})); },
    async getTrustPolicy() { try { return (await D.get(ref('trustPolicy'))).val(); } catch { return null; } },
    async getTrustPub(uids) {
      const out = {}; await Promise.all([...new Set(uids)].slice(0, 60).map(async (u) => { try { const v = (await D.get(ref(`trustPub/${u}`))).val(); if (v) out[u] = v; } catch { /* 규칙 미배포 등: 배지 없음 */ } })); return out;
    },
    /** 이의제기: 본인 경고에 대해 1회, pending 상태로만 생성(규칙). 심사 결과는 관리자만 쓴다. */
    async submitAppeal(uid, wid, { why, ev }) { await D.set(ref(`trustAppeal/${uid}/${wid}`), { why: String(why).slice(0, 500), ev: String(ev || '').slice(0, 500), t: Date.now(), s: 'pending' }); },
    /** 긍정 피드백: 대화당 1회(경로가 chatId/내uid), 1:1 대화 상대(친구)에게만(규칙) */
    async submitFeedback(chatId, uid, to, cats) { await D.set(ref(`trustFb/${chatId}/${uid}`), { to, c: cats.join(','), t: Date.now() }); },
    async getFeedback(chatId, uid) { try { return (await D.get(ref(`trustFb/${chatId}/${uid}`))).val(); } catch { return null; } },
    onFriends(uid, cb) {
      return D.onValue(ref(`friends/${uid}`), (snap) => {
        const out = [];
        snap.forEach((c) => { out.push({ uid: c.key, ...c.val() }); });
        cb(out);
      });
    },
    async sendFriendRequest(toUid, fromUid, card) {
      await D.set(ref(`friendRequests/${toUid}/${fromUid}`), { n: card.n, e: card.e, t: ts() });
    },
    async cancelFriendRequest(toUid, fromUid) { await D.remove(ref(`friendRequests/${toUid}/${fromUid}`)); },
    async declineFriendRequest(meUid, fromUid) { await D.remove(ref(`friendRequests/${meUid}/${fromUid}`)); },
    async acceptFriendRequest(me, from) {
      const t = ts();
      await D.update(root, { // 한 번의 원자적 쓰기: 양쪽 친구 목록 생성 + 요청 삭제
        [`friends/${me.uid}/${from.uid}`]: { n: from.n, e: from.e, t },
        [`friends/${from.uid}/${me.uid}`]: { n: me.n, e: me.e, t },
        [`friendRequests/${me.uid}/${from.uid}`]: null,
      });
    },
    /** 친구 해제: 양쪽 친구 목록 + 양방향 위치 공유 + 남아있는 친구요청을 한 번에 정리 */
    async removeFriend(meUid, friendUid) {
      await D.update(root, {
        [`friends/${meUid}/${friendUid}`]: null, [`friends/${friendUid}/${meUid}`]: null,
        [`shares/${meUid}/${friendUid}`]: null, [`shares/${friendUid}/${meUid}`]: null,
        [`friendRequests/${meUid}/${friendUid}`]: null, [`friendRequests/${friendUid}/${meUid}`]: null,
      });
    },
    async setFavorite(meUid, friendUid, fav) { await D.update(ref(`friends/${meUid}/${friendUid}`), { f: Boolean(fav) }); },

    // ───── v2: 위치 공유 (수신자별 노드, 규칙이 수신자 본인만 읽게 강제) ─────
    async publishShares(ownerUid, viewerUids, pos, x) {
      const t = ts();
      const up = {};
      for (const v of viewerUids) up[`shares/${v}/${ownerUid}`] = { la: pos.lat, lo: pos.lng, t, x, ...(pos.acc ? { a: Math.round(pos.acc) } : {}) };
      if (Object.keys(up).length) await D.update(root, up);
    },
    async clearShares(ownerUid, viewerUids) {
      const up = {};
      for (const v of viewerUids) up[`shares/${v}/${ownerUid}`] = null;
      if (Object.keys(up).length) await D.update(root, up);
    },
    onShare(viewerUid, ownerUid, cb) {
      // 목록 전체가 아니라 친구별로 구독해야 노드 단위 읽기 규칙(만료/친구/차단)이 적용된다
      return D.onValue(ref(`shares/${viewerUid}/${ownerUid}`), (snap) => cb(snap.exists() ? snap.val() : null), () => cb(null));
    },
    async saveShareState(uid, st) { await D.set(ref(`shareState/${uid}`), { m: st.m, x: st.x ?? 0, t: ts() }); },
    async getShareState(uid) { const s = await D.get(ref(`shareState/${uid}`)); return s.exists() ? s.val() : null; },

    // ───── 안전 ─────
    onBlocks(uid, cb) {
      return D.onValue(ref(`blocks/${uid}`), (snap) => cb(snap.exists() ? Object.keys(snap.val()) : []));
    },
    /** 차단 = 원자적 연쇄 정리(친구·위치 공유·친구요청·인사·채팅방 숨김). 채팅 노드가 없으면 숨김 경로는 제외 */
    async block(uid, targetUid, { chatId } = {}) {
      const up = {
        [`blocks/${uid}/${targetUid}`]: true,
        [`waves/${uid}/${targetUid}`]: null, [`waves/${targetUid}/${uid}`]: null,
        [`friendRequests/${uid}/${targetUid}`]: null, [`friendRequests/${targetUid}/${uid}`]: null,
        [`friends/${uid}/${targetUid}`]: null, [`friends/${targetUid}/${uid}`]: null,
        [`shares/${uid}/${targetUid}`]: null, [`shares/${targetUid}/${uid}`]: null,
      };
      if (chatId) up[`userChats/${uid}/${chatId}/h`] = ts();
      await D.update(root, up);
    },
    /** 신고 + 검토 컨텍스트. reportIdx 는 (신고자, 대상) 쌍당 24시간 1회 제한과 '서로 다른 신고자 수' 집계용 */
    async report({ by, target, why, ctx, msgs, d }) {
      const key = D.push(ref('reports')).key;
      const t = ts();
      const rec = { by, target, why: String(why).slice(0, 200), t, c: ctx || {} };
      if (msgs?.length) rec.m = msgs.slice(0, 5);
      if (d) rec.d = String(d).slice(0, 300);
      await D.update(root, { [`reports/${key}`]: rec, [`reportIdx/${target}/${by}`]: t });
    },
    async getRecentMessages(chatId, peerUid, n = 5) {
      const snap = await D.get(D.query(ref(`messages/${chatId}`), D.limitToLast(30)));
      const out = [];
      snap.forEach((c) => { const v = c.val(); if (v && v.u === peerUid) out.push({ x: String(v.x || ''), t: Number(v.t) || 0 }); });
      return out.slice(-n);
    },
    /** v6.13.4: 내 목록에서만 쓰는 대화방 이름(pn, 빈 값이면 원래 이름)과 상단 고정(pin = 고정한 시각, 0 이면 해제) */
    async setChatMeta(uid, chatId, meta) {
      const up = {};
      if ('pn' in meta) up[`userChats/${uid}/${chatId}/pn`] = meta.pn ? String(meta.pn).slice(0, 20) : null;
      if ('pin' in meta) up[`userChats/${uid}/${chatId}/pin`] = meta.pin ? Date.now() : null;
      await D.update(root, up);
    },
    async leaveChat(uid, chatId) { await D.update(ref(`userChats/${uid}/${chatId}`), { h: ts() }); },
    /** v6.12.8: 채팅 이미지(JPEG data URI, 6만 자 이하). 본문 x 는 자리표시 문구, 실제 그림은 im */
    async sendImage(chatId, uid, uri, peerUid, opts = {}) {
      if (!isChatImgUri(uri)) throw new Error('bad image');
      const key = D.push(ref(`messages/${chatId}`)).key; const now = ts();
      const text = '📷'; const preview = (opts.group && opts.name ? `${opts.name}: ${text}` : text).slice(0, 40);
      const m = { u: uid, x: text, t: now, k: 'img', im: uri };
      if (opts.group && opts.name) m.un = String(opts.name).slice(0, 20);
      const up = { [`messages/${chatId}/${key}`]: m };
      for (const r of await recipients(chatId, uid, peerUid, opts.group)) { up[`userChats/${r}/${chatId}/l`] = preview; up[`userChats/${r}/${chatId}/t`] = now; up[`userChats/${r}/${chatId}/lu`] = uid; if (r !== uid) up[`userChats/${r}/${chatId}/u`] = D.increment(1); }
      await D.update(root, up);
    },
    async sendMeetup(chatId, uid, card, peerUid, opts = {}) {
      const key = D.push(ref(`messages/${chatId}`)).key;
      const now = ts();
      // v6.12.7: 본문(x)에 '2026-12-16 16:00' 처럼 숫자가 이어지면 가입 24시간 이내 계정은 규칙의 연락처 차단에 걸려 전송이 거부됐다(전화번호 패턴으로 오인). 날짜는 '/' 로 끊고 장소는 카드 필드(mp)에만 둔다.
      const dt = new Date(card.at); const p2 = (n) => String(n).padStart(2, '0');
      const text = `📅 ${p2(dt.getMonth() + 1)}/${p2(dt.getDate())} ${p2(dt.getHours())}:${p2(dt.getMinutes())}`;
      const preview = (opts.group && opts.name ? `${opts.name}: ${text}` : text).slice(0, 40);
      const m = { u: uid, x: text, t: now, k: 'meet', mt: card.at, mp: card.place };
      if (opts.group && opts.name) m.un = String(opts.name).slice(0, 20);
      if (card.note) m.mn = card.note;
      if (card.la != null) { m.mla = card.la; m.mlo = card.lo; }
      const up = { [`messages/${chatId}/${key}`]: m };
      for (const r of await recipients(chatId, uid, peerUid, opts.group)) {
        up[`userChats/${r}/${chatId}/l`] = preview; up[`userChats/${r}/${chatId}/t`] = now; up[`userChats/${r}/${chatId}/lu`] = uid; if (r !== uid) up[`userChats/${r}/${chatId}/u`] = D.increment(1);
      }
      await D.update(root, up);
    },

    // ───── v3.5.0: 그룹 대화(2인 이상) ─────
    /** 방 만들기 → (멤버가 된 뒤) 초대장 발송. 규칙상 방이 먼저 존재해야 초대를 쓸 수 있어 두 번에 나눠 쓴다 */
    async createGroup(me, title, inviteeUids) {
      const gid = D.push(ref('chats')).key;
      const now = ts();
      // v6.0.3: 두 단계로 나눠 쓴다 — 어느 경로가 거부됐는지 오류에 남긴다(규칙은 chats가 먼저 있어야 userChats 쓰기를 허용하는 경로도 있음)
      try { await D.set(ref(`chats/${gid}`), { a: me.uid, g: true, n: title, members: { [me.uid]: true }, t: now }); }
      catch (e) { e.where = `chats/${gid}`; throw e; }
      try { await D.set(ref(`userChats/${me.uid}/${gid}`), { w: gid, n: title, e: '👥', t: now, l: '', g: true }); }
      catch (e) { e.where = `userChats/${me.uid}/${gid}`; await D.remove(ref(`chats/${gid}`)).catch(() => {}); throw e; }
      await this.inviteToGroup(me, gid, title, inviteeUids);
      return gid;
    },
    async inviteToGroup(me, gid, title, inviteeUids) {
      const t = ts();
      const up = {};
      for (const u of inviteeUids) up[`invites/${u}/${gid}`] = { by: me.uid, bn: me.n, be: me.e, n: title, t };
      if (Object.keys(up).length) await D.update(root, up);
    },
    onInvites(uid, cb) {
      const q = D.query(ref(`invites/${uid}`), D.limitToLast(20));
      return D.onValue(q, (snap) => {
        const arr = [];
        snap.forEach((c) => { const v = c.val(); arr.push({ gid: c.key, by: v.by, bn: v.bn, be: v.be, n: v.n || '', t: Number(v.t) || 0 }); });
        cb(arr.reverse());
      });
    },
    async acceptInvite(me, inv) {
      const now = ts();
      await D.update(root, {
        [`chats/${inv.gid}/members/${me.uid}`]: true,
        [`userChats/${me.uid}/${inv.gid}`]: { w: inv.gid, n: (inv.n || '👥').slice(0, 20), e: '👥', t: now, l: '', g: true },
        [`invites/${me.uid}/${inv.gid}`]: null,
      });
      return inv.gid;
    },
    async declineInvite(uid, gid) { await D.remove(ref(`invites/${uid}/${gid}`)); },
    async getMembers(chatId) {
      const snap = await D.get(ref(`chats/${chatId}/members`));
      return snap.exists() ? Object.keys(snap.val()) : [];
    },
    /** v6.12.7: 대화방 참여자의 표시용 카드(이름·아바타 코드)만 읽는다. 최대 20명. 실패한 사람은 건너뛴다 */
    async getCards(uids) {
      const out = {};
      await Promise.all([...new Set(uids)].slice(0, 20).map(async (u) => {
        if (!/^[A-Za-z0-9_-]{6,40}$/.test(String(u))) return;
        try { const [n, e] = await Promise.all([D.get(ref(`users/${u}/n`)), D.get(ref(`users/${u}/e`))]); out[u] = { n: String(n.val() || '').slice(0, 20), e: String(e.val() || '').slice(0, 40) }; } catch { /* 권한·네트워크 — 건너뜀 */ }
      }));
      return out;
    },
    /** v6.13.2: 상대 프로필 팝업용 — users/{uid} 중 앱 안에서 이미 공개되는 항목만 추려서 반환 */
    async getProfile(uid) {
      if (!/^[A-Za-z0-9_-]{6,40}$/.test(String(uid))) return null;
      const snap = await D.get(ref(`users/${uid}`)); if (!snap.exists()) return null;
      const v = snap.val(); const str = (x, n) => (typeof x === 'string' ? x.slice(0, n) : '');
      return { uid, n: str(v.n, 20), e: str(v.e, 40), b: str(v.b, 80), i: str(v.i, 80), l: str(v.l, 20), w: str(v.w, 20), q: str(v.q, 60), m: str(v.m, 40), r: str(v.r, 40), s: str(v.s, 12), sx: Number(v.sx) || 0, cc: /^[A-Z]{2}$/.test(v.cc) ? v.cc : '', gd: v.gd === 'm' || v.gd === 'f' ? v.gd : '', pv: v.pv === true, c: Number(v.c) || 0 };
    },
    /** v6.13.2: 메시지 공감. 규칙에 개수 세기가 없어 칸(0·1·2)으로 최대 3개를 강제한다: reacts/{chatId}/{mid}/{uid}/{칸}=이모지 */
    async setReaction(chatId, uid, mid, emoji, on) {
      const base = `reacts/${chatId}/${mid}/${uid}`;
      const cur = (await D.get(ref(base))).val() || {};
      const slot = Object.keys(cur).find((k) => cur[k] === emoji);
      if (on) { if (slot !== undefined) return; const free = ['0', '1', '2'].find((k) => cur[k] === undefined); if (free === undefined) throw Object.assign(new Error('MAX_REACTIONS'), { code: 'MAX_REACTIONS' }); await D.set(ref(`${base}/${free}`), emoji); }
      else if (slot !== undefined) await D.remove(ref(`${base}/${slot}`));
    },
    onReactions(chatId, cb) {
      return D.onValue(ref(`reacts/${chatId}`), (snap) => {
        const out = {};
        snap.forEach((m) => { const byE = {}; m.forEach((u) => { u.forEach((sl) => { const e = sl.val(); if (typeof e === 'string' && e.length <= 12) { const arr = (byE[e] ??= []); if (!arr.includes(u.key)) arr.push(u.key); } }); }); if (Object.keys(byE).length) out[m.key] = byE; });
        cb(out);
      }, () => cb({}));
    },
    async leaveGroup(uid, chatId) {
      await D.update(root, { [`chats/${chatId}/members/${uid}`]: null, [`userChats/${uid}/${chatId}`]: null });
    },
  };
}
