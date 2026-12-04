// 친구 위치의 신선도. 서버 시각 t(ms) 기준.
//  live       : 2분 이내
//  recent     : 15분 이내
//  last       : 그보다 오래됨 (마지막으로 알려진 위치)
//  unavailable: 공유 노드 없음 / 만료 / 일시정지 등으로 위치를 알 수 없음
import { SHARE } from '../config/constants.js';

export function freshness(node, now = Date.now()) {
  if (!node || typeof node.t !== 'number') return 'unavailable';
  if (node.x !== -1 && !(node.x > now)) return 'unavailable'; // 만료 (규칙도 읽기 거부)
  const age = Math.max(0, now - node.t);
  if (age <= SHARE.LIVE_MS) return 'live';
  if (age <= SHARE.RECENT_MS) return 'recent';
  return 'last';
}

/** 공유 만료 시각(x) 계산. 'until' 은 -1. */
export function expiryFor(durationMs, now = Date.now()) {
  return durationMs === -1 ? -1 : now + durationMs;
}

export function isExpired(x, now = Date.now()) {
  return x !== -1 && !(x > now);
}
