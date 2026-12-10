// v5.6.12: 인도네시아어(id) 화면 언어 복구
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('id 사전: 한국어와 같은 키, 같은 {변수}, 빈 값 없음', async () => {
  const { ko } = await import('../../src/js/i18n/ko.js');
  const { id } = await import('../../src/js/i18n/id.js');
  assert.deepEqual(Object.keys(id).sort(), Object.keys(ko).sort());
  const ph = (s) => (String(s).match(/\{[a-zA-Z0-9_]+\}/g) || []).sort().join(',');
  for (const [k, v] of Object.entries(id)) { assert.ok(String(v).length > 0, `empty ${k}`); assert.equal(ph(v), ph(ko[k]), `placeholder ${k}`); }
});

test('id 사전: 화면 문구에 한글이 남아 있지 않다(고유명사 삐삐 제외)', async () => {
  const { id } = await import('../../src/js/i18n/id.js');
  const bad = Object.entries(id).filter(([, v]) => /[가-힣]/.test(String(v).replaceAll('삐삐', '')));
  assert.deepEqual(bad.map(([k]) => k), []);
});

test('id 가 화면 언어 목록에 있고 인도네시아어 브라우저는 id 로 시작한다', () => {
  const s = readFileSync(new URL('../../src/js/i18n/index.js', import.meta.url), 'utf8');
  assert.match(s, /code: 'id', label: 'Bahasa Indonesia'/);
  assert.ok(!/n === 'id' ? 'en'/.test(s), '인도네시아어 브라우저를 영어로 보내던 코드가 남아 있다');
});

test('상단 언어 전환에 ID 버튼이 있다', () => {
  const s = readFileSync(new URL('../../src/js/main.js', import.meta.url), 'utf8');
  assert.match(s, /\['id', 'ID'\]/);
});

test('id 사전: 주요 문구 샘플(번역이 영어 그대로가 아님)', async () => {
  const { id } = await import('../../src/js/i18n/id.js');
  const { en } = await import('../../src/js/i18n/en.js');
  assert.equal(id['tab.map'], 'Peta'); assert.equal(id['cty.KR'], 'Korea Selatan'); assert.equal(id['cty.ID'], 'Indonesia');
  const same = Object.keys(id).filter((k) => id[k] === en[k] && /[a-z]{4,}/.test(en[k]) && !/^(cty|city|interest|auth\.(id|email))/.test(k));
  assert.ok(same.length < 60, `영어와 같은 항목이 너무 많다: ${same.length}`);
});
