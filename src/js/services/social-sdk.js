// v6.20.3: Google/Facebook 로그인 토큰을 브라우저에서 직접 받아 Firebase 에 넘긴다(signInWithCredential).
// 기존 Firebase 팝업은 tdlid.github.io → firebaseapp.com → Google/Facebook → firebaseapp.com → 앱 으로 도메인을 여러 번 오가며,
// iPhone Safari 의 사이트 간 저장소 차단(ITP) 때문에 느리거나 실패한다. 이 방식은 중간 도메인 없이 제공자 팝업 한 번으로 끝난다.
import { SOCIAL } from '../config/social.js';

const err = (code) => Object.assign(new Error(code), { code });
const loadScript = (src) => new Promise((res, rej) => {
  const s = document.createElement('script'); s.src = src; s.async = true;
  s.onload = () => res(); s.onerror = () => rej(err('auth/social-sdk-unavailable')); document.head.appendChild(s);
});
let gisP = null; let fbP = null;
const loadGis = () => (gisP ||= loadScript('https://accounts.google.com/gsi/client').catch((e) => { gisP = null; throw e; }));
const loadFb = () => (fbP ||= loadScript('https://connect.facebook.net/en_US/sdk.js').then(() => {
  window.FB.init({ appId: SOCIAL.facebookAppId, cookie: false, xfbml: false, version: SOCIAL.facebookApiVersion });
}).catch((e) => { fbP = null; throw e; }));

/** v6.20.5: 팝업이 바로 닫히거나(3초 미만 = 사용자가 취소한 게 아니라 실패) 응답이 없는 경우를 '조용히 끝나지' 않게 오류 코드로 바꾼다 */
const guard = (start, label) => new Promise((res, rej) => {
  const t0 = Date.now(); let done = false;
  const timer = setTimeout(() => { if (!done) { done = true; console.warn(`[social] ${label} 응답 없음`); rej(err('auth/popup-timeout')); } }, 180000);
  start().then((v) => { if (!done) { done = true; clearTimeout(timer); res(v); } }, (e) => {
    if (done) return; done = true; clearTimeout(timer);
    const early = String(e?.code) === 'auth/popup-closed-by-user' && Date.now() - t0 < 3000;
    console.warn(`[social] ${label} 실패`, e?.code || e, `${Date.now() - t0}ms`);
    rej(early ? err('auth/popup-closed-early') : e);
  });
});

/** 로그인 화면이 뜨는 즉시 SDK 를 미리 받아 둔다(버튼을 누른 '그 순간'에 팝업을 열어야 iOS 가 막지 않는다) */
export function preloadSocial() {
  try { if (SOCIAL.googleClientId) loadGis().catch(() => {}); if (SOCIAL.facebookAppId) loadFb().catch(() => {}); } catch { /* 무시 */ }
}
/** 버튼 클릭과 같은 틱에서 호출해야 한다. SDK 가 아직 없거나 설정이 비었으면 null(→ 호출한 쪽이 기존 Firebase 팝업으로 대체) */
export function googleAccessToken() {
  const g = SOCIAL.googleClientId && window.google?.accounts?.oauth2;
  if (!g) return null;
  return guard(() => new Promise((res, rej) => {
    const tc = g.initTokenClient({
      client_id: SOCIAL.googleClientId, scope: 'openid email profile', prompt: 'select_account',
      callback: (r) => (r?.access_token ? res(r.access_token) : rej(err(r?.error === 'access_denied' ? 'auth/popup-closed-by-user' : `auth/google-${String(r?.error || 'failed').replace(/[^a-z]+/g, '-')}`))),
      error_callback: (e) => rej(err(e?.type === 'popup_failed_to_open' ? 'auth/popup-blocked' : e?.type === 'popup_closed' ? 'auth/popup-closed-by-user' : 'auth/google-failed')),
    });
    tc.requestAccessToken();
  }), 'google');
}
export function facebookAccessToken() {
  if (!SOCIAL.facebookAppId || !window.FB) return null;
  return guard(() => new Promise((res, rej) => {
    window.FB.login((r) => (r?.authResponse?.accessToken ? res(r.authResponse.accessToken) : rej(err('auth/popup-closed-by-user'))), { scope: 'email' });
  }), 'facebook');
}
