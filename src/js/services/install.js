// 설치(PWA)·알림 지원 (v3.15.0)
//  - beforeinstallprompt 를 붙잡아 '앱 설치' 버튼으로 노출 (Android/Chrome/Edge). iOS Safari 는 공유 → 홈 화면에 추가 안내.
//  - 알림 권한 요청 + 사용자 선호 저장. 실제 표시는 notify.js(서비스 워커 showNotification 우선).
import { PUSH } from '../config/constants.js';
import { load, save } from '../utils/storage.js';

let deferred = null;
const subs = new Set();
const emit = () => subs.forEach((f) => { try { f(); } catch { /* 무시 */ } });

export function initInstall() {
  if (initInstall.done) return; initInstall.done = true;
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; emit(); });
  addEventListener('appinstalled', () => { deferred = null; emit(); });
  matchMedia?.('(display-mode: standalone)')?.addEventListener?.('change', emit);
}
export const onInstallChange = (f) => { subs.add(f); return () => subs.delete(f); };

export function isStandalone() {
  return (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
}
export function isIos(ua = navigator.userAgent, touch = navigator.maxTouchPoints || 0) { return /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && touch > 1); }
/** 'installed' | 'prompt'(버튼으로 설치 가능) | 'ios'(수동 안내) | 'none' */
export function installState() {
  if (isStandalone()) return 'installed';
  if (deferred) return 'prompt';
  if (isIos()) return 'ios';
  return 'none';
}
export async function promptInstall() {
  if (!deferred) return 'unavailable';
  const d = deferred; deferred = null;
  try { await d.prompt(); const r = await d.userChoice; emit(); return r?.outcome || 'dismissed'; } catch { emit(); return 'error'; }
}

export const notifySupported = () => typeof Notification !== 'undefined';
/** 'unsupported' | 'denied' | 'on' | 'off' (권한은 있으나 사용자가 껐음/아직 안 켬) */
export function notifyState() {
  if (!notifySupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return Notification.permission === 'granted' && load(PUSH.PREF_KEY, false) === true ? 'on' : 'off';
}
export async function enableNotifications() {
  if (!notifySupported()) return 'unsupported';
  let perm = Notification.permission;
  if (perm === 'default') { try { perm = await Notification.requestPermission(); } catch { perm = 'denied'; } }
  if (perm !== 'granted') { emit(); return perm === 'denied' ? 'denied' : 'off'; }
  save(PUSH.PREF_KEY, true); emit();
  return 'on';
}
export function disableNotifications() { save(PUSH.PREF_KEY, false); emit(); }
export const notificationsWanted = () => notifySupported() && Notification.permission === 'granted' && load(PUSH.PREF_KEY, false) === true;

/** 서비스 워커로 알림 표시(모바일 Chrome 은 new Notification 을 막는다). 실패하면 생성자로 폴백. */
export async function showLocalNotification(title, body, tag, url) {
  if (!notificationsWanted()) return false;
  try {
    const reg = await navigator.serviceWorker?.getRegistration?.();
    if (reg?.showNotification) { await reg.showNotification(title, { body, tag, data: { url: url || './' }, icon: 'assets/icons/icon.svg', badge: 'assets/icons/icon.svg' }); return true; }
  } catch { /* 폴백 */ }
  try { new Notification(title, { body, tag }); return true; } catch { return false; }
}
