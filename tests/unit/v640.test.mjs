import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveGlobeTarget, buildTour, distKm, CITIES } from '../../src/js/utils/globe-target.js';
import { COUNTRY_CODES } from '../../src/js/config/constants.js';

test('지구본 시작 지점: 위치 > 프로필 국가 > 추정 국가 > 앱 언어 > 기본', () => {
  assert.equal(resolveGlobeTarget({ me: { lat: -6.2031, lng: 106.8222 }, cc: 'KR' }).source, 'gps'); // 감지된 위치가 프로필보다 우선
  assert.equal(resolveGlobeTarget({ cc: 'ID', tzCc: 'KR' }).stop.en, 'Jakarta');
  assert.equal(resolveGlobeTarget({ tzCc: 'JP', lang: 'ko' }).stop.en, 'Tokyo'); // 시간대가 앱 언어보다 우선
  assert.equal(resolveGlobeTarget({ lang: 'id', navCc: 'US' }).stop.en, 'Jakarta'); // 직접 고른 앱 언어가 브라우저 언어 지역(en-US)보다 우선
  assert.equal(resolveGlobeTarget({ lang: 'ko', navCc: 'US' }).mode, 'korea');
  assert.equal(resolveGlobeTarget({ lang: 'en', navCc: 'GB' }).stop.en, 'London');
  assert.equal(resolveGlobeTarget({ lang: 'en' }).source, 'default');
  assert.equal(resolveGlobeTarget({ cc: 'ZZ', lang: 'en' }).source, 'default'); // 모르는 코드는 무시
});
test('지구본: 한국이면 기존 한반도 연출, 그 밖의 나라는 세계 순회', () => {
  assert.equal(resolveGlobeTarget({ cc: 'KR' }).mode, 'korea');
  assert.equal(resolveGlobeTarget({ me: { lat: 35.18, lng: 129.07 } }).mode, 'korea'); // 부산 좌표
  assert.equal(resolveGlobeTarget({ cc: 'US' }).mode, 'world');
  assert.equal(resolveGlobeTarget({ me: { lat: 35.68, lng: 139.69 } }).mode, 'world'); // 도쿄 좌표는 한국이 아님
});
test('위치 좌표는 약 10km 단위로 뭉개고 가까운 도시 코드만 덧붙인다', () => {
  const r = resolveGlobeTarget({ me: { lat: -6.20314, lng: 106.82227 } });
  assert.deepEqual([r.stop.lat, r.stop.lon, r.stop.here, r.stop.cc], [-6.2, 106.8, true, 'ID']);
  assert.equal(resolveGlobeTarget({ me: { lat: -50, lng: -120 } }).stop.cc, ''); // 근처에 대표 도시가 없으면 빈 값
  assert.equal(resolveGlobeTarget({ me: { lat: NaN, lng: 1 }, cc: 'DE' }).stop.en, 'Berlin'); // 잘못된 좌표는 건너뜀
});
test('순회 목록: 시작 지점이 첫 번째이고 서로 1200km 이상 떨어진 최대 6곳', () => {
  for (const cc of ['ID', 'US', 'GB', 'AU', 'BR']) {
    const first = resolveGlobeTarget({ cc }).stop, tour = buildTour(first);
    assert.equal(tour[0], first); assert.ok(tour.length >= 5 && tour.length <= 6, `${cc} ${tour.length}`);
    for (let i = 0; i < tour.length; i++) for (let j = i + 1; j < tour.length; j++) assert.ok(distKm([tour[i].lat, tour[i].lon], [tour[j].lat, tour[j].lon]) > 1200, `${cc} ${i}-${j}`);
  }
});
test('도시 표: 모두 유효한 국가 코드와 좌표', () => {
  const ok = new Set(COUNTRY_CODES);
  for (const [cc, c] of Object.entries(CITIES)) { assert.ok(ok.has(cc), cc); assert.ok(Math.abs(c[0]) <= 90 && Math.abs(c[1]) <= 180, cc); assert.ok(c[2] && c[3], cc); }
});

// ── v6.18.2: 지역 확대 지도 ──
import { readFileSync } from 'node:fs';
import { parseLand, clipRect, buildRegion, pinsFor, zoomable, CITY_DB } from '../../src/js/utils/region-map.js';
const LAND = parseLand(readFileSync(new URL('../../assets/data/land-50m.txt', import.meta.url), 'utf8'));
test('해안선 데이터: 고리 1000개 이상, 모든 좌표가 유효 범위', () => {
  assert.ok(LAND.length > 1000);
  for (const r of LAND) for (const [x, y] of r) { assert.ok(x >= -180.5 && x <= 180.5 && y >= -90 && y <= 90); }
});
test('clipRect: 사각형 밖은 잘리고 안쪽은 유지', () => {
  const sq = [[0, 0], [10, 0], [10, 10], [0, 10]];
  const c = clipRect(sq, 5, 5, 20, 20);
  const xs = c.map((p) => p[0]), ys = c.map((p) => p[1]);
  assert.deepEqual([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], [5, 10, 5, 10]);
  assert.equal(clipRect(sq, 20, 20, 30, 30).length, 0);
});
test('buildRegion: 자카르타·뉴욕은 육지 점이 충분, 바다 한가운데는 null', () => {
  for (const [la, lo] of [[-6.2, 106.85], [40.7, -74.0], [51.5, -0.13]]) { const r = buildRegion(LAND, la, lo); assert.ok(r && r.dots.length > 3000 && r.rings.length > 0, `${la},${lo}`); }
  assert.equal(buildRegion(LAND, -30, -120), null);
});
test('pinsFor: 첫 핀은 내 위치, 주변 도시는 보이는 범위 안·서로 55km 이상', () => {
  const pins = pinsFor({ lat: -6.2, lon: 106.85, ko: '여기', en: 'here' });
  assert.deepEqual(pins[0].slice(0, 5), [-6.2, 106.85, 1, '여기', 'here']);
  assert.ok(pins.length >= 4 && pins.length <= 40);
  for (const p of pins.slice(1)) assert.ok(Math.abs(p[0] + 6.2) <= 2.8 && Math.abs(p[1] - 106.85) <= 3.1);
  assert.ok(CITY_DB.length > 200);
});
test('zoomable: 극지·날짜변경선 근처는 확대하지 않음', () => {
  assert.ok(zoomable(-6.2, 106.8)); assert.ok(!zoomable(70, 20)); assert.ok(!zoomable(-18, 178.4)); assert.ok(!zoomable(-36.8, 174.7));
});
