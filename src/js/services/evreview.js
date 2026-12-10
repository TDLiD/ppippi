// 모임 후기 → 재추천 (v5.8.0). 후기는 이 기기에만 저장한다(서버·규칙 변경 없음, 다른 사람에게 노출되지 않음).
//  · 후기: 👍 좋았어요(1) / 😐 보통(0) / 👎 별로(-1)  — 모임 id 별 1건
//  · 쓰임: ① 좋았던 주제의 다음 모임을 모임 목록에서 위로  ② 좋았던 주최자를 근처 추천에서 다시 위로(👎 이면 뒤로)
//          ③ 끝난 모임은 '다시 열기'로 이어 열 수 있게 한다.
import { load, save } from '../utils/storage.js';

export const REVIEW = { WINDOW_MS: 7 * 24 * 3600000, MAX_KEEP: 200, HOST_BONUS: 8, HOST_PENALTY: 25, TOPIC_MIN: 1 };
const key = (uid) => `evrev.${uid}`;

export const loadReviews = (uid) => { const v = load(key(uid), null); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };

/** 순수 함수: 후기 1건을 더한 새 객체. r 은 -1|0|1 로 보정, 오래된 것부터 MAX_KEEP 초과분 정리 */
export function addReview(map, ev, r, now = Date.now()) {
  const v = r > 0 ? 1 : r < 0 ? -1 : 0;
  const next = { ...map, [ev.id]: { r: v, h: ev.h || '', i: ev.i || '', t: now } };
  const ids = Object.keys(next);
  if (ids.length > REVIEW.MAX_KEEP) ids.sort((a, b) => next[a].t - next[b].t).slice(0, ids.length - REVIEW.MAX_KEEP).forEach((id) => delete next[id]);
  return next;
}
export const saveReviews = (uid, map) => save(key(uid), map);

/** 끝난 모임 중 내가 참석(my==='ok')했거나 주최(host)했고 아직 후기를 안 쓴 것 — 최근 7일 이내만 */
export function pendingReviews(ended, map, now = Date.now()) {
  return (ended || []).filter((e) => (e.my === 'ok' || e.my === 'host') && !(e.id in map) && now - Number(e.at) <= REVIEW.WINDOW_MS && Number(e.at) <= now)
    .sort((a, b) => b.at - a.at);
}

/** 주제별 점수(좋았음 +1, 별로 -1 합). 0 이상 주제만 추천 대상 */
export function topicScores(map) {
  const out = {};
  for (const v of Object.values(map)) if (v.i && v.r) out[v.i] = (out[v.i] || 0) + v.r;
  return out;
}
/** 주최자 점수: 같은 주최자의 후기 합(−..+) → -1 | 0 | 1 로 압축 */
export function hostScore(map, hostUid) {
  if (!hostUid) return 0;
  let s = 0; for (const v of Object.values(map)) if (v.h === hostUid) s += v.r;
  return s > 0 ? 1 : s < 0 ? -1 : 0;
}
/** 추천 모임 여부: 이 주제가 좋았던 적이 있고 별로였던 적보다 많다 */
export const isRecommendedTopic = (ev, scores) => Boolean(ev?.i) && (scores[ev.i] || 0) >= REVIEW.TOPIC_MIN;

/** 같은 날 안에서 좋았던 주제의 모임을 앞으로(그 외 순서·날짜 순서는 그대로). 별로였던 주제는 같은 날 안에서 뒤로 */
export function rankEvents(list, map, now = Date.now()) {
  const scores = topicScores(map);
  const day = (ts) => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const w = (e) => (e.my === 'host' ? 0 : Math.sign(scores[e.i] || 0));
  return [...list].sort((a, b) => day(a.at) - day(b.at) || w(b) - w(a) || a.at - b.at);
}
