import './_ko.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkinState, daysAgo } from '../../src/js/services/checkin.js';

const D = 86400000; const noon = new Date(2026, 5, 10, 12).getTime();
test('안부 상태', () => {
  assert.equal(checkinState(0, noon), 'none');
  assert.equal(checkinState(noon - 3600000, noon), 'today');
  assert.equal(checkinState(noon - 1 * D, noon), 'recent');
  assert.equal(checkinState(noon - 2 * D, noon), 'recent'); // 정확히 2일은 아직 조용하지 않음
  assert.equal(checkinState(noon - 3 * D, noon), 'quiet');
  assert.equal(checkinState(NaN, noon), 'none');
});
test('며칠 전', () => { assert.equal(daysAgo(noon - 3 * D - 5000, noon), 3); assert.equal(daysAgo(noon + 5000, noon), 0); });
test('규칙: checkins 는 본인만 쓰고 친구만 읽는다, fine 알림 허용', () => {
  const R = JSON.parse(readFileSync(new URL('../../firebase/database.rules.json', import.meta.url), 'utf8')).rules;
  assert.match(R.checkins.$uid['.write'], /auth\.uid === \$uid/);
  assert.match(R.checkins.$uid['.read'], /friends'\)\.child\(\$uid\)\.child\(auth\.uid\)\.exists\(\)/);
  assert.match(R.checkins.$uid['.read'], /blocks/);
  assert.match(R.alerts.$to.$id.k['.validate'], /'fine'/);
});
