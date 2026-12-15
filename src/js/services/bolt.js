// ⚡ 오늘의 번개 (v6.10.0): 앞으로 3시간 이내에 시작하는(방금 시작한 것 포함) 자리 있는 모임을 시간순으로 고른다. 순수 함수.
import { EVENTS } from '../config/constants.js';
import { headcount, isFull, eventDistance } from './events.js';

export const BOLT_AHEAD_MS = 3 * 3600000;
export const BOLT_GRACE_MS = 30 * 60000; // 막 시작했어도 합류할 수 있게 30분은 보여 준다
const CAP = (ev) => Number(ev?.cap) || EVENTS.CAP_MAX;

/** 번개 후보 최대 n개: [{ id, t, p, at, m, going, cap, dist }] — 가까운(거리 알면) 것보다 '곧 시작'을 우선 */
export function boltPick(list, me, now = Date.now(), n = 3) {
  return (list || [])
    .filter((e) => e && Number.isFinite(Number(e.at)) && e.at >= now - BOLT_GRACE_MS && e.at <= now + BOLT_AHEAD_MS && !isFull(e))
    .sort((a, b) => a.at - b.at)
    .slice(0, n)
    .map((e) => ({ id: String(e.id ?? e.k ?? e.at), t: e.t, p: e.p, at: e.at, m: Number(e.m) || 0, going: headcount(e), cap: CAP(e), dist: eventDistance(e, me) }));
}
/** 남은 시간: { now:true } | { m:분 } | { h:시간(반올림) } */
export function boltWhen(at, now = Date.now()) {
  const mins = Math.round((at - now) / 60000);
  if (mins <= 0) return { now: true };
  if (mins < 60) return { m: mins };
  return { h: Math.max(1, Math.round(mins / 60)) };
}
