// v6.15.2 — 대시보드 히어로: 매일 바뀌는 무료 배경 사진
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const rd = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const dash = rd('src/js/ui/views/dashboard.js');
const css = rd('src/css/dashboard.css');
test('날짜 seed URL: 같은 날 같고 다음 날 다르다', () => {
  const m = dash.match(/export const dailyBgUrl = [\s\S]*?\n\};/)[0].replace('export const', 'const') + '\nreturn dailyBgUrl;';
  const f = new Function(m)();
  const a = f(new Date(2026, 11, 19, 8)), b = f(new Date(2026, 11, 19, 23)), c = f(new Date(2026, 11, 20, 1));
  assert.equal(a, b); assert.notEqual(a, c);
  assert.match(a, /^https:\/\/picsum\.photos\/seed\/ppippi-2026-12-19\/1200\/600\.webp$/);
});
test('실패·데이터 절약 대비 + 가독성 + 출처 표기', () => {
  assert.match(dash, /saveData/); assert.match(dash, /addEventListener\('error', \(\) => bgImg\.remove\(\)\)/);
  assert.match(dash, /dh-credit/); assert.match(css, /\.dh-scrim/); assert.match(css, /\.dh-bg\.on \{ opacity: 0\.55/);
});
