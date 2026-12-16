// 관리자 전용 백엔드 클라이언트. 일반 회원 앱과 별개의 Firebase 앱 인스턴스('ppippi-admin', 세션 저장소)를 쓴다.
// 비밀번호 확인·권한 판정·모든 쓰기는 서버(Cloud Functions)가 한다. 이 파일에는 어떤 비밀값도 없다.
import { firebaseConfig, isFirebaseConfigured, adminApiBase, adminMode, appCheckSiteKey } from '../../config/firebase-config.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.14.1/';
const REGION = 'asia-southeast1';

export async function createApi() {
  const params = new URLSearchParams(location.search);
  const localHost = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) || /\.localhost$/.test(location.hostname);
  if (!localHost) params.delete('demo'); // 운영 주소의 ?demo 는 무시(가짜 관리자 화면과 혼동 방지)
  if (params.has('demo') || !isFirebaseConfigured()) { const { createDemoApi } = await import('./demo-api.js'); return createDemoApi(); }
  if (adminMode === 'browser') { const { createBrowserApi } = await import('./browser-api.js'); return createBrowserApi({ firebaseConfig }); } // 서버 없이 로그인만으로
  const [appMod, A, F] = await Promise.all([import(`${SDK}firebase-app.js`), import(`${SDK}firebase-auth.js`), adminApiBase ? null : import(`${SDK}firebase-functions.js`)]);
  const app = appMod.initializeApp(firebaseConfig, 'ppippi-admin');
  if (appCheckSiteKey) { // v6.12.3: 일반 앱과 같은 App Check. 실패해도 계속 진행
    try {
      if (['localhost', '127.0.0.1'].includes(location.hostname)) self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
      const AC = await import(`${SDK}firebase-app-check.js`);
      AC.initializeAppCheck(app, { provider: new AC.ReCaptchaEnterpriseProvider(appCheckSiteKey), isTokenAutoRefreshEnabled: true });
    } catch (e) { console.warn('[ppippi-admin] App Check 초기화 실패(계속 진행)', e); }
  }
  const auth = A.getAuth(app); const fns = F ? F.getFunctions(app, REGION) : null;
  await A.setPersistence(auth, A.browserSessionPersistence); // 탭을 닫으면 관리자 세션 종료
  // adminApiBase 가 있으면 '내 PC 관리자 서버'(HTTP), 없으면 Cloud Functions(callable). 두 경우 모두 권한 판정은 서버가 한다.
  const OPEN = new Set(['adminSignIn', 'adminRecover']);
  const http = (name) => async (payload) => {
    const headers = { 'content-type': 'application/json' };
    if (!OPEN.has(name) && auth.currentUser) headers.authorization = `Bearer ${await auth.currentUser.getIdToken()}`;
    let r; try { r = await fetch(`${adminApiBase}/${name}`, { method: 'POST', headers, body: JSON.stringify(payload || {}) }); }
    catch { throw Object.assign(new Error('SERVER_UNREACHABLE'), { code: 'unavailable' }); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) throw Object.assign(new Error(j.error?.message || 'INTERNAL'), { code: j.error?.code || 'internal' });
    return { data: j.result };
  };
  const fn = (name) => (adminApiBase ? http(name) : F.httpsCallable(fns, name));
  const cbs = new Set(); let sess = null;
  const norm = (e) => Object.assign(new Error(e?.message || e?.code || 'ERR'), { code: String(e?.code || '').replace('functions/', '') });
  async function read(user) { // ID 토큰의 클레임은 '표시용' — 모든 실제 판정은 서버가 다시 한다
    if (!user) return null;
    const r = await user.getIdTokenResult(); const c = r.claims;
    return c.admin === true ? { uid: user.uid, role: c.role || 'moderator', mustChange: c.mustChange === true, id: '' } : { uid: user.uid, denied: true };
  }
  async function publish(user) { sess = await read(user); cbs.forEach((cb) => cb(sess)); }
  A.onAuthStateChanged(auth, (u) => { publish(u).catch(() => publish(null)); });
  // 권한 회수·비활성화를 빠르게 반영: 5분마다 토큰을 강제 갱신(회수되면 서버가 거부 → 로그아웃)
  setInterval(async () => { if (auth.currentUser) { try { await auth.currentUser.getIdToken(true); await publish(auth.currentUser); } catch { await A.signOut(auth); } } }, 5 * 60 * 1000);
  const api = {
    mode: 'live',
    onSession(cb) { cbs.add(cb); if (sess !== null || auth.currentUser === null) Promise.resolve().then(() => cb(sess)); return () => cbs.delete(cb); },
    async signIn(id, password) {
      let r; try { r = (await fn('adminSignIn')({ id, password })).data; } catch (e) { throw norm(e); }
      await A.signInWithCustomToken(auth, r.customToken); return { mustChange: r.mustChange, role: r.role };
    },
    async recover(id) { try { await fn('adminRecover')({ id }); } catch { /* 항상 같은 안내 */ } },
    async changePassword(newPassword) { try { await fn('adminChangePassword')({ newPassword }); } catch (e) { throw norm(e); } await A.signOut(auth); },
    async signOut() { await A.signOut(auth); },
    async call(action, data) {
      try { return (await fn('adminApi')({ action, data })).data; }
      catch (e) { const n = norm(e); if (['permission-denied', 'unauthenticated'].includes(n.code) && !/INSUFFICIENT_ROLE|NEEDS_ADMIN|CANNOT_|CONFIRM_/.test(n.message)) { await A.signOut(auth).catch(() => {}); } throw n; }
    },
  };
  return api;
}
