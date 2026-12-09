import test from 'node:test';
import assert from 'node:assert/strict';
import { COUNTRY_CODES } from '../../src/js/config/constants.js';
import { COUNTRY_GEO } from '../../src/js/config/country-geo.js';
import { RADII_M, DEFAULT_RADIUS_M } from '../../src/js/config/constants.js';

test('국가 대표 좌표: 지원하는 모든 국가 코드에 있고 범위가 올바르다', () => {
  const miss = COUNTRY_CODES.filter((c) => !COUNTRY_GEO[c]);
  assert.deepEqual(miss, []);
  for (const [cc, [la, lo]] of Object.entries(COUNTRY_GEO)) {
    assert.ok(la >= -90 && la <= 90 && lo >= -180 && lo <= 180, cc);
  }
});
test('대표 좌표: 대표 국가 위치가 합리적', () => {
  assert.ok(Math.abs(COUNTRY_GEO.KR[0] - 36) < 3 && Math.abs(COUNTRY_GEO.KR[1] - 128) < 3);
  assert.ok(COUNTRY_GEO.ID[1] > 100 && COUNTRY_GEO.ID[0] < 5);
});
test('반경 선택지에 5·10·20km 가 있고 기본은 5km', () => {
  for (const r of [5000, 10000, 20000]) assert.ok(RADII_M.includes(r));
  assert.equal(DEFAULT_RADIUS_M, 5000);
});
