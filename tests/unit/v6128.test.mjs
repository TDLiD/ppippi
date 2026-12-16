import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { SUGGEST, suggest } from '../../src/js/services/quicksuggest.js';
import { STICKER_COUNT } from '../../src/js/ui/emoticons.js';
import { isChatImgUri } from '../../src/js/utils/image.js';
const rules = JSON.parse(fs.readFileSync('firebase/database.rules.json', 'utf8')).rules.messages.$chatId.$mid;
test('자주 쓰는 말 100개 이상, 스티커 번호 유효', () => {
  assert.ok(SUGGEST.length >= 100, String(SUGGEST.length));
  for (const [k, emoji, st] of SUGGEST) { assert.ok(k && emoji, k); assert.ok(st >= -1 && st < STICKER_COUNT, `${k}:${st}`); }
});
test('제안: 대표 문장', () => {
  const has = (txt, em) => suggest(txt).some((x) => x.emoji === em);
  assert.ok(has('안녕하세요', '👋')); assert.ok(has('오늘 날씨 좋네요', '☀️')); assert.ok(has('보고싶어요', '🥺')); assert.ok(has('맛점하세요', '🍱')); assert.ok(has('밥 먹었어?', '🍚'));
  assert.ok(has('비가 와요', '🌧️')); assert.ok(has('hello', '👋')); assert.ok(has('감사합니다', '🙏'));
});
test('제안: 우연한 일치·빈 입력·최대 개수', () => {
  assert.deepEqual(suggest(''), []); assert.deepEqual(suggest('오네'), []); assert.deepEqual(suggest('ㅋㅋ'), []); assert.ok(suggest('아침 식사 커피 날씨 비', 3).length <= 3);
});
test('채팅 이미지: 규칙·검증 함수', () => {
  assert.equal(rules.k['.validate'], "newData.val() === 'meet' || newData.val() === 'img'");
  const im = rules.im['.validate']; assert.match(im, /data:image\\\/jpeg;base64/); assert.match(im, /<= 70000/); assert.match(im, /c'\)\.val\(\) > now - 86400000/);
  assert.equal(isChatImgUri('data:image/jpeg;base64,AAAA'), true); assert.equal(isChatImgUri('data:image/svg+xml;base64,AAAA'), false); assert.equal(isChatImgUri('javascript:alert(1)'), false); assert.equal(isChatImgUri('data:image/jpeg;base64,' + 'A'.repeat(70001)), false);
});
test('채팅 이미지: 수신 시 JPEG data URI 만 인정', () => {
  const fb = fs.readFileSync('src/js/services/backend/firebase.js', 'utf8'); assert.match(fb, /v\.k === 'img' && isChatImgUri\(v\.im\)/);
  const c = fs.readFileSync('src/js/ui/views/chat.js', 'utf8'); assert.match(c, /addEventListener\('paste', onPasteImg\)/); assert.match(c, /sugg-bar/);
});
