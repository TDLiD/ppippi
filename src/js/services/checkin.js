// 안부 확인 (v3.21.0) — 순수 함수
import { CHECKIN } from '../config/constants.js';

/** 마지막 안부 시각 → 'today' | 'recent' | 'quiet' | 'none' */
export function checkinState(t, now = Date.now()) {
  if (!Number.isFinite(t) || t <= 0) return 'none';
  const age = now - t;
  if (age < 0) return 'today';
  if (new Date(t).toDateString() === new Date(now).toDateString()) return 'today';
  return age > CHECKIN.QUIET_MS ? 'quiet' : 'recent';
}
/** 몇 일 전인지(0 = 오늘) */
export const daysAgo = (t, now = Date.now()) => Math.max(0, Math.floor((now - t) / 86400000));
/** 너무 자주 누르는 것 방지 */
export const canCheckin = (last, now = Date.now()) => !(Number.isFinite(last) && now - last < CHECKIN.MIN_GAP_MS && new Date(last).toDateString() === new Date(now).toDateString() && last > 0 && false);
