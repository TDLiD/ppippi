// 출석 체크인(v6.11.0): 하루 한 번 눌러 '출석한 날' 을 쌓고, 누적 출석일수로 계급(견습생→사원→주임→대리→과장→차장→부장→이사→마스터)을 올린다.
// 모든 계산은 순수 함수다 — 저장된 것은 '출석한 날짜 키(YYYY-MM-DD, 기기의 현지 날짜)' 뿐이고, 횟수·연속·개근·포인트·계급은 거기서 매번 계산한다.
// (그래서 값이 서로 어긋나거나 조작된 '합계' 를 저장하는 일이 없다.)
export const DAY_MS = 86400000;
export const PTS = { day: 10, week: 50, month: 300 }; // 출석 1회 · 주 개근 보너스 · 월 개근 보너스
/** 누적 출석일수 기준 계급(v6.11.2: 9단계). min 일 이상이면 해당 계급. 관리자가 올려 준 '최소 계급(adj.lv)' 이 더 높으면 그쪽이 적용된다. */
export const RANKS = [
  { id: 'apprentice', lv: 0, min: 0 },
  { id: 'staff', lv: 1, min: 7 },
  { id: 'senior', lv: 2, min: 30 },
  { id: 'assistant', lv: 3, min: 60 },
  { id: 'manager', lv: 4, min: 100 },
  { id: 'deputy', lv: 5, min: 150 },
  { id: 'director', lv: 6, min: 200 },
  { id: 'executive', lv: 7, min: 300 },
  { id: 'master', lv: 8, min: 500 },
];
export const MAX_LV = RANKS.length - 1;
/** 관리자 조정값 정규화: pa=포인트 가감(정수), lv=최소 계급(0~8) */
export const normAdj = (a) => ({ pa: Number.isInteger(a?.pa) ? Math.max(-100000, Math.min(100000, a.pa)) : 0, lv: Number.isInteger(a?.lv) ? Math.max(0, Math.min(MAX_LV, a.lv)) : 0 });

const p2 = (n) => String(n).padStart(2, '0');
/** 기기의 현지 날짜 → 'YYYY-MM-DD' */
export function dayKey(ms = Date.now()) { const d = new Date(ms); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; }
export const isDayKey = (k) => typeof k === 'string' && /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(k);
/** 'YYYY-MM-DD' → 정오 UTC 기준 숫자(일수 계산에서 서머타임·시간대 영향을 받지 않게) */
const num = (k) => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d, 12); };
const fromNum = (n) => { const d = new Date(n); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`; };
export const addDays = (k, n) => fromNum(num(k) + n * DAY_MS);
/** 0=월 … 6=일 */
export const dowOf = (k) => (new Date(num(k)).getUTCDay() + 6) % 7;
export const weekStart = (k) => addDays(k, -dowOf(k));
export const weekKeys = (k) => { const s = weekStart(k); return Array.from({ length: 7 }, (_, i) => addDays(s, i)); };
export const daysInMonth = (k) => { const [y, m] = k.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
export const monthKeys = (k) => { const ym = k.slice(0, 7); return Array.from({ length: daysInMonth(k) }, (_, i) => `${ym}-${p2(i + 1)}`); };

export function rankOf(total) { let r = RANKS[0]; for (const x of RANKS) if (total >= x.min) r = x; return r; }
export function nextRankOf(total) { return RANKS.find((x) => x.min > total) || null; }

/**
 * days: 출석한 날짜 키 배열/Set, today: 오늘 키.
 * 반환: total·today·streak·best·week(월~일 7칸)·month(이번 달 칸)·weeksFull·monthsFull·points·rank·next·toNext·pct
 */
export function summarize(days, today = dayKey(), adjIn = null) {
  const adj = normAdj(adjIn);
  const set = new Set([...(days || [])].filter(isDayKey));
  const total = set.size;
  const doneToday = set.has(today);
  // 연속 출석: 오늘 했으면 오늘부터, 아직이면 어제부터 거슬러 센다(오늘 안 했다고 연속이 끊긴 것으로 보지 않는다)
  let streak = 0; let cur = doneToday ? today : addDays(today, -1);
  while (set.has(cur)) { streak += 1; cur = addDays(cur, -1); }
  let best = 0; let run = 0; let prev = null;
  for (const k of [...set].sort()) { run = prev && addDays(prev, 1) === k ? run + 1 : 1; best = Math.max(best, run); prev = k; }
  const mk = (k) => ({ key: k, dow: dowOf(k), day: Number(k.slice(8)), done: set.has(k), today: k === today, future: k > today });
  const week = weekKeys(today).map(mk);
  const mKeys = monthKeys(today);
  const month = mKeys.map(mk);
  // 개근: 그 주 7일 / 그 달 모든 날을 다 채운 것. 지난 기간 전체를 센다.
  const weeks = new Set([...set].map(weekStart));
  let weeksFull = 0; for (const s of weeks) if (weekKeys(s).every((k) => set.has(k))) weeksFull += 1;
  const months = new Set([...set].map((k) => k.slice(0, 7)));
  let monthsFull = 0; for (const ym of months) if (monthKeys(`${ym}-01`).every((k) => set.has(k))) monthsFull += 1;
  const auto = rankOf(total); const rank = adj.lv > auto.lv ? RANKS[adj.lv] : auto; // 관리자 승격은 '최소 계급' — 출석으로 더 오르면 그대로 계속 오른다
  const next = RANKS[rank.lv + 1] || null;
  const span = next ? next.min - rank.min : 1;
  return {
    total, today: doneToday, streak, best, week, month, monthFirstDow: dowOf(mKeys[0]),
    weekDone: week.filter((d) => d.done).length, weekFull: week.every((d) => d.done),
    monthDone: month.filter((d) => d.done).length, monthFull: month.every((d) => d.done),
    weeksFull, monthsFull,
    base: total * PTS.day + weeksFull * PTS.week + monthsFull * PTS.month,
    points: Math.max(0, total * PTS.day + weeksFull * PTS.week + monthsFull * PTS.month + adj.pa),
    adj, adjusted: rank.lv > auto.lv || adj.pa !== 0, autoRank: auto,
    rank, next, toNext: next ? Math.max(0, next.min - total) : 0, pct: next ? Math.max(0, Math.min(1, (total - rank.min) / span)) : 1,
  };
}
