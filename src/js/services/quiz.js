// 취향 퀴즈 (v5.3.0): 5문항 → 찾는 친구 유형(goals, 최대 3) + 가능한 시간대(times) 저장 문자열 `m`
// 성격 판정이 아니라 "추천이 더 잘 맞도록" 기존 입력(plan.js)을 채워 주는 도우미다. 결과는 사용자가 프로필에서 고칠 수 있다.
import { cleanM, PLAN_MAX } from './plan.js';

/** 각 보기는 goal 또는 time 하나에 점수를 준다. 문구는 i18n `quiz.<질문>.<보기>` */
export const QUIZ = [
  { id: 'rest', opts: [{ id: 'walk', g: 'walk' }, { id: 'move', g: 'sport' }, { id: 'cafe', g: 'cafe' }, { id: 'eat', g: 'meal' }, { id: 'make', g: 'hobby' }] },
  { id: 'free', opts: [{ id: 'morn', t: 'morn' }, { id: 'noon', t: 'noon' }, { id: 'eve', t: 'eve' }, { id: 'wknd', t: 'wknd' }] },
  { id: 'with', opts: [{ id: 'talk', g: 'talk' }, { id: 'act', g: 'sport' }, { id: 'learn', g: 'hobby' }, { id: 'taste', g: 'meal' }] },
  { id: 'world', opts: [{ id: 'yes', g: 'lang' }, { id: 'no', g: 'talk' }] },
  { id: 'first', opts: [{ id: 'cafe', g: 'cafe' }, { id: 'park', g: 'walk' }, { id: 'rest', g: 'meal' }] },
];

/** answers = { rest:'walk', free:'eve', ... } (없는/모르는 값은 무시) → { m, goals, times } */
export function quizResult(answers = {}) {
  const goal = new Map(); const times = [];
  for (const q of QUIZ) {
    const o = q.opts.find((x) => x.id === answers[q.id]); if (!o) continue;
    if (o.g) goal.set(o.g, (goal.get(o.g) || 0) + 1);
    if (o.t && !times.includes(o.t)) times.push(o.t);
  }
  const goals = [...goal.entries()].sort((a, b) => b[1] - a[1]).slice(0, PLAN_MAX.goals).map(([g]) => g); // 동점이면 먼저 나온 항목 우선(정렬이 안정적)
  const m = cleanM(goals, times);
  return { m, goals, times };
}
export const quizComplete = (answers = {}) => QUIZ.every((q) => q.opts.some((o) => o.id === answers[q.id]));
