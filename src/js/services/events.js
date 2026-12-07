// 동네 모임 순수 로직 (v3.19.0): 입력 검증 · 표시 여부 · 정원
import { EVENTS } from '../config/constants.js';

/** 폼 → 서버에 올릴 값. 반환 {ok:true, ev} | {ok:false, key(i18n)} */
export function cleanEvent(f, now = Date.now()) {
  const t = String(f.t ?? '').trim().slice(0, EVENTS.TITLE_MAX);
  const p = String(f.p ?? '').trim().slice(0, EVENTS.PLACE_MAX);
  const d = String(f.d ?? '').trim().slice(0, EVENTS.DESC_MAX);
  const at = Number(f.at);
  const cap = Math.round(Number(f.cap));
  if (!t) return { ok: false, key: 'ev.err.title' };
  if (!p) return { ok: false, key: 'ev.err.place' };
  if (!Number.isFinite(at) || at < now - 5 * 60000) return { ok: false, key: 'ev.err.past' };
  if (at > now + EVENTS.MAX_AHEAD_MS) return { ok: false, key: 'ev.err.far' };
  if (!(cap >= EVENTS.CAP_MIN && cap <= EVENTS.CAP_MAX)) return { ok: false, key: 'ev.err.cap' };
  const ev = { t, p, at, cap, d };
  if (f.i && /^[a-z0-9_]{1,20}$/.test(String(f.i))) ev.i = String(f.i);
  return { ok: true, ev };
}
export const isLive = (ev, now = Date.now()) => Number(ev?.at) > now - EVENTS.GRACE_MS;
/** 현재 인원(주최자 포함) */
export const headcount = (ev) => 1 + Math.max(0, Math.min(EVENTS.CAP_MAX - 1, Number(ev?.m) || 0));
export const isFull = (ev) => headcount(ev) >= Number(ev?.cap || EVENTS.CAP_MAX);
