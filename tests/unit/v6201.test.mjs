import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { isInAppBrowser, isSafariLike } from '../../src/js/utils/browser.js';
const K = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 10.0';
const S = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const A = 'Mozilla/5.0 (Linux; Android 13; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36';
test('v6.20.1 환경 판별', () => {
  assert.equal(isInAppBrowser(K), true); assert.equal(isInAppBrowser(S), false); assert.equal(isInAppBrowser(A), false);
  assert.equal(isSafariLike(S, 'iPhone', 5), true); assert.equal(isSafariLike(A, 'Linux armv8l', 5), false);
});
test('v6.20.1 Safari 는 리졸버를 initializeAuth 에 넘기고, 인앱·차단 안내가 있다', () => {
  const f = fs.readFileSync('src/js/services/backend/firebase.js', 'utf8'); assert.match(f, /isSafariLike\(\) && !tokenLogin \? \{ popupRedirectResolver: A\.browserPopupRedirectResolver \}/);
  const a = fs.readFileSync('src/js/core/app.js', 'utf8'); assert.match(a, /isInAppBrowser\(\)\) \{ toast\(t\('err\.signin\.inapp'\)/); assert.match(a, /popup-blocked/);
  for (const l of ['ko', 'en', 'id', 'ja', 'zh']) { const s = fs.readFileSync(`src/js/i18n/${l}.js`, 'utf8'); assert.ok(s.includes('"err.signin.inapp"') && s.includes('"err.signin.popup"'), l); }
});
test('v6.20.2 로그인 실패 문구에 오류 코드를 붙이고 저장소 차단을 안내한다', () => {
  const a = fs.readFileSync('src/js/core/app.js', 'utf8'); assert.match(a, /\$\{msg\} \(\$\{code\}\)/); assert.match(a, /web-storage-unsupported/);
  for (const l of ['ko', 'en', 'id', 'ja', 'zh']) { const s = fs.readFileSync(`src/js/i18n/${l}.js`, 'utf8'); assert.ok(s.includes('"err.signin.storage"') && s.includes('"err.signin.domain"'), l); }
});
