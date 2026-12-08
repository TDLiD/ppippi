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
  for (const f of ['src/js/core/app.js', 'src/js/ui/views/welcome.js', 'src/js/services/backend/firebase.js', 'src/js/i18n/ko.js']) assert.ok(g.includes(f), f);
  assert.ok(!g.includes('src/js/ui/debug.js'));
});
