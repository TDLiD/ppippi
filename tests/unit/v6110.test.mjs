import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { dayKey, isDayKey, addDays, dowOf, summarize, rankOf, PTS } from '../../src/js/services/attendance.js';

const seq = (end, n) => Array.from({ length: n }, (_, i) => addDays(end, -i));
test('날짜 키·요일', () => {
  assert.ok(isDayKey('2026-12-16')); assert.ok(!isDayKey('2026-13-01')); assert.ok(!isDayKey('x'));
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(dowOf('2026-12-14'), 0); // 월요일
  assert.equal(dayKey(new Date(2026, 11, 16, 23, 59).getTime()), '2026-12-16');
});
test('연속·계급·포인트', () => {
  const s = summarize(seq('2026-12-16', 10), '2026-12-16');
  assert.equal(s.total, 10); assert.equal(s.streak, 10); assert.equal(s.rank.id, 'commoner');
  assert.equal(s.next.id, 'knight'); assert.equal(s.toNext, 20); assert.equal(s.today, true);
  const y = summarize(seq('2026-12-15', 3), '2026-12-16'); // 오늘 미출석: 어제까지 연속 유지
  assert.equal(y.streak, 3); assert.equal(y.today, false);
  assert.equal(summarize([], '2026-12-16').rank.id, 'servant');
  for (const [n, id] of [[6, 'servant'], [7, 'commoner'], [30, 'knight'], [100, 'noble'], [300, 'royal']]) assert.equal(rankOf(n).id, id);
});
test('개근 주(월~일)', () => {
  const wk = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'];
  const s = summarize(wk, '2026-12-20');
  assert.equal(s.weekFull, true); assert.equal(s.weeksFull, 1);
  assert.ok(s.points >= 7 * PTS.day + PTS.week);
});
test('규칙: attend 노드(본인만, 쓰기 1회, now)', () => {
  const r = JSON.parse(fs.readFileSync('firebase/database.rules.json', 'utf8')).rules.attend.$uid;
  assert.match(r['.read'], /auth\.uid === \$uid/);
  assert.match(r.$day['.write'], /!data\.exists\(\)/);
  assert.match(r.$day['.validate'], /=== now/);
});
test('i18n: 출석 키 5개 언어 동일', async () => {
  const L = {};
  for (const l of ['ko', 'en', 'id', 'ja', 'zh']) { const m = await import(`../../src/js/i18n/${l}.js`); L[l] = Object.keys(m.default || Object.values(m)[0]).filter((k) => k.startsWith('att.')); }
  for (const l of ['en', 'id', 'ja', 'zh']) assert.deepEqual(L[l].sort(), L.ko.sort());
  assert.ok(L.ko.length >= 25);
});
