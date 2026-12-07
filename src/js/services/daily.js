// 매일 추천 (v3.17.0): 하루 5명을 고정해서 보여준다(같은 날은 다시 열어도 같은 사람).
//  - 후보: 내 주변 + 국가별 접속자(차단·이미 대화/친구인 사람·나 제외)
//  - 점수: 호환성 점수(설명 가능한 규칙 기반) + 날짜·uid 해시의 작은 가중치(매일 조금씩 다른 사람)
//  - 처리 결과(좋아요/패스)는 이 기기에 저장. 서버에는 '좋아요 = 인사 보내기'만 전달된다.
import { load, save } from '../utils/storage.js';

export const DAILY = { COUNT: 5, JITTER: 18 };

export function dayKey(now = Date.now()) {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function hash32(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
/** 카드에서 화면 표시에 필요한 필드만 스냅샷(상대가 범위를 벗어나도 오늘 목록은 유지) */
export function snapshot(u) {
  return { uid: u.uid, n: u.n, e: u.e, gd: u.gd || '', b: u.b || '', q: u.q || '', m: u.m || '', i: u.i || '', cc: u.cc || '', pv: u.pv === true, sc: u.compat?.confidence ? Math.round(u.compat.score) : 0 };
}
/** 순수 함수: 후보에서 오늘의 n명 선택 */
export function choose(candidates, key, n = DAILY.COUNT, excluded = new Set()) {
  return candidates
    .filter((u) => u && u.uid && !excluded.has(u.uid))
    .map((u) => ({ u, s: (u.compat?.confidence ? u.compat.score : 40) + (hash32(`${key}|${u.uid}`) % 1000) / 1000 * DAILY.JITTER }))
    .sort((a, b) => b.s - a.s || (a.u.uid < b.u.uid ? -1 : 1))
    .slice(0, n).map((x) => snapshot(x.u));
}

const k = (uid) => `daily.${uid}`;
export function loadState(uid, key = dayKey()) {
  const st = load(k(uid), null);
  return st && st.key === key ? st : { key, picks: [], acts: {} };
}
export function saveState(uid, st) { save(k(uid), st); }

/** 오늘 목록을 갱신: 비어 있거나 모자라면 후보로 채운다(이미 뽑은 사람은 유지, 처리한 사람도 목록에 남김). */
export function ensurePicks(uid, candidates, { key = dayKey(), excluded = new Set(), n = DAILY.COUNT } = {}) {
  const st = loadState(uid, key);
  if (st.picks.length < n) {
    const have = new Set(st.picks.map((p) => p.uid));
    const more = choose(candidates, key, n - st.picks.length, new Set([...excluded, ...have]));
    if (more.length) { st.picks = [...st.picks, ...more]; saveState(uid, st); }
  }
  return st;
}
export function markAct(uid, target, act, key = dayKey()) {
  const st = loadState(uid, key); st.acts = { ...st.acts, [target]: act }; saveState(uid, st); return st;
}
