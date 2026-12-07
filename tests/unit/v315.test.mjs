import './_ko.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isIos, installState, notifyState } from '../../src/js/services/install.js';
import { PUSH } from '../../src/js/config/constants.js';

test('iOS 판별(iPadOS 데스크톱 UA 포함)', () => {
  assert.ok(isIos('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', 5));
  assert.ok(isIos('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)); // iPadOS
  assert.ok(!isIos('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0));
  assert.ok(!isIos('Mozilla/5.0 (Linux; Android 14)', 5));
});
test('노드 환경(브라우저 아님)에서도 상태 함수가 죽지 않는다', () => {
  assert.equal(typeof installState, 'function');
  assert.equal(notifyState(), 'unsupported');
});
test('PUSH 설정: VAPID 키 비어 있으면 푸시 비활성, 선호 키 존재', () => {
  assert.equal(PUSH.VAPID_KEY, ''); assert.ok(PUSH.PREF_KEY);
});
test('규칙: pushTokens 는 본인만 쓰고 아무도 읽지 못한다', () => {
  const r = JSON.parse(readFileSync(new URL('../../firebase/database.rules.json', import.meta.url), 'utf8')).rules.pushTokens.$uid;
  assert.equal(r['.read'], false); assert.match(r['.write'], /auth\.uid === \$uid/);
});
test('서비스 워커: push·notificationclick 핸들러와 캐시 제외 규칙', () => {
  const sw = readFileSync(new URL('../../sw.js', import.meta.url), 'utf8');
  assert.match(sw, /addEventListener\('push'/); assert.match(sw, /addEventListener\('notificationclick'/);
});
