import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { maskText, hasBad, segments, stars, findBad } = await import('../../src/js/services/profanity.js');

test('한국어 비속어: 변형(띄어쓰기·숫자·자모)도 가린다', () => {
  for (const s of ['야 씨발 뭐해', '시1발 진짜', '시 발 놈아', 'ㅅㅂ 짜증나', '병 신이네', '개새끼야', 'ㅂㅅ같네']) assert.ok(hasBad(s), s);
  assert.equal(maskText('야 이 씨발 뭐하냐'), '야 이 ** 뭐하냐');
});
test('영어·인니어·일본어·중국어', () => {
  for (const s of ['Fuck you!', 'f.u.c.k you', 'sh1t happens', 'you bitch', 'ｆｕｃｋ', 'Bangsat lu', 'Kamu goblok banget', 'p4ntek', '死ね', '傻逼 你', '他妈的真烦']) assert.ok(hasBad(s), s);
});
test('정상 문장은 가리지 않는다(오탐 방지)', () => {
  for (const s of ['안녕하세요 반가워요', '강아지 새끼가 귀여워', 'Scunthorpe classic assassin', 'class assignment', 'passion', 'cockpit', 'shitake mushrooms', 'Hello world, nice to meet you', 'wow!', '안녕 ㅋㅋㅋ', '', null, undefined]) assert.ok(!hasBad(s), String(s));
});
test('조각 분해·별표 길이(2~6칸)·원문 보존', () => {
  const segs = segments('야 씨발 뭐해');
  assert.deepEqual(segs.map((p) => p.bad), [false, true, false]);
  assert.equal(segs.map((p) => p.s).join(''), '야 씨발 뭐해');
  assert.equal(stars('a'), '**'); assert.equal(stars('abcdefghij'), '******');
  assert.deepEqual(findBad('안녕'), []);
});
test('겹치는 구간은 합치고, 매우 긴 입력도 안전', () => {
  const r = findBad('fuck fucking');
  assert.ok(r.length >= 1 && r.every((x, i) => i === 0 || x[0] >= r[i - 1][1]));
  const t0 = Date.now(); hasBad('a'.repeat(50000)); assert.ok(Date.now() - t0 < 500);
});
