// 친구 업적 (v6.10.0): 단순 로그인 보상이 아니라 '실제 교류'를 모아 보여 준다. 순수 함수 — 이미 가진 상태에서만 계산한다(서버·규칙 변경 없음).
export const ACHIEVEMENTS = [
  { id: 'chat1', ico: '💬', done: (c) => c.chats >= 1, prog: (c) => [Math.min(c.chats, 1), 1] },
  { id: 'friend1', ico: '🤝', done: (c) => c.friends >= 1, prog: (c) => [Math.min(c.friends, 1), 1] },
  { id: 'friend10', ico: '🎉', done: (c) => c.friends >= 10, prog: (c) => [Math.min(c.friends, 10), 10] },
  { id: 'quiz', ico: '🧩', done: (c) => c.quiz },
  { id: 'phone', ico: '📱', done: (c) => c.phone },
  { id: 'lang', ico: '🗣️', done: (c) => c.langEx },
  { id: 'pager', ico: '📟', done: (c) => c.pager },
  // v6.11.0 출석 체크인 연동
  { id: 'att7', ico: '📅', done: (c) => c.attTotal >= 7, prog: (c) => [Math.min(c.attTotal, 7), 7] },
  { id: 'att30', ico: '🗓️', done: (c) => c.attTotal >= 30, prog: (c) => [Math.min(c.attTotal, 30), 30] },
  { id: 'weekFull', ico: '🏅', done: (c) => c.weeksFull >= 1 },
];
/** ctx: { friends, chats, quiz, phone, langEx, pager } → [{ id, ico, done, prog }] */
export function buildAchievements(ctx = {}) {
  const c = { friends: 0, chats: 0, quiz: false, phone: false, langEx: false, pager: false, attTotal: 0, weeksFull: 0, ...ctx };
  return ACHIEVEMENTS.map((a) => ({ id: a.id, ico: a.ico, done: Boolean(a.done(c)), prog: a.prog ? a.prog(c) : null }));
}
/** 프로필/상태에서 ctx 만들기(의존성 없는 순수 변환) */
export function achievementCtx({ friends = [], chats = [], profile = null, user = null, goals = 0, pager = false, att = null } = {}) {
  const has = (v) => String(v ?? '').split(',').filter(Boolean).length > 0;
  return { friends: friends.length, chats: chats.length, quiz: goals > 0, phone: Boolean(user?.phone), langEx: has(profile?.l) && has(profile?.w), pager: Boolean(pager), attTotal: att?.total || 0, weeksFull: att?.weeksFull || 0 };
}
