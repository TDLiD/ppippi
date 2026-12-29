// v6.21.0 — 첫 화면 부하·발견 나눠 그리기·정기 모임·대비/글자 크기
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { frameGap } from '../../src/js/ui/components/globe.js';
import { nextWeek } from '../../src/js/services/events.js';
const rd = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

test('지구본 간격: 30fps 상한, 느리면 15fps 까지', () => {
  assert.equal(frameGap(2), 31); assert.equal(frameGap(15), 45); assert.equal(frameGap(100), 66); assert.equal(frameGap(2, true), 42);
});
test('정기 모임: 7일 뒤 같은 시각, 2주를 넘으면 null', () => {
  const now = new Date(2026, 11, 29, 9, 0).getTime(); const at = new Date(2027, 0, 2, 15, 0).getTime();
  const n = nextWeek({ t: 'a', at }, now); const d = new Date(n.at);
  assert.equal(d.getDate(), 9); assert.equal(d.getHours(), 15); assert.equal(n.t, 'a');
  assert.equal(nextWeek({ at: now + 8 * 86400000 }, now), null); assert.equal(nextWeek({ at: NaN }, now), null);
});
test('카드 그림 속 움직임은 무한 반복이 아니다(차례가 된 카드만)', () => {
  const css = rd('src/css/landing.css');
  assert.ok(!/\.steps\.is-in \.s-/.test(css)); assert.match(css, /\.step\.act \.s-fl/);
  for (const l of css.split('\n').filter((x) => x.startsWith('.step.act .s-'))) assert.ok(!l.includes('infinite'), l);
});
test('흰 글자 단추 색은 대비 4.5:1 이상', () => {
  const css = rd('src/css/tokens.css'); const root = css.slice(0, css.indexOf('@media'));
  const lum = (h) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const cols = [root.match(/--brand-fill: (#\w{6})/)[1], root.match(/--brand: (#\w{6})/)[1], ...root.match(/--grad: .*/)[0].match(/#\w{6}/g)];
  for (const c of cols) assert.ok(1.05 / (lum(c) + 0.05) >= 4.5, `${c} ${(1.05 / (lum(c) + 0.05)).toFixed(2)}`);
});
test('사용자 화면 CSS 에 12px 미만 글자가 없다(관리자·인증 표시·DEMO 제외)', () => {
  for (const f of readdirSync(new URL('../../src/css/', import.meta.url)).filter((x) => x !== 'admin.css')) for (const l of rd(`src/css/${f}`).split('\n')) if (!/vbadge|pill-demo/.test(l)) assert.ok(!/font-size: *(clamp\()?(8|9|10|11)(\.\d+)?px/.test(l), `${f}: ${l.slice(0, 80)}`);
});
test('푸시 링크는 실제 있는 화면으로 간다', () => { const s = rd('functions/scripts/push-worker.js'); assert.ok(!s.includes('#/chats')); assert.match(rd('src/js/main.js'), /inbox/); });
