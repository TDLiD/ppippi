// v6.24.0 — 첫 화면 네온 수평선 전환, 안개 속에서 나타나는 지도
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { openDelay, MIN_SHOW_MS, MAX_WAIT_MS } from '../../src/js/ui/map-fog.js';
const u = (p) => new URL(`../../${p}`, import.meta.url); const rd = (p) => readFileSync(u(p), 'utf8');

test('안개는 최소 시간은 보이고, 지도가 늦어도 최대 시간에는 걷힌다', () => {
  assert.equal(openDelay(0, true), MIN_SHOW_MS); assert.equal(openDelay(5000, true), 0);
  assert.equal(openDelay(0, false), MAX_WAIT_MS); assert.equal(openDelay(9999, false), 0);
});
test('안개는 지도 누르기를 막지 않고, 지도를 못 불러오면 치운다', () => {
  assert.match(rd('src/css/deck.css'), /\.map-fog \{[^}]*pointer-events: none/);
  const m = rd('src/js/ui/views/map.js'); assert.match(m, /catch \{\s*fog\.destroy\(\)/); assert.match(m, /dead = true;\s*fog\.destroy\(\)/);
  assert.ok(statSync(u('assets/img/fog.webp')).size < 100000); // 파일을 옮기는 과정에서 출처 표시(C2PA) 정보가 붙어 몇 KB 늘 수 있다
});
test('네온 전환: 두 화면이 선을 경계로 나뉘어 옅어지지 않는다', () => {
  const css = rd('src/css/deck.css'); const kf = css.match(/@keyframes dkWipe\w+ \{[^\n]*/g); assert.equal(kf.length, 4); kf.forEach((k) => assert.doesNotMatch(k, /opacity/));
});
