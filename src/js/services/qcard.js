// 프로필 질문 카드 (v3.23.0): 질문 하나를 골라 짧게 답하면 프로필에 한 줄로 보인다.
// 저장 형식: "q3|답변" (질문 id + '|' + 답변). 원격 입력은 신뢰하지 않고 항상 parseQ 를 거친다.
import { QCARD } from '../config/constants.js';

export const isQid = (id) => QCARD.IDS.includes(id);
/** (id, 답변) → 저장 문자열. 질문이 없거나 답이 비면 '' */
export function cleanQ(id, answer) {
  const a = String(answer ?? '').replace(/[|\s]+/g, ' ').trim().slice(0, QCARD.ANSWER_MAX);
  return isQid(id) && a ? `${id}|${a}` : '';
}
/** 저장 문자열 → { id, a } | null */
export function parseQ(q) {
  if (typeof q !== 'string') return null;
  const i = q.indexOf('|'); if (i < 1) return null;
  const id = q.slice(0, i); const a = q.slice(i + 1).replace(/[\r\n]+/g, ' ').trim().slice(0, QCARD.ANSWER_MAX);
  return isQid(id) && a ? { id, a } : null;
}
