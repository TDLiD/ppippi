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
/** v6.0.0 좌석 묶음: 참석 예정(주최자 포함) / 남은 자리 — 최대 10칸까지만 그리고 나머지는 more */
export function seatsOf(ev, max = 10) {
  const cap = Math.max(1, Number(ev?.cap) || EVENTS.CAP_MAX); const n = Math.min(headcount(ev), cap);
  const shown = Math.min(cap, max);
  const filled = Math.min(n, shown);
  return { filled, empty: shown - filled, more: Math.max(0, cap - shown), going: n, cap };
}
export const isFull = (ev) => headcount(ev) >= Number(ev?.cap || EVENTS.CAP_MAX);

// ───────── v5.3.0: 목록 탐색(기간·주제 필터) · 상대 시간 · 거리 · 템플릿 ─────────
import { decodeCenter } from '../utils/geohash.js';
import { haversine } from '../utils/geo.js';

const DAY = 86400000;
const startOfDay = (ts) => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
/** 'today' | 'tomorrow' | 'date' + 남은 시간(시간 단위, 6시간 이내 시작 전이면 soon). 지역 시간대 기준 */
export function relWhen(at, now = Date.now()) {
  const dayDiff = Math.round((startOfDay(at) - startOfDay(now)) / DAY);
  const hoursLeft = (at - now) / 3600000;
  const kind = dayDiff === 0 ? 'today' : dayDiff === 1 ? 'tomorrow' : 'date';
  return { kind, soon: hoursLeft > 0 && hoursLeft <= 6 ? Math.max(1, Math.round(hoursLeft)) : 0, started: hoursLeft <= 0 };
}
/** period: 'all' | 'today' | 'week'(오늘 포함 7일 이내) */
export function matchPeriod(ev, period, now = Date.now()) {
  if (period === 'today') return startOfDay(ev.at) === startOfDay(now);
  if (period === 'week') return ev.at < startOfDay(now) + 7 * DAY;
  return true;
}
export function filterEvents(list, { period = 'all', topic = '' } = {}, now = Date.now()) {
  return (list || []).filter((e) => matchPeriod(e, period, now) && (!topic || e.i === topic));
}
/** 모임 격자(약 1km) 중심까지의 거리(m). 내 좌표나 격자가 없으면 null — 정확한 위치가 아니라 '대략'임을 화면에서 "약"으로 표시한다 */
export function eventDistance(ev, me) {
  if (!ev?.g || !me || !Number.isFinite(me.lat) || !Number.isFinite(me.lng)) return null;
  try { const c = decodeCenter(String(ev.g)); return Math.round(haversine(me.lat, me.lng, c.lat, c.lng)); } catch { return null; }
}
/** 주제 칩에 쓸 주제 목록(실제로 모임이 있는 주제만, 많은 순) */
export function topicsOf(list) {
  const n = new Map();
  for (const e of list || []) if (e.i) n.set(e.i, (n.get(e.i) || 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}
/** 모임 만들기 템플릿: 주제 + 정원 + (제목·설명은 i18n 키 ev.tpl.<id>.t / .d). 부담 없는 일회성 모임을 빨리 열도록 */
export const EVENT_TEMPLATES = [
  { id: 'walk', icon: '🥾', topic: 'hike', cap: 6 },
  { id: 'meal', icon: '🍜', topic: 'food', cap: 4 },
  { id: 'expo', icon: '🎨', topic: 'art', cap: 4 },
  { id: 'sport', icon: '🏋️', topic: 'gym', cap: 6 },
  { id: 'cafe', icon: '☕', topic: 'cafe', cap: 4 },
];
/** 같은 모임을 N일 뒤로 다시 열기 위한 폼 초안 */
export function rehostDraft(ev, days = 7) {
  return { t: ev.t, p: ev.p, at: Number(ev.at) + days * DAY, cap: ev.cap, i: ev.i || '', d: ev.d || '' };
}
/** v6.21.0 정기 모임: 같은 요일·시각의 다음 주 모임(지역 시간 기준). 2주 상한을 넘으면 null */
export function nextWeek(form, now = Date.now()) {
  const d = new Date(form.at); d.setDate(d.getDate() + 7);
  const at = d.getTime();
  return Number.isFinite(at) && at <= now + EVENTS.MAX_AHEAD_MS ? { ...form, at } : null;
}
