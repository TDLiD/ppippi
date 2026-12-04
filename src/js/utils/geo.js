import { t } from '../i18n/index.js';

// 거리/표시 유틸. 거리는 "대략"만 보여준다 (정밀 거리 노출 = 삼변측량 위험, docs/ARCHITECTURE.md 참고)

const EARTH_R = 6371008.8;
const toRad = (d) => (d * Math.PI) / 180;

export function haversine(lat1, lng1, lat2, lng2) {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_R * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** 1km 미만은 "1km 이내", 이후는 정수 km로 반올림 (격자 오차 ≈ ±0.7km 라서 소수점은 의미 없음). */
export function formatDistance(m) {
  if (m < 1000) return t('dist.within');
  return t('dist.about', { n: Math.max(1, Math.round(m / 1000)) });
}

export function formatRadius(m) {
  return m >= 1000 ? `${m / 1000}km` : `${m}m`;
}

export function formatAgo(ts, now = Date.now()) {
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 20) return t('time.now');
  if (s < 60) return t('time.s', { n: s });
  const m = Math.round(s / 60);
  if (m < 60) return t('time.m', { n: m });
  const hr = Math.round(m / 60);
  if (hr < 24) return t('time.h', { n: hr });
  return t('time.d', { n: Math.round(hr / 24) });
}

export function formatClock(t) {
  const d = new Date(t);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** 지도 표시용: 같은 격자의 사용자가 한 점에 겹치지 않도록 uid 기반 고정 지터(±250m). */
export function displayOffsetM(uid) {
  let h = 2166136261;
  for (let i = 0; i < uid.length; i++) { h ^= uid.charCodeAt(i); h = Math.imul(h, 16777619); }
  const a = ((h >>> 0) % 3600) / 3600 * Math.PI * 2;
  const r = 60 + (((h >>> 12) >>> 0) % 190);
  return { dx: Math.cos(a) * r, dy: Math.sin(a) * r };
}

/** 두 uid로 항상 같은 채팅방 id 생성 (Rules 의 chatId 검증과 동일 규칙). */
export function pairId(a, b) {
  return a < b ? `${a}_${b}` : `${b}_${a}`;
}
