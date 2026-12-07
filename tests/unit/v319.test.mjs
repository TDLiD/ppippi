import './_ko.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanEvent, isLive, headcount, isFull } from '../../src/js/services/events.js';
import { EVENTS } from '../../src/js/config/constants.js';

const now = Date.now(); const ok = { t: ' 산책 ', p: '공원', at: now + 3600000, cap: 6 };
test('정상 입력은 다듬어져 통과', () => { const r = cleanEvent(ok, now); assert.ok(r.ok); assert.equal(r.ev.t, '산책'); });
test('제목/장소/시간/정원 검증', () => {
  assert.equal(cleanEvent({ ...ok, t: '  ' }, now).key, 'ev.err.title');
  assert.equal(cleanEvent({ ...ok, p: '' }, now).key, 'ev.err.place');
  assert.equal(cleanEvent({ ...ok, at: now - 3600000 }, now).key, 'ev.err.past');
  assert.equal(cleanEvent({ ...ok, at: now + EVENTS.MAX_AHEAD_MS + 1000 }, now).key, 'ev.err.far');
  assert.equal(cleanEvent({ ...ok, cap: 1 }, now).key, 'ev.err.cap');
  assert.equal(cleanEvent({ ...ok, cap: 9 }, now).key, 'ev.err.cap');
  assert.equal(cleanEvent({ ...ok, at: 'x' }, now).key, 'ev.err.past');
});
test('길이 제한과 관심사 id 정리', () => {
  const r = cleanEvent({ ...ok, t: 'a'.repeat(99), d: 'b'.repeat(999), i: 'hike' }, now);
  assert.equal(r.ev.t.length, EVENTS.TITLE_MAX); assert.equal(r.ev.d.length, EVENTS.DESC_MAX); assert.equal(r.ev.i, 'hike');
  assert.equal(cleanEvent({ ...ok, i: '<script>' }, now).ev.i, undefined);
});
test('표시 여부·인원', () => {
  assert.ok(isLive({ at: now - 3600000 }, now)); assert.ok(!isLive({ at: now - 3 * 3600000 }, now));
  assert.equal(headcount({ m: 2 }), 3); assert.equal(headcount({}), 1);
  assert.ok(isFull({ m: 5, cap: 6 })); assert.ok(!isFull({ m: 4, cap: 6 }));
});
test('규칙: 모임은 주최자만 수정, 신청은 본인만/승인은 주최자만, 정원 2~8', () => {
  const R = JSON.parse(readFileSync(new URL('../../firebase/database.rules.json', import.meta.url), 'utf8')).rules;
  assert.match(R.events.$id['.write'], /data\.child\('h'\)\.val\(\) === auth\.uid/);
  assert.match(R.events.$id.cap['.validate'], />= 2.*<= 8/);
  assert.match(R.eventJoin.$id.$uid['.write'], /auth\.uid === \$uid/);
  assert.match(R.eventJoin.$id.$uid['.write'], /newData\.child\('s'\)\.val\(\) === 'req'/);
  assert.match(R.eventJoin.$id['.read'], /child\('h'\)\.val\(\) === auth\.uid/); // 신청 목록은 주최자만
  assert.ok(R.events['.indexOn'].includes('g') && R.events['.indexOn'].includes('h'));
});
