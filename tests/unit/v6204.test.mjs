import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const s = fs.readFileSync(new URL('../../src/js/services/backend/firebase.js', import.meta.url), 'utf8');
test('v6.20.4 토큰 로그인이 모두 설정되면 시작 때 팝업 리졸버를 받지 않는다', () => {
  assert.match(s, /const tokenLogin = Boolean\(SOCIAL\.googleClientId && SOCIAL\.facebookAppId\)/);
  assert.match(s, /isSafariLike\(\) && !tokenLogin \? \{ popupRedirectResolver/);
});
