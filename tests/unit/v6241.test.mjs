// v6.24.1 — 휴대폰·태블릿: 손가락대로 스크롤, 터치 뒤 5초는 자동 전환 없음
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nextAutoAt, TOUCH_HOLD_MS } from '../../src/js/ui/deck.js';
const rd = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

test('화면이 뜬 뒤 4초, 마지막 조작 뒤 5초가 모두 지나야 넘어간다', () => {
  assert.equal(TOUCH_HOLD_MS, 5000);
  assert.equal(nextAutoAt(10000, 0), 14000); assert.equal(nextAutoAt(10000, 13900), 18900); assert.equal(nextAutoAt(10000, 9500), 14500);
});
test('사용자가 움직이면 보통 스크롤: 휠을 가로채지 않고, 밀어서 화면 넘기기가 없다', () => {
  const js = rd('src/js/ui/deck.js'); assert.match(js, /'wheel', onWheel, \{ passive: true \}/); assert.doesNotMatch(js, /changedTouches/); assert.match(js, /'touchcancel'/);
  assert.match(rd('src/css/deck.css'), /\.deck\.flow > \.deck-scroll \{[^}]*overflow-y: auto/);
});
