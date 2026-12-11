// 브라우저 위치 접근. 배터리/CPU 절약 원칙:
//  - enableHighAccuracy:false (GPS 상시 가동 금지, Wi-Fi/기지국 기반으로 충분: 격자가 ≈1km)
//  - 의미 있게 움직였을 때(≥150m) 또는 일정 시간 경과 시에만 앱에 전달
//  - 탭이 숨겨지면 watch 해제, 다시 보이면 재개

import { LOC } from '../config/constants.js';
import { haversine } from '../utils/geo.js';
import { t } from '../i18n/index.js';

function norm(pos) {
  return { lat: pos.coords.latitude, lng: pos.coords.longitude, acc: Math.round(pos.coords.accuracy || 0) };
}

function mapErr(e) {
  const err = new Error(e?.message || 'location error');
  if (e?.code === 1) { err.code = 'DENIED'; err.message = t('loc.denied'); }
  else if (e?.code === 2) { err.code = 'UNAVAILABLE'; err.message = t('loc.unavailable'); }
  else if (e?.code === 3) { err.code = 'TIMEOUT'; err.message = t('loc.timeout'); }
  else { err.code = e?.code || 'UNKNOWN'; }
  return err;
}

export function getCurrentPosition(opt = {}) {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      const e = new Error(t('loc.unsupported'));
      e.code = 'UNSUPPORTED';
      reject(e);
      return;
    }
    navigator.geolocation.getCurrentPosition((p) => resolve(norm(p)), (e) => reject(mapErr(e)), {
      enableHighAccuracy: false,
      timeout: opt.timeout ?? 15000,
      maximumAge: opt.maximumAge ?? 60000,
    });
  });
}

export function createLocationWatcher(onPosition, onError) {
  let id = null;
  let last = null;
  let lastAt = 0;

  const handle = (pos) => {
    const p = norm(pos);
    const now = Date.now();
    if (last && haversine(last.lat, last.lng, p.lat, p.lng) < LOC.MIN_MOVE_M && now - lastAt < LOC.MAX_SILENCE_MS) return;
    last = p;
    lastAt = now;
    onPosition(p);
  };
  const start = () => {
    if (id != null || !('geolocation' in navigator)) return;
    id = navigator.geolocation.watchPosition(handle, (e) => onError?.(mapErr(e)), {
      enableHighAccuracy: false,
      maximumAge: 30000,
      timeout: 30000,
    });
  };
  const stop = () => {
    if (id != null) { navigator.geolocation.clearWatch(id); id = null; }
  };
  const onVis = () => (document.hidden ? stop() : start());

  document.addEventListener('visibilitychange', onVis);
  start();
  return {
    seed(p) { last = p; lastAt = Date.now(); },
    stop() { stop(); document.removeEventListener('visibilitychange', onVis); },
  };
}
