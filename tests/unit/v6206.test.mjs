// v6.20.6 — 메인 하단 발견·연결·대화·만남 4단계 3D 카드
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const rd = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const js = rd('src/js/ui/views/welcome.js'); const css = rd('src/css/landing.css');

test('welcome 은 4단계 섹션을 만들고 옛 홍보 영역(features/fbar/pstreet/promo)은 없다', () => {
  assert.match(js, /class: 'steps'/);
  assert.match(js, /stepsEl\);/);
  for (const k of ["class: 'features'", "class: 'fbar'", "class: 'pstreet'", "class: 'promo'"]) assert.ok(!js.includes(k), k);
});
test('grid 에 steps 영역이 있고 3단 반응형(1열·2×2·4열)이 있다', () => {
  assert.match(css, /grid-template-areas: 'hero' 'globe' 'pgcard' 'panel' 'steps'/);
  assert.match(css, /@media \(min-width: 640px\) \{\s*\.step-row \{ grid-template-columns: repeat\(2/);
  assert.match(css, /@media \(min-width: 1100px\) \{\s*\.step-row \{ grid-template-columns: minmax\(0, 1fr\) auto/);
});
test('3D 효과(perspective·preserve-3d·rotateY)와 reduced-motion/lite 대응', () => {
  assert.match(css, /\.step \{ perspective:/); assert.match(css, /preserve-3d/); assert.match(css, /@keyframes stepFloat/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{\s*\.step-in/); assert.match(css, /html\.lite \.step-in/);
});
test('i18n 5개 언어에 stp.* 키가 모두 있다', () => {
  for (const lg of ['ko', 'en', 'id', 'ja', 'zh']) { const s = rd(`src/js/i18n/${lg}.js`); for (const k of ['stp.h', 'stp.t1', 'stp.t4', 'stp.d1', 'stp.d4', 'stp.a1', 'stp.a4']) assert.ok(s.includes(`"${k}"`), `${lg} ${k}`); }
});
test('그림 id 는 stp- 접두어(다른 SVG 와 충돌 없음), 비밀값 없음', () => {
  const a = rd('src/js/ui/steps-art.js'); assert.ok(!/id=\\"(?!stp-)/.test(a)); assert.ok(!/app_?secret/i.test(js));
});
