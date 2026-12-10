import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const notify = readFileSync(new URL('../../src/js/ui/notify.js', import.meta.url), 'utf8');
test('v5.9.7 알림 팝업: 이중 초기화 방지 + 같은 사람 팝업 1장', () => {
  assert.match(notify, /disposePrev/);
  assert.match(notify, /querySelectorAll\('#pop-host'\)/);
  assert.match(notify, /dataset\.who/);
});
test('v5.9.7 국기 폰트: 파일·@font-face·Windows 클래스', () => {
  assert.ok(existsSync(new URL('../../assets/fonts/TwemojiCountryFlags.woff2', import.meta.url)));
  assert.ok(existsSync(new URL('../../assets/fonts/TwemojiCountryFlags.LICENSE.md', import.meta.url)));
  const css = readFileSync(new URL('../../src/css/tokens.css', import.meta.url), 'utf8');
  assert.match(css, /unicode-range:\s*U\+1F1E6-1F1FF/);
  assert.match(css, /html\.flagfont/);
  assert.match(readFileSync(new URL('../../index.html', import.meta.url), 'utf8'), /classList\.add\('flagfont'\)/);
});
test('v5.9.8 이미 대화방 있는 상대의 인사 수락은 방을 다시 만들지 않는다', () => {
  const app = readFileSync(new URL('../../src/js/core/app.js', import.meta.url), 'utf8');
  assert.match(app, /s\.chats\.find\(\(c\) => c\.w === w\.from && !c\.g\)/);
});
test('v5.9.9 사람 카드: 공통 관심사 우선·3개+N', () => {
  const pc = readFileSync(new URL('../../src/js/ui/components/person-card.js', import.meta.url), 'utf8');
  assert.match(pc, /tag-common/); assert.match(pc, /slice\(0, 3\)/); assert.match(pc, /tag-more/);
});
