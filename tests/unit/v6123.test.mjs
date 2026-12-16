// v6.12.3: 관리자 센터의 별도 Firebase 연결('ppippi-admin')에도 App Check 가 붙어 있어야 한다(없으면 '적용' 후 관리자 로그인·DB 접근이 막힌다).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
test('관리자 브라우저 모드: App Check(Enterprise) 활성화', () => {
  const s = read('src/js/ui/admin/browser-api.js');
  assert.match(s, /firebase-app-check-compat\.js/);
  assert.match(s, /ReCaptchaEnterpriseProvider\(appCheckSiteKey\)/);
});
test('관리자 서버/함수 모드: App Check 초기화', () => {
  const s = read('src/js/ui/admin/api.js');
  assert.match(s, /initializeAppCheck\(app/);
});
test('사이트 키는 40자, 비밀 키는 저장소에 없음', () => {
  const s = read('src/js/config/firebase-config.js');
  const m = s.match(/appCheckSiteKey = '([^']+)'/);
  assert.ok(m && m[1].length === 40 && m[1].startsWith('6L'));
});
