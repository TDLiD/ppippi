import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const s = fs.readFileSync(new URL('../../src/js/services/social-sdk.js', import.meta.url), 'utf8');
test('v6.20.5 소셜 팝업의 즉시 닫힘·무응답은 조용히 끝나지 않고 오류 코드가 된다', () => {
  assert.match(s, /auth\/popup-closed-early/); assert.match(s, /auth\/popup-timeout/);
  assert.match(s, /return guard\(\(\) => new Promise/g);
  assert.equal((s.match(/guard\(\(\) =>/g) || []).length, 2);
});
