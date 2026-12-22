// v6.16.0 — 내 정보 고정 막대(명함+탭) · 삐삐 사진 + 화면 숫자 타이핑 + 좌우 흔들림
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
const rd = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const profile = rd('src/js/ui/views/profile.js'), welcome = rd('src/js/ui/views/welcome.js');
const comp = rd('src/css/components.css'), land = rd('src/css/landing.css');
test('내 정보: 명함+탭이 한 덩어리(.prof-dock)이고 sticky', () => {
  assert.match(profile, /const profDock = h\('div', \{ class: 'prof-dock' \}/);
  assert.match(profile, /profDock,\n/);
  assert.doesNotMatch(profile, /pageHero\('profile'\)/);
  assert.match(comp, /\.prof-dock \{ position: sticky; top: 0;/);
});
test('삐삐: 사진 파일 + 오버레이 + 타이핑 + 정리(unmount)', () => {
  assert.ok(existsSync(new URL('../../assets/img/pager-photo.webp', import.meta.url)));
  assert.ok(statSync(new URL('../../assets/img/pager-photo.webp', import.meta.url)).size < 80_000);
  assert.match(welcome, /pager-photo\.webp/); assert.match(welcome, /PG_MSG/); assert.match(welcome, /unPgType\?\.\(\)/);
  assert.match(welcome, /prefers-reduced-motion/);
  assert.doesNotMatch(welcome, /MOTOROLA|Motorola/i);
});
test('삐삐 CSS: 좌우 흔들림, 모션 줄이기면 멈춤', () => {
  assert.match(land, /@keyframes pagerSway/); assert.match(land, /pager \{ animation: none; \}/);
});
