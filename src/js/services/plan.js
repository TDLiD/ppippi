// 친구 관계 목적(goals)과 활동 가능 시간대(times) — v4.0.0 AI Match 2.0 입력
// 저장 형식 `m` = "walk,cafe|eve,wknd" (목적|시간대). 원격 입력은 항상 parseM 으로 걸러 낸다.
export const GOALS = [
  { id: 'walk', icon: '🚶' }, { id: 'sport', icon: '🏃' }, { id: 'cafe', icon: '☕' }, { id: 'meal', icon: '🍜' },
  { id: 'talk', icon: '💬' }, { id: 'hobby', icon: '🎲' }, { id: 'lang', icon: '🌏' },
];
export const TIMES = [{ id: 'morn', icon: '🌅' }, { id: 'noon', icon: '☀️' }, { id: 'eve', icon: '🌆' }, { id: 'wknd', icon: '📅' }];
const GOAL_IDS = GOALS.map((x) => x.id); const TIME_IDS = TIMES.map((x) => x.id);
export const PLAN_MAX = { goals: 3, times: 4 };

const uniq = (a) => [...new Set(a)];
export function parseM(m) {
  const [g = '', t = ''] = String(typeof m === 'string' ? m : '').slice(0, 60).split('|');
  return {
    goals: uniq(g.split(',').filter((x) => GOAL_IDS.includes(x))).slice(0, PLAN_MAX.goals),
    times: uniq(t.split(',').filter((x) => TIME_IDS.includes(x))).slice(0, PLAN_MAX.times),
  };
}
/** 목록 → 저장 문자열(둘 다 비면 '') */
export function cleanM(goals = [], times = []) {
  const p = parseM(`${[].concat(goals).join(',')}|${[].concat(times).join(',')}`);
  return p.goals.length || p.times.length ? `${p.goals.join(',')}|${p.times.join(',')}` : '';
}
