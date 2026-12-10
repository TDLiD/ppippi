// 실행: npm test  (또는 node --test tests/unit/)  — 외부 의존성 없음
import './_ko.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { encode, decodeBounds, decodeCenter, cellSizeDeg, precisionForRadius, coverPrefixes } from '../../src/js/utils/geohash.js';
import { haversine, formatDistance, formatAgo, pairId, displayOffsetM } from '../../src/js/utils/geo.js';
import { createStore } from '../../src/js/core/store.js';
import { VERSION } from '../../src/js/config/version.js';
import { RADII_M, GEO } from '../../src/js/config/constants.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

// 결정적 난수
function rng(seed) {
  let a = seed;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// 구면 위의 도착점 (출발점, 방위각, 거리m)
function destination(lat, lng, bearing, dist) {
  const R = 6371008.8, d = dist / R, br = (bearing * Math.PI) / 180, p1 = (lat * Math.PI) / 180, l1 = (lng * Math.PI) / 180;
  const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(br));
  const l2 = l1 + Math.atan2(Math.sin(br) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
  return { lat: (p2 * 180) / Math.PI, lng: ((((l2 * 180) / Math.PI + 540) % 360) - 180) };
}

test('geohash: 알려진 값과 일치', () => {
  assert.equal(encode(57.64911, 10.40744, 11), 'u4pruydqqvj'); // 위키피디아 예시
  assert.equal(encode(42.6, -5.6, 5), 'ezs42'); // 위키피디아 예시
});

test('geohash: encode → decode 왕복(격자 안에 원 좌표 포함)', () => {
  const r = rng(1);
  for (let i = 0; i < 2000; i++) {
    const lat = r() * 170 - 85, lng = r() * 360 - 180;
    const p = 1 + Math.floor(r() * 8);
    const b = decodeBounds(encode(lat, lng, p));
    assert.ok(lat >= b.latMin - 1e-9 && lat <= b.latMax + 1e-9, 'lat in bounds');
    assert.ok(lng >= b.lngMin - 1e-9 && lng <= b.lngMax + 1e-9, 'lng in bounds');
  }
});

test('geohash: cellSizeDeg 가 실제 디코딩 격자 크기와 일치', () => {
  for (let p = 1; p <= 8; p++) {
    const b = decodeBounds(encode(10.3, 20.7, p));
    const c = cellSizeDeg(p);
    assert.ok(Math.abs(b.latMax - b.latMin - c.lat) < 1e-9, `lat p${p}`);
    assert.ok(Math.abs(b.lngMax - b.lngMin - c.lng) < 1e-9, `lng p${p}`);
  }
});

test('geohash: 잘못된 문자 → 오류', () => {
  assert.throws(() => decodeBounds('aaaaaa'), /invalid geohash/); // 'a' 는 geohash 알파벳이 아님
});

test('coverPrefixes: 반경 안의 모든 점이 prefix 집합에 포함된다 (속성 테스트, 다양한 위도/반경)', () => {
  const r = rng(42);
  const places = [
    [-6.2088, 106.8456], [37.5665, 126.978], [64.1466, -21.9426], [-33.8688, 151.2093], [0.0, 0.0],
    [1.3521, 103.8198], [-54.8, -68.3], [35.0, 179.99], [35.0, -179.99], [69.65, 18.96],
  ];
  let checked = 0;
  for (const [clat, clng] of places) {
    for (const R of [...RADII_M, 500, 50000]) {
      const { prefixes, precision } = coverPrefixes(clat, clng, R);
      assert.ok(prefixes.length <= 9 && prefixes.length >= 1);
      for (let i = 0; i < 400; i++) {
        const d = Math.sqrt(r()) * R; // 면적 균등
        const pt = destination(clat, clng, r() * 360, d);
        const g6 = encode(pt.lat, pt.lng, GEO.STORE_PRECISION);
        assert.ok(prefixes.some((p) => g6.startsWith(p)), `miss @${clat},${clng} R=${R} p=${precision} d=${Math.round(d)}`);
        checked++;
      }
    }
  }
  assert.ok(checked > 10000);
});

test('precisionForRadius: 반경이 커질수록 precision 이 같거나 작아진다', () => {
  let prev = 99;
  for (const R of [500, 1000, 3000, 5000, 10000, 20000, 100000]) {
    const p = precisionForRadius(R, -6.2);
    assert.ok(p <= prev && p >= 1 && p <= GEO.STORE_PRECISION);
    prev = p;
  }
  assert.equal(precisionForRadius(1000, -6.2), 5); // 1km → p5(≈4.9km 격자)
});

test('coverPrefixes: 격자 경계/극/날짜변경선 근처에서도 예외 없이 동작', () => {
  for (const [la, ln] of [[89.99999, 0], [-89.99999, 0], [0, 179.9999], [0, -179.9999], [0, 180], [90, 180]]) {
    const { prefixes } = coverPrefixes(la, ln, 5000);
    assert.ok(prefixes.length >= 1);
    for (const p of prefixes) assert.doesNotThrow(() => decodeBounds(p));
  }
});

test('haversine / 표시 포맷', () => {
  assert.ok(Math.abs(haversine(0, 0, 1, 0) - 111195) < 200); // 위도 1° ≈ 111.2km
  assert.equal(haversine(10, 10, 10, 10), 0);
  assert.equal(formatDistance(300), '1km 이내');
  assert.equal(formatDistance(2400), '약 2km');
  assert.equal(formatDistance(1200), '약 1km');
  const now = 1_000_000;
  assert.equal(formatAgo(now - 5_000, now), '방금');
  assert.equal(formatAgo(now - 5 * 60_000, now), '5분 전');
});

test('pairId: 순서와 무관하게 동일', () => {
  assert.equal(pairId('b', 'a'), pairId('a', 'b'));
  assert.equal(pairId('a', 'b'), 'a_b');
});

test('displayOffsetM: 결정적이며 ±250m 이내', () => {
  const a = displayOffsetM('user-1'), b = displayOffsetM('user-1');
  assert.deepEqual(a, b);
  assert.ok(Math.hypot(a.dx, a.dy) <= 250);
});

test('store: 같은 틱의 여러 set 은 구독자 1회 호출, 관심 키만 통지', async () => {
  const s = createStore({ a: 1, b: 1 });
  let callsA = 0, callsB = 0;
  s.subscribe(['a'], () => callsA++);
  s.subscribe(['b'], () => callsB++);
  s.set({ a: 2 }); s.set({ a: 3 }); s.set({ a: 3 }); // 마지막은 변화 없음
  await Promise.resolve();
  assert.equal(callsA, 1);
  assert.equal(callsB, 0);
  assert.equal(s.get().a, 3);
  const before = s.get();
  s.set({ a: 3 });
  assert.equal(s.get(), before, '변화 없으면 상태 객체 유지');
});

test('버전: version.js / index.html / package.json / ?v= 캐시버스터가 모두 일치', () => {
  const html = read('index.html');
  assert.ok(!html.includes('id="app-version"'), 'v5.6.12: 상단바에는 버전을 두지 않는다(하단 푸터에만 표시)');
  assert.match(html, /id="app-quote"/);
  for (const m of html.matchAll(/\?v=([0-9A-Za-z.\-]+)"/g)) assert.equal(m[1], VERSION);
  assert.equal(JSON.parse(read('package.json')).version, VERSION);
});

test('Rules JSON 이 유효하고 핵심 노드를 포함', () => {
  const rules = JSON.parse(read('firebase/database.rules.json')).rules;
  for (const k of ['users', 'locations', 'waves', 'blocks', 'chats', 'messages', 'userChats', 'reports']) assert.ok(rules[k], k);
  assert.deepEqual(rules.locations['.indexOn'], ['g', 'cc', 't']); // v5.0.0: 관리자 센터가 t 로 정렬 조회
  assert.deepEqual(rules.online['.indexOn'], ['cc', 't']);
  assert.equal(rules['.read'], false);
  assert.equal(rules['.write'], false);
});

test('인사 재전송 간격: constants 와 Rules(600000ms) 일치', async () => {
  const { LIMITS } = await import('../../src/js/config/constants.js');
  assert.match(read('firebase/database.rules.json'), new RegExp(`> ${LIMITS.WAVE_COOLDOWN_MS}`));
});
