// v6.22.0 — 탭 경계에서 고개 내미는 아바타
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PEEKS, MOVES, pickNext, peekMode, peekSize, peekBox } from '../../src/js/ui/peek.js';
const at = (p) => new URL(`../../${p}`, import.meta.url);

test('무작위로 고르되 바로 앞의 아바타는 다시 나오지 않고, 모두 나올 수 있다', () => {
  const seen = new Set(); let last = -1;
  for (let i = 0; i < 600; i++) { const n = pickNext(6, last); assert.notEqual(n, last); assert.ok(n >= 0 && n < 6); seen.add(n); last = n; }
  assert.equal(seen.size, 6); assert.equal(pickNext(1, 0), 0); assert.equal(pickNext(6, 5, () => 0.9999), 4);
});
test('탭 창 모양에 따라 나오는 방향: 세로 탭은 옆, 가로 탭은 위', () => {
  assert.equal(peekMode({ width: 232, height: 800 }), 'side'); assert.equal(peekMode({ width: 390, height: 62 }), 'up');
});
test('위치: 경계선에 붙고 화면 밖으로 나가지 않는다', () => {
  const bar = { left: 0, top: 56, right: 232, bottom: 850, width: 232, height: 794 }; const view = { left: 232, top: 56, right: 1717, bottom: 850, width: 1485, height: 794 };
  const s = peekBox('side', 132, bar, { left: 12, top: 72, width: 208, height: 56 }, view); assert.equal(s.left, 232); assert.ok(s.top >= 56);
  const r = peekBox('right', 132, bar, { left: 12, top: 130, width: 208, height: 56 }, view); assert.equal(r.left + 132, 1717);
  const pv = { left: 0, top: 52, right: 390, bottom: 782, width: 390, height: 730 }; const u = peekBox('up', 92, { top: 782 }, { left: 0, width: 65 }, pv); assert.equal(u.top + 92, 782); assert.ok(u.left >= 0);
  assert.ok(peekSize(844, 390, 'up') <= 78);
});
test('그림 6장이 있고 가볍다(장당 30KB 이하), 움직임마다 CSS 가 있고 무한 반복이 아니다', () => {
  for (const p of PEEKS) { const f = readFileSync(at(`assets/img/peek/${p}.webp`)); assert.ok(f.length < 30000); assert.ok(f.includes('ALPH') || f.subarray(12, 16).toString() === 'VP8L', p); }
  const css = readFileSync(at('src/css/components.css'), 'utf8'); for (const m of MOVES) assert.match(css, new RegExp(`data-move='${m}'\\] \\{ animation: (?!.*infinite)`)); assert.match(css, /\.peek \{[^}]*pointer-events: none/);
});
