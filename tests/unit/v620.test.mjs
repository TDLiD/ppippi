import test from 'node:test';
import assert from 'node:assert/strict';
import { parseR, cleanR, sameEra } from '../../src/js/services/era.js';
import { pairKind, parseLangs } from '../../src/js/services/langpair.js';
import { detectScript, translateNative, webTranslateUrl, nativeSupported } from '../../src/js/services/translate.js';

test('그 시절 카드: 저장·읽기·정리', () => {
  assert.equal(cleanR('78', 's', '학교 앞 음악다방'), '78s|학교 앞 음악다방');
  assert.deepEqual(parseR('78s|음악다방'), { yy: '78', kind: 's', text: '음악다방' });
  assert.equal(cleanR('', 's', 'x'), ''); assert.equal(cleanR('78', 'z', 'x'), '');
  assert.equal(cleanR('78', 's', 'a|b\nc'), '78s|a b c'); // 구분자·줄바꿈 제거
  assert.equal(cleanR('78', 's', 'x'.repeat(99)).length, 4 + 30);
  assert.equal(parseR('bad'), null); assert.equal(parseR(null), null); assert.equal(parseR('78s|a|b'), null);
});
test('같은 시절: 같은 종류 · 연도 ±1', () => {
  assert.equal(sameEra('78s|', '79s|x'), true);
  assert.equal(sameEra('78s|', '80s|'), false);
  assert.equal(sameEra('78s|', '78w|'), false);
  assert.equal(sameEra('99s|', '00s|'), true); // 1999 vs 2000 은 1년 차이(세기가 넘어가도 계산)
  assert.equal(sameEra('', '78s|'), false);
});
test('언어 짝꿍', () => {
  assert.equal(pairKind({ l: 'ko', w: 'id' }, { l: 'id', w: 'ko' }), 'mutual');
  assert.equal(pairKind({ l: 'ko' }, { l: 'id', w: 'ko' }), 'teach');
  assert.equal(pairKind({ l: 'ko', w: 'id' }, { l: 'id' }), 'learn');
  assert.equal(pairKind({ l: 'ko' }, { l: 'id' }), '');
  assert.equal(pairKind({}, {}), ''); assert.equal(pairKind(null, undefined), '');
  assert.deepEqual(parseLangs('ko,xx,ko,id'), ['ko', 'id']);
});
test('번역: 글자 종류 판별', () => {
  assert.equal(detectScript('안녕하세요'), 'ko'); assert.equal(detectScript('こんにちは'), 'ja');
  assert.equal(detectScript('你好'), 'zh'); assert.equal(detectScript('Selamat pagi'), '');
});
test('번역: 지원 안 하면 unsupported, 같은 언어면 same, 되면 번역문', async () => {
  assert.equal(nativeSupported({}), false);
  assert.deepEqual(await translateNative('안녕', 'id', { g: {} }), { ok: false, reason: 'unsupported' });
  const g = { Translator: { availability: async () => 'available', create: async ({ sourceLanguage, targetLanguage }) => ({ translate: async (x) => `[${sourceLanguage}>${targetLanguage}]${x}` }) } };
  assert.equal((await translateNative('안녕', 'ko', { g })).reason, 'same');
  const r = await translateNative('안녕하세요', 'id', { g }); assert.equal(r.ok, true); assert.equal(r.text, '[ko>id]안녕하세요');
  const bad = { Translator: { availability: async () => 'available', create: async () => { throw new Error('x'); } } };
  assert.equal((await translateNative('안녕', 'id', { g: bad })).reason, 'failed');
});
test('번역: 내려받기가 오래 걸리면 제한 시간 뒤 failed(→ 웹 링크로 대체)', async () => {
  const g = { Translator: { availability: async () => 'downloadable', create: () => new Promise(() => {}) } };
  const r = await translateNative('안녕하세요', 'id', { g, timeoutMs: 50 }); assert.equal(r.reason, 'failed');
});
test('번역: 웹 링크는 사용자가 누른 문장만 담는다', () => {
  const u = webTranslateUrl('안녕 & 반가워', 'id'); assert.match(u, /^https:\/\/translate\.google\.com\/\?sl=auto&tl=id&text=/);
  assert.ok(u.includes(encodeURIComponent('안녕 & 반가워')));
});
