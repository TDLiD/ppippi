// 온디바이스 취향 학습 (v4.0.0): 내가 '좋아요'한 사람과 '패스'한 사람의 관심사를 이 기기에서만 기억해
// 이후 추천의 '반응' 요소(가중치 5%)로 쓴다. 서버로 보내지 않고, 최소 표본이 모이기 전에는 점수에 쓰지 않는다.
// 또한 최근에 패스한 사람은 일정 기간 매일 추천에서 다시 보이지 않게 한다.
import { load, save } from '../utils/storage.js';

export const AFFINITY = { MIN_SAMPLES: 4, STEP: 1, DECAY: 0.97, PASS_TTL_MS: 30 * 24 * 3600000 };
const csv = (v) => String(v || '').split(',').filter(Boolean);
const key = (uid) => `aff.${uid}`;

export const emptyAff = () => ({ n: 0, w: {}, passed: {} });
export const loadAff = (uid) => { const a = load(key(uid), null); return a && typeof a === 'object' && a.w ? { n: a.n | 0, w: a.w, passed: a.passed || {} } : emptyAff(); };
export const saveAff = (uid, a) => save(key(uid), a);

/** 순수 함수: 반응 한 번을 학습(좋아요 +1, 패스 -1). 기존 가중치는 조금씩 옅어진다 */
export function learn(aff, other, act, now = Date.now()) {
  const sign = act === 'like' || act === 'match' ? 1 : act === 'pass' ? -1 : 0;
  const next = { n: aff.n, w: { ...aff.w }, passed: { ...aff.passed } };
  if (!sign) return next;
  for (const id of Object.keys(next.w)) next.w[id] = Math.round(next.w[id] * AFFINITY.DECAY * 1000) / 1000;
  for (const id of csv(other?.i)) next.w[id] = Math.round(((next.w[id] || 0) + sign * AFFINITY.STEP) * 1000) / 1000;
  next.n += 1;
  if (sign < 0 && other?.uid) next.passed[other.uid] = now;
  if (sign > 0 && other?.uid) delete next.passed[other.uid];
  for (const [u, t] of Object.entries(next.passed)) if (now - t > AFFINITY.PASS_TTL_MS) delete next.passed[u]; // 오래된 기록 정리
  return next;
}
/** 0..1 (0.5 = 중립). 표본 부족/상대 관심사 없음이면 null → 점수에서 제외 */
export function affinityScore(aff, other) {
  const ids = csv(other?.i);
  if (!aff || aff.n < AFFINITY.MIN_SAMPLES || !ids.length) return null;
  const maxAbs = Math.max(1, ...Object.values(aff.w).map(Math.abs));
  const avg = ids.reduce((s, id) => s + (aff.w[id] || 0), 0) / ids.length / maxAbs; // -1..1
  return Math.max(0, Math.min(1, 0.5 + avg / 2));
}
export const recentlyPassed = (aff, uid, now = Date.now()) => now - (aff?.passed?.[uid] || 0) < AFFINITY.PASS_TTL_MS;
