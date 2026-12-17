import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { guessLatin, translateNative } from '../../src/js/services/translate.js';
test('v6.14.7 영어/인니어 보조 판별', () => {
  assert.equal(guessLatin('Terima kasih ya, saya mau ke sana besok'), 'id');
  assert.equal(guessLatin('Thank you, I really like it'), 'en');
  assert.equal(guessLatin('ok'), '');
});
test('v6.14.7 번역: 한→영→인니 어느 방향이든, 같은 언어면 same', async () => {
  const g = { Translator: { availability: async () => 'available', create: async ({ sourceLanguage: a, targetLanguage: b }) => ({ translate: async (x) => `[${a}>${b}]` }) } };
  assert.equal((await translateNative('안녕하세요', 'en', { g })).text, '[ko>en]');
  assert.equal((await translateNative('안녕하세요', 'id', { g })).text, '[ko>id]');
  assert.equal((await translateNative('Hello, thank you', 'id', { g })).text, '[en>id]');
  assert.equal((await translateNative('Terima kasih banyak', 'ko', { g })).text, '[id>ko]');
  assert.equal((await translateNative('Terima kasih banyak', 'en', { g })).text, '[id>en]');
  assert.equal((await translateNative('Terima kasih banyak', 'id', { g })).reason, 'same');
});
test('v6.14.7 채팅: 도착 언어 고르기', () => {
  const c = readFileSync(new URL('../../src/js/ui/views/chat.js', import.meta.url), 'utf8');
  assert.match(c, /tr-lang/); assert.match(c, /trTo/); assert.match(c, /trFirstTarget/);
});
