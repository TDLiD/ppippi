import './_ko.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanTrip, shouldAutoArrive, isLate, cleanTrusted, roundLoc } from '../../src/js/services/safety.js';
import { SAFETY } from '../../src/js/config/constants.js';

const now = Date.now();
test('약속 입력 검증', () => {
  assert.equal(cleanTrip({ place: ' ', at: now + 1000 }, now).key, 'sf.err.place');
  assert.equal(cleanTrip({ place: '카페', at: now - 5 * 3600000 }, now).key, 'sf.err.time');
  const r = cleanTrip({ place: ' 카페 ', at: now + 3600000, dest: { lat: 1, lng: 2 } }, now);
  assert.ok(r.ok); assert.equal(r.trip.place, '카페'); assert.deepEqual(r.trip.dest, { lat: 1, lng: 2 });
  assert.equal(cleanTrip({ place: 'x', at: now + 1000, dest: { lat: 'a' } }, now).trip.dest, undefined);
});
test('자동 도착: 반경 안 + 시간대 안 + 아직 도착 전일 때만', () => {
  const trip = { at: now + 1800000, dest: { lat: -6.2, lng: 106.8 }, arrived: 0, home: 0 };
  assert.ok(shouldAutoArrive(trip, { lat: -6.2005, lng: 106.8 }, now)); // ≈55m
  assert.ok(!shouldAutoArrive(trip, { lat: -6.21, lng: 106.8 }, now)); // ≈1.1km
  assert.ok(!shouldAutoArrive({ ...trip, arrived: 1 }, { lat: -6.2, lng: 106.8 }, now));
  assert.ok(!shouldAutoArrive({ ...trip, at: now + 5 * 3600000 }, { lat: -6.2, lng: 106.8 }, now)); // 너무 이름
  assert.ok(!shouldAutoArrive({ ...trip, dest: undefined }, { lat: -6.2, lng: 106.8 }, now));
  assert.ok(!shouldAutoArrive(trip, null, now));
});
test('귀가 지연 판단', () => {
  assert.ok(isLate({ at: now - SAFETY.LATE_MS - 1000, home: 0, late: 0 }, now));
  assert.ok(!isLate({ at: now - 1000, home: 0, late: 0 }, now));
  assert.ok(!isLate({ at: now - SAFETY.LATE_MS - 1000, home: 5, late: 0 }, now));
  assert.ok(!isLate({ at: now - SAFETY.LATE_MS - 1000, home: 0, late: 5 }, now)); // 한 번만
});
test('안전 연락처: 친구만, 중복 제거, 최대 3명', () => {
  assert.deepEqual(cleanTrusted(['a', 'a', 'x', 'b', 'c', 'd'], ['a', 'b', 'c', 'd']), ['a', 'b', 'c']);
  assert.deepEqual(cleanTrusted(['x'], ['a']), []);
});
test('SOS 위치는 소수 3자리(약 100m)로 뭉갠다', () => { assert.equal(roundLoc(-6.208812), -6.209); assert.equal(roundLoc(106.84561), 106.846); });
test('규칙: 알림은 친구에게만, 받는 사람만 읽고 지움, 종류 제한', () => {
  const R = JSON.parse(readFileSync(new URL('../../firebase/database.rules.json', import.meta.url), 'utf8')).rules.alerts.$to;
  assert.match(R['.read'], /auth\.uid === \$to/);
  assert.match(R.$id['.write'], /root\.child\('friends'\)\.child\(\$to\)\.child\(auth\.uid\)\.exists\(\)/);
  assert.match(R.$id['.write'], /newData\.child\('from'\)\.val\(\) === auth\.uid/);
  assert.match(R.$id.k['.validate'], /start.*arrive.*home.*late.*sos/);
});
