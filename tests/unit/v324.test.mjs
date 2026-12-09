import './_ko.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { orbitPose } from '../../src/js/ui/components/promo-orbit.js';
import { PROMO_ART } from '../../src/js/ui/promo-art.js';

test('궤도: 정면(0rad)은 가장 크고 선명, 뒷면(π)은 작고 어둡다', () => {
  const f = orbitPose(0, 300, 20); const b = orbitPose(Math.PI, 300, 20);
  assert.equal(f.scale, 1); assert.equal(f.x, 0); assert.ok(f.z > b.z); assert.ok(f.opacity > b.opacity); assert.ok(b.scale < 0.65);
  assert.ok(f.y > b.y); // 뒤쪽 카드가 위로(원근)
});
test('궤도: 좌우 끝은 rx 만큼 벌어지고, 한 바퀴 뒤엔 제자리', () => {
  assert.ok(Math.abs(orbitPose(Math.PI / 2, 300, 20).x - 300) < 1e-9);
  const a = orbitPose(0.7, 300, 20); const c = orbitPose(0.7 + 2 * Math.PI, 300, 20);
  assert.ok(Math.abs(a.x - c.x) < 1e-6 && Math.abs(a.scale - c.scale) < 1e-9);
});
test('홍보 일러스트 6장: 유효한 SVG, 글자 없음, id 충돌 없음', () => {
  const ids = new Set();
  for (const [k, svg] of Object.entries(PROMO_ART)) {
    assert.match(svg, /^<svg[\s\S]*<\/svg>$/, k); assert.ok(!/<text/.test(svg), `${k} 에 <text> 가 있음(문구는 i18n)`);
    for (const m of svg.matchAll(/ id="([^"]+)"/g)) { assert.ok(!ids.has(m[1]), `id 중복 ${m[1]}`); ids.add(m[1]); }
  }
  assert.equal(Object.keys(PROMO_ART).length, 6);
});
test('i18n: 홍보 카드 문구와 내 정보 칩 문구가 4개 언어에 있다', () => {
  const keys = ['promo.title', ...['hero', 'grid', 'chat', 'street', 'events', 'safety', 'voice', 'daily'].flatMap((i) => [`promo.${i}.t`, `promo.${i}.d`]), 'me.guest', 'me.member', 'me.go'];
  for (const l of ['ko', 'en', 'id', 'ja', 'zh']) { const s = readFileSync(new URL(`../../src/js/i18n/${l}.js`, import.meta.url), 'utf8'); for (const k of keys) assert.ok(s.includes(`"${k}"`), `${l} ${k}`); }
});
