// 근처 목록 필터(순수 함수 — 단위 테스트 대상). 모두 기기에서 계산하며 서버 조회를 만들지 않는다.
// fresh: any | live(최근 2분) | recent(최근 15분) · lang: 언어 코드 · interest: 관심사 id · active: 만료되지 않은 활동 상태가 있는 사람만
import { SHARE } from '../config/constants.js';

export const FRESH_FILTERS = ['any', 'live', 'recent'];
export const DEFAULT_FILTERS = Object.freeze({ fresh: 'any', lang: '', interest: '', active: false, country: '', purpose: '', verified: false });

export function isDefaultFilters(f) {
  return !f || (f.fresh === 'any' && !f.lang && !f.interest && !f.active && !f.country && !f.purpose && !f.verified);
}

export function passesFilters(u, f, now = Date.now()) {
  if (isDefaultFilters(f)) return true;
  const age = Math.max(0, now - (u.t || 0));
  if (f.fresh === 'live' && age > SHARE.LIVE_MS) return false;
  if (f.fresh === 'recent' && age > SHARE.RECENT_MS) return false;
  if (f.lang && !String(u.l || '').split(',').includes(f.lang)) return false;
  if (f.interest && !String(u.i || '').split(',').includes(f.interest)) return false;
  if (f.country && u.cc !== f.country) return false; // 국가를 모르는 사용자(cc 없음)는 국가 필터에서 제외
  if (f.purpose && !(u.s === f.purpose && u.sx > now)) return false; // v3.4.0: 만남 목적(활동 상태 id)
  if (f.verified && u.pv !== true) return false; // v5.8.0: 전화 인증한 사람만
  if (f.active && !(u.s && u.sx > now)) return false;
  return true;
}
