import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { dayKey, isDayKey, addDays, dowOf, summarize, rankOf, PTS, RANKS, normAdj } from '../../src/js/services/attendance.js';

const seq = (end, n) => Array.from({ length: n }, (_, i) => addDays(end, -i));
test('날짜 키·요일', () => {
  assert.ok(isDayKey('2026-12-16')); assert.ok(!isDayKey('2026-13-01')); assert.ok(!isDayKey('x'));
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(dowOf('2026-12-14'), 0); // 월요일
  assert.equal(dayKey(new Date(2026, 11, 16, 23, 59).getTime()), '2026-12-16');
});
test('연속·계급·포인트', () => {
  const s = summarize(seq('2026-12-16', 10), '2026-12-16');
  assert.equal(s.total, 10); assert.equal(s.streak, 10); assert.equal(s.rank.id, 'staff');
  assert.equal(s.next.id, 'senior'); assert.equal(s.toNext, 20); assert.equal(s.today, true);
  const y = summarize(seq('2026-12-15', 3), '2026-12-16'); // 오늘 미출석: 어제까지 연속 유지
  assert.equal(y.streak, 3); assert.equal(y.today, false);
  assert.equal(summarize([], '2026-12-16').rank.id, 'apprentice');
  for (const [n, id] of [[6, 'apprentice'], [7, 'staff'], [30, 'senior'], [60, 'assistant'], [100, 'manager'], [150, 'deputy'], [200, 'director'], [300, 'executive'], [500, 'master']]) assert.equal(rankOf(n).id, id);
  assert.equal(RANKS.length, 9);
});
test('관리자 조정: 견습생→사원 승격(최소 계급)·포인트 가감', () => {
  const d = seq('2026-12-16', 3);
  const a = summarize(d, '2026-12-16', { pa: 0, lv: 1 });
  assert.equal(a.rank.id, 'staff'); assert.equal(a.autoRank.id, 'apprentice'); assert.equal(a.adjusted, true); assert.equal(a.next.id, 'senior');
  assert.equal(summarize(seq('2026-12-16', 40), '2026-12-16', { lv: 1 }).rank.id, 'senior'); // 출석이 더 높으면 그대로 따라 오른다
  assert.equal(summarize(d, '2026-12-16', { pa: -999 }).points, 0); // 포인트는 음수가 되지 않는다
  assert.equal(summarize(d, '2026-12-16', { pa: 25 }).points, summarize(d, '2026-12-16').points + 25);
  assert.deepEqual(normAdj({ pa: 1.5, lv: 99 }), { pa: 0, lv: 8 });
});
test('개근 주(월~일)', () => {
  const wk = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'];
  const s = summarize(wk, '2026-12-20');
  assert.equal(s.weekFull, true); assert.equal(s.weeksFull, 1);
  assert.ok(s.points >= 7 * PTS.day + PTS.week);
});
test('규칙: attendAdj 노드(본인 읽기, 관리자만 쓰기, 범위 검증)', () => {
  const r = JSON.parse(fs.readFileSync('firebase/database.rules.json', 'utf8')).rules.attendAdj.$uid;
  assert.match(r['.write'], /adminRoster/); assert.match(r['.write'], /mustChange !== true/); assert.doesNotMatch(r['.write'], /auth\.uid === \$uid/);
  assert.match(r['.read'], /auth\.uid === \$uid/); assert.match(r.lv['.validate'], /<= 8/); assert.equal(r.$other['.validate'], false);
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
