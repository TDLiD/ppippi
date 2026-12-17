import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const R = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
test('v6.14.6 라우터: 조각 못 받으면 재시도 → 1회 새로고침 → 안내 화면, mount 오류도 잡는다', () => {
  const s = R('src/js/core/router.js');
  assert.match(s, /reloadOnce/); assert.match(s, /router-reload/); assert.match(s, /mount failed/); assert.match(s, /addEventListener\('online'/);
});
test('v6.14.6 채팅: 큐가 막히지 않고 구독 재시도, 채팅 코드 미리 받기', () => {
  const c = R('src/js/ui/views/chat.js');
  assert.match(c, /const batch = queue; queue = \[\]/); assert.match(c, /subTry < 2/); assert.match(c, /addEventListener\('online', onOnline\)/);
  assert.match(R('src/js/main.js'), /\/chat\/:id/);
});
test('v6.14.6 맑은 날 해는 작다(54px)', () => {
  assert.match(R('src/css/components.css'), /\.wx-sun \{[^}]*width: 54px; height: 54px/);
});
