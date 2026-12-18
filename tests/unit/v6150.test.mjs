// v6.15.0 — 휴대폰 화면 압축: 내 정보 상단 탭 · 대시보드 접기 · 홈 화면 정리
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const rd = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const profile = rd('src/js/ui/views/profile.js');
const dash = rd('src/js/ui/views/dashboard.js');
const comp = rd('src/css/components.css');
const dcss = rd('src/css/dashboard.css');
const lcss = rd('src/css/landing.css');

test('내 정보: 패널마다 탭 그룹이 있고 탭 4개가 있다', () => {
  for (const k of ['me', 'safe', 'set', 'act']) assert.ok(profile.includes(`ptab: '${k}'`), `그룹 ${k}`);
  for (const k of ['prof.tabMe', 'prof.tabSafe', 'prof.tabSet', 'prof.tabAct']) assert.ok(profile.includes(k), k);
  assert.match(profile, /sessionStorage\.setItem\('ppippi\.ptab'/);
  const bad = profile.split('\n').filter((l) => /class: 'panel[ '"]/.test(l) && !/ptab/.test(l));
  assert.deepEqual(bad, [], `그룹 없는 패널: ${bad.join(' | ')}`);
});
test('내 정보 탭 CSS: 모든 화면 폭에서 켜짐, 4그룹 모두 숨김 규칙', () => {
  assert.match(comp, /\.ptabs \{ display: flex;/);
  assert.doesNotMatch(comp, /\.ptabs \{ display: none; \}/);
  for (const k of ['me', 'safe', 'set', 'act']) assert.ok(comp.includes(`data-ptab-active='${k}'] .panel[data-ptab]:not([data-ptab='${k}'])`), k);
});
test('탭 이름이 5개 언어에 모두 있다', () => {
  for (const lg of ['ko', 'en', 'id', 'ja', 'zh']) { const s = rd(`src/js/i18n/${lg}.js`); for (const k of ['prof.tabMe', 'prof.tabSafe', 'prof.tabSet', 'prof.tabAct']) assert.ok(s.includes(`"${k}"`), `${lg} ${k}`); }
});
test('대시보드: 폰에서 활동·안전·프로필 카드를 접고 키보드로도 연다', () => {
  assert.match(dash, /foldCards = \[actCard, safeCard, profCard\]/);
  assert.match(dash, /aria-expanded/);
  assert.match(dash, /mqPhone\.removeEventListener/);
  assert.match(dcss, /\.dash-trio > \.dash-card:not\(\.open\) > :not\(h2\) \{ display: none; \}/);
});
test('홈 화면: 폰에서 갤러리 숨김 · 기능 바 5칸 격자', () => {
  assert.match(lcss, /\.page\.welcome \.promo \{ display: none; \}/);
  assert.match(lcss, /\.page\.welcome \.fbar \{ display: grid; grid-template-columns: repeat\(5, minmax\(0, 1fr\)\)/);
});
