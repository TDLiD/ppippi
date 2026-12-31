// v6.23.0 — 자동 회전 화면(덱)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nextIndex, fitZoom, DWELL_MS } from '../../src/js/ui/deck.js';
const rd = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

test('4초마다, 끝에서 처음으로 돌고 빈 화면은 건너뛴다', () => {
  assert.equal(DWELL_MS, 4000);
  assert.equal(nextIndex(0, 1, [1, 1, 1]), 1); assert.equal(nextIndex(2, 1, [1, 1, 1]), 0); assert.equal(nextIndex(0, -1, [1, 1, 1]), 2);
  assert.equal(nextIndex(0, 1, [1, 0, 1]), 2); assert.equal(nextIndex(0, 1, [1]), -1); assert.equal(nextIndex(0, 1, [1, 0, 0]), -1);
});
test('조금 넘칠 때만 줄이고, 글씨가 너무 작아지지 않게 88% 밑으로는 줄이지 않는다', () => {
  assert.equal(fitZoom(500, 600), 1); assert.equal(fitZoom(1000, 900), 0.9); assert.equal(fitZoom(1000, 700), 1); assert.equal(fitZoom(1000, 800, 0.78), 0.8);
});
test('두 페이지의 효과가 다르다', () => {
  assert.match(rd('src/js/ui/views/welcome.js'), /effect: 'stack'/); assert.match(rd('src/js/ui/views/dashboard.js'), /effect: 'mist'/);
  const css = rd('src/css/deck.css'); assert.match(css, /@keyframes dkStackIn/); assert.match(css, /@keyframes dkMistIn/); assert.doesNotMatch(css, /rotateX/);
});
test('빌드에 deck.css 가 들어가고 문구가 5개 언어에 있다', () => {
  assert.match(rd('scripts/build.mjs'), /'deck'\]/); assert.match(rd('index.html'), /css\/deck\.css/);
  for (const l of ['ko', 'en', 'id', 'ja', 'zh']) for (const k of ['deck.nav', 'deck.go', 'deck.pause', 'deck.play']) assert.ok(rd(`src/js/i18n/${l}.js`).includes(`"${k}"`), l + k);
});
