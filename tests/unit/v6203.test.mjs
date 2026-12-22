import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const r = (f) => fs.readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
test('v6.20.3 소셜 설정은 공개 값만, 시크릿 없음', () => {
  const c = r('src/js/config/social.js');
  assert.match(c, /googleClientId/); assert.match(c, /facebookAppId/); assert.doesNotMatch(c, /app_?secret\s*[:=]/i);
});
test('v6.20.3 firebase.js: 토큰 직접 방식 + 기존 팝업 대체 경로', () => {
  const s = r('src/js/services/backend/firebase.js');
  assert.match(s, /googleAccessToken\(\)/); assert.match(s, /facebookAccessToken\(\)/);
  assert.match(s, /signInWithCredential\(auth, A\.GoogleAuthProvider\.credential\(null/); assert.match(s, /signInWithCredential\(auth, A\.FacebookAuthProvider\.credential/);
  assert.match(s, /signInWithPopup\(auth, new A\.GoogleAuthProvider\(\)/);
  assert.doesNotMatch(s, /app_?secret/i);
});
test('v6.20.3 social-sdk: 클라이언트 ID 가 없으면 null(→ 기존 방식), 로그인 화면에서 미리 로드', async () => {
  globalThis.window = {}; const m = await import('../../src/js/services/social-sdk.js');
  assert.equal(m.googleAccessToken(), null); assert.equal(m.facebookAccessToken(), null);
  assert.match(r('src/js/ui/views/welcome.js'), /preloadSocial\(\)/);
});
