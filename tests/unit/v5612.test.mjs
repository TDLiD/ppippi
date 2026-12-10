// v5.6.12: 상단 버전 제거 → 하단 푸터에만, 상단에는 요일별 친구 글귀(ko/en/id/ja/zh)
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
globalThis.localStorage = (() => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; })();
const { ko } = await import('../../src/js/i18n/ko.js'); const { en } = await import('../../src/js/i18n/en.js'); const { id } = await import('../../src/js/i18n/id.js');
const { ja } = await import('../../src/js/i18n/ja.js'); const { zh } = await import('../../src/js/i18n/zh.js');
const Q = await import('../../src/js/ui/quote.js');
test('5개 언어 모두 일~토 7개 글귀가 있고 서로 다르다', () => {
  for (const [name, d] of Object.entries({ ko, en, id, ja, zh })) {
    const list = [0, 1, 2, 3, 4, 5, 6].map((n) => d[`quote.${n}`]);
    assert.ok(list.every((x) => typeof x === 'string' && x.length >= 8 && x.length <= 80), name);
    assert.equal(new Set(list).size, 7, `${name}: 요일마다 달라야 함`);
  }
});
test('한국어 글귀에는 영문·인니어가 섞이지 않고, 영어·인니어 글귀에는 한글이 없다', () => {
  for (let n = 0; n < 7; n += 1) { assert.match(ko[`quote.${n}`], /[가-힣]/); assert.doesNotMatch(en[`quote.${n}`], /[가-힣]/); assert.doesNotMatch(id[`quote.${n}`], /[가-힣]/); }
});
test('quoteKey: 일=0 … 토=6 (기기 현지 요일)', () => {
  assert.equal(Q.quoteKey(new Date(2026, 11, 7)), 'quote.1'); // 월
  assert.equal(Q.quoteKey(new Date(2026, 11, 13)), 'quote.0'); // 일
  assert.equal(Q.quoteKey(new Date(2026, 11, 12)), 'quote.6'); // 토
});
test('index.html: 상단에는 버전이 없고 글귀 자리가 있다 · 푸터에는 버전을 표시', () => {
  const html = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  assert.ok(!html.includes('id="app-version"')); assert.match(html, /<p id="app-quote" class="top-quote"/);
  const foot = fs.readFileSync(new URL('../../src/js/ui/footer.js', import.meta.url), 'utf8'); assert.match(foot, /sf-ver/); assert.match(foot, /v\$\{VERSION\}/);
});
