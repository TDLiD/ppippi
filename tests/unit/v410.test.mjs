import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { apply, graph } from '../../scripts/gen-preload.mjs';

test('index.html 의 modulepreload 목록이 모듈 그래프와 일치(node scripts/gen-preload.mjs)', () => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  assert.equal(html, apply(html));
});
test('초기 경로의 핵심 모듈이 사전 로딩 대상에 포함', () => {
  const g = graph();
  for (const f of ['src/js/core/app.js', 'src/js/services/backend/firebase.js']) assert.ok(g.includes(f), f);
  assert.ok(!g.includes('src/js/ui/views/welcome.js') && !g.includes('src/js/i18n/ko.js'), 'v5.9.1: 환영 화면·ko 사전은 공통 사전 로딩에서 제외');
  assert.ok(!g.includes('src/js/ui/debug.js'));
});
import { welcomeGraph, routeGraphs } from '../../scripts/gen-preload.mjs';
test('v5.9.1: 환영 화면 전용 모듈과 라우트별 모듈이 따로 계산되고 공통과 겹치지 않는다', () => {
  const core = new Set(graph()); const w = welcomeGraph(); const r = routeGraphs();
  assert.ok(w.includes('src/js/ui/views/welcome.js') && w.includes('src/js/ui/components/globe.js'));
  for (const f of w) assert.ok(!core.has(f), f);
  for (const k of ['/dashboard', '/nearby', '/map', '/inbox', '/profile', '/chat', '/privacy']) assert.ok(r[k]?.length, k);
  assert.ok(r['/dashboard'].includes('src/js/ui/views/dashboard.js') && !r['/dashboard'].some((f) => core.has(f)));
  assert.ok(!('/welcome' in r) && !Object.keys(r).some((k) => k.includes(':')));
});
