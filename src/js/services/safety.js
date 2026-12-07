// 안전 약속 순수 로직 (v3.20.0)
import { SAFETY } from '../config/constants.js';
import { haversine } from '../utils/geo.js';

export function cleanTrip(f, now = Date.now()) {
  const place = String(f.place ?? '').trim().slice(0, SAFETY.PLACE_MAX);
  const at = Number(f.at);
  if (!place) return { ok: false, key: 'sf.err.place' };
  if (!Number.isFinite(at) || at < now - 3600000) return { ok: false, key: 'sf.err.time' };
  const trip = { place, at, started: now, arrived: 0, home: 0, late: 0 };
  if (f.dest && Number.isFinite(f.dest.lat) && Number.isFinite(f.dest.lng)) trip.dest = { lat: f.dest.lat, lng: f.dest.lng };
  return { ok: true, trip };
}
/** 목적지 좌표가 있고 아직 도착 알림 전이며 약속 시각 전후 범위일 때, 내 위치가 반경 안이면 도착 */
export function shouldAutoArrive(trip, me, now = Date.now()) {
  if (!trip || !trip.dest || trip.arrived || trip.home || !me) return false;
  if (now < trip.at - 2 * 3600000 || now > trip.at + SAFETY.LATE_MS) return false;
  return haversine(me.lat, me.lng, trip.dest.lat, trip.dest.lng) <= SAFETY.ARRIVE_M;
}
export const isLate = (trip, now = Date.now()) => Boolean(trip && !trip.home && !trip.late && now > trip.at + SAFETY.LATE_MS);
/** 신뢰 연락처는 현재 친구인 사람만, 최대 3명 */
export const cleanTrusted = (uids, friendUids) => [...new Set(uids)].filter((u) => friendUids.includes(u)).slice(0, SAFETY.MAX_TRUSTED);
/** 위치는 약 100m 단위로 뭉갠다(SOS 에 정확한 좌표를 남기지 않음) */
export const roundLoc = (v) => Math.round(v * 1000) / 1000;
