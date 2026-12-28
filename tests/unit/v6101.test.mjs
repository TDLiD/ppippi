import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const rd = (f) => fs.readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');

test('메인 화면 격자: 쓰는 영역 이름이 모두 정의돼 있고 옛 이름(pager)을 쓰지 않는다', () => {
  const css = rd('src/css/landing.css');
  const areas = new Set(); for (const m of css.matchAll(/grid-template-areas:\s*([^;}]+)[;}]/g)) for (const n of m[1].matchAll(/[a-z0-9]+(?=['\s])/g)) if (n[0] !== 'a') areas.add(n[0]);
  for (const need of ['hero', 'globe', 'pgcard', 'panel', 'steps']) assert.ok(areas.has(need), `grid area ${need}`);
  assert.ok(!/'pager'/.test(css), "'pager' 영역 이름은 pgcard 로 바뀜");
  for (const m of css.matchAll(/\.welcome \.(?:pg-card|hero|panel|globe-fig|promo|features|fbar|pstreet) ?\{[^}]*grid-area:\s*([a-z0-9]+)/g)) assert.ok(areas.has(m[1]), `grid-area ${m[1]} 가 어떤 template 에도 없음`);
});
test('로그인 상태는 왼쪽 메뉴 폭만큼 3단 기준을 더 넓게(has-nav) 잡는다', () => {
  const js = rd('src/js/ui/views/welcome.js'); const css = rd('src/css/landing.css');
  assert.ok(js.includes("classList.add('has-nav')"));
  assert.ok(css.includes('@media (min-width: 1180px)') && css.includes('@media (min-width: 1400px)') && css.includes('.page.welcome.has-nav'));
  assert.ok(!css.includes('{P}') && !css.includes('{BP}'), '템플릿 자리표시자가 남아 있음');
});
test('삐삐 카드의 새 문구가 5개 언어에 있다', () => {
  for (const l of ['ko', 'en', 'id', 'ja', 'zh']) { const s = rd(`src/js/i18n/${l}.js`); for (const k of ['wel.pgTitle', 'wel.pgSubOff', 'wel.pgSubOn', 'wel.stOnline', 'wel.stNear', 'wel.stUnit']) assert.ok(s.includes(`"${k}"`), `${l}:${k}`); }
});
