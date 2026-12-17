import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findBad } from '../../src/js/services/profanity.js';
const R = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
test('v6.14.8 비속어 필터: lookbehind 미지원 환경 대비(지원 확인 후 사용, 없으면 \\b)', () => {
  const s = R('src/js/services/profanity.js');
  assert.match(s, /const NB = /); assert.doesNotMatch(s, /`\(\?<!\[a-z\]\)\$\{chars/);
  assert.deepEqual(findBad('hello friend'), []); assert.ok(findBad('fuck you').length > 0);
});
test('v6.14.8 시작 감시 + 라우터 준비 대기 한도', () => {
  const h = R('index.html'); assert.match(h, /ppippi\.bootRecover/); assert.match(h, /boot-reload/);
  assert.match(R('src/js/main.js'), /__ppippiBoot = 1/);
  assert.match(R('src/js/core/router.js'), /sleep\(20000\)/);
});
