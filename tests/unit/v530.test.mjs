import test from 'node:test';
import assert from 'node:assert/strict';
import { relWhen, matchPeriod, filterEvents, eventDistance, topicsOf, rehostDraft, EVENT_TEMPLATES } from '../../src/js/services/events.js';
import { quizResult, quizComplete, QUIZ } from '../../src/js/services/quiz.js';
import { buildTodo } from '../../src/js/services/todo.js';
import { parseM } from '../../src/js/services/plan.js';
import { encode } from '../../src/js/utils/geohash.js';
import { INTEREST_BY_ID } from '../../src/js/config/constants.js';

const at = (y, mo, d, h = 12, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime();
const NOW = at(2026, 12, 9, 10);

test('relWhen: 오늘/내일/그 외, 6시간 이내 시작 표시', () => {
  assert.equal(relWhen(at(2026, 12, 9, 15), NOW).kind, 'today');
  assert.equal(relWhen(at(2026, 12, 9, 15), NOW).soon, 5);
  assert.equal(relWhen(at(2026, 12, 9, 20), NOW).soon, 0);
  assert.equal(relWhen(at(2026, 12, 10, 7), NOW).kind, 'tomorrow');
  assert.equal(relWhen(at(2026, 12, 12, 7), NOW).kind, 'date');
  assert.equal(relWhen(at(2026, 12, 9, 9), NOW).started, true);
});
test('기간·주제 필터', () => {
  const l = [{ id: 'a', at: at(2026, 12, 9, 18), i: 'hike' }, { id: 'b', at: at(2026, 12, 12, 9), i: 'food' }, { id: 'c', at: at(2026, 12, 30, 9), i: 'hike' }];
  assert.deepEqual(filterEvents(l, { period: 'today' }, NOW).map((e) => e.id), ['a']);
  assert.deepEqual(filterEvents(l, { period: 'week' }, NOW).map((e) => e.id), ['a', 'b']);
  assert.deepEqual(filterEvents(l, { topic: 'hike' }, NOW).map((e) => e.id), ['a', 'c']);
  assert.deepEqual(filterEvents(l, {}, NOW).length, 3);
  assert.equal(matchPeriod(l[0], 'all', NOW), true);
});
test('모임 거리: 격자 중심까지 대략 거리, 좌표 없으면 null', () => {
  const me = { lat: -6.2088, lng: 106.8456 };
  const ev = { g: encode(me.lat + 0.01, me.lng, 6) };
  const d = eventDistance(ev, me);
  assert.ok(d > 900 && d < 1400, String(d));
  assert.equal(eventDistance({}, me), null); assert.equal(eventDistance(ev, null), null);
});
test('주제 목록은 많은 순, 같은 모임 다시 열기는 +7일', () => {
  assert.deepEqual(topicsOf([{ i: 'a' }, { i: 'b' }, { i: 'b' }, {}]), ['b', 'a']);
  const r = rehostDraft({ t: 'x', p: 'y', at: 1000, cap: 4, i: 'food' }); assert.equal(r.at, 1000 + 7 * 86400000); assert.equal(r.cap, 4);
});
test('모임 템플릿의 주제는 모두 실제 관심사 id', () => {
  for (const x of EVENT_TEMPLATES) assert.ok(INTEREST_BY_ID[x.topic], x.id);
});
test('퀴즈: 최다 득표 목적 3개 + 시간대, 동점은 먼저 나온 항목', () => {
  const r = quizResult({ rest: 'walk', free: 'eve', with: 'talk', world: 'yes', first: 'park' });
  assert.deepEqual(r.goals, ['walk', 'talk', 'lang']); assert.deepEqual(r.times, ['eve']);
  assert.deepEqual(parseM(r.m).goals, r.goals);
  assert.equal(quizComplete({ rest: 'walk' }), false);
  assert.equal(quizComplete(Object.fromEntries(QUIZ.map((q) => [q.id, q.opts[0].id]))), true);
  assert.equal(quizResult({}).m, ''); assert.equal(quizResult({ rest: '??' }).m, '');
});
test('지금 할 일: 우선순위·최대 3개', () => {
  const ids = (c) => buildTodo(c).map((x) => x.id);
  assert.deepEqual(ids({ located: true, waves: 2, reqs: 1, eventsN: 3, hasPlan: false, trusted: 0 }), ['waves', 'reqs', 'events']);
  assert.deepEqual(ids({ located: false, eventsN: 0, hasPlan: true, trusted: 1 }), ['locate', 'host', 'picks']);
  assert.ok(buildTodo({}).length >= 1 && buildTodo({}).length <= 3);
  assert.equal(buildTodo({ located: true, waves: 0, eventsN: null, hasPlan: true, trusted: 1 }).at(-1).id, 'picks');
});
