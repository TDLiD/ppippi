// 대시보드 "지금 할 일" (v5.3.0): 통계 대신 다음 행동 최대 3개. 순수 함수 — 상태만 받아 우선순위로 고른다.
const MAX = 3;
/** ctx: { located, waves, reqs, eventsN, hasPlan, trusted, friends } → [{ id, ico, key, n?, href?, act? }] */
export function buildTodo(ctx = {}) {
  const c = { waves: 0, reqs: 0, eventsN: null, trusted: 0, friends: 0, ...ctx };
  const items = [];
  if (c.waves > 0) items.push({ pri: 1, id: 'waves', ico: '👋', key: 'todo.waves', n: c.waves, href: '#/inbox' });
  if (c.reqs > 0) items.push({ pri: 2, id: 'reqs', ico: '💌', key: 'todo.reqs', n: c.reqs, href: '#/friends' });
  if (!c.located) items.push({ pri: 3, id: 'locate', ico: '📍', key: 'todo.locate', act: 'locate' });
  if (c.eventsN > 0) items.push({ pri: 4, id: 'events', ico: '🗓️', key: 'todo.events', n: c.eventsN, href: '#/events' });
  if (!c.hasPlan) items.push({ pri: 5, id: 'quiz', ico: '🧩', key: 'todo.quiz', href: '#/profile?quiz=1' });
  if (c.eventsN === 0) items.push({ pri: 6, id: 'host', ico: '➕', key: 'todo.host', href: '#/events' });
  if (!c.trusted) items.push({ pri: 7, id: 'trusted', ico: '🛡️', key: 'todo.trusted', href: '#/safety' });
  items.push({ pri: 9, id: 'picks', ico: '✨', key: 'todo.picks', href: '#/nearby' });
  return items.sort((a, b) => a.pri - b.pri).slice(0, MAX);
}
