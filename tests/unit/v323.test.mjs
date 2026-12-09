import './_ko.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanQ, parseQ } from '../../src/js/services/qcard.js';
import { QCARD } from '../../src/js/config/constants.js';
test('cleanQ: 질문·답 검증, 구분자/줄바꿈 제거, 길이 제한', () => {
  assert.equal(cleanQ('q1', ' 산책 '), 'q1|산책');
  assert.equal(cleanQ('q9', '산책'), ''); assert.equal(cleanQ('q1', '  '), ''); assert.equal(cleanQ('', 'x'), '');
  assert.equal(cleanQ('q2', 'a|b\nc'), 'q2|a b c');
  assert.equal(cleanQ('q3', 'x'.repeat(200)).length, 3 + QCARD.ANSWER_MAX);
});
test('parseQ: 원격 값을 믿지 않는다', () => {
  assert.deepEqual(parseQ('q4|제주도'), { id: 'q4', a: '제주도' });
  for (const bad of [null, undefined, 5, '', 'q4|', '|x', 'zz|x', 'q4', '<script>|x']) assert.equal(parseQ(bad), null);
  assert.equal(parseQ('q1|' + 'y'.repeat(300)).a.length, QCARD.ANSWER_MAX);
});
test('규칙: users/online/locations 에 q 형식 검증', () => {
  const R = JSON.parse(readFileSync(new URL('../../firebase/database.rules.json', import.meta.url), 'utf8')).rules;
  for (const k of ['users', 'online', 'locations']) assert.match(R[k].$uid.q['.validate'], /q\[1-5\]/);
});
test('i18n: 모든 질문 id 가 4개 언어에 있다', async () => {
  for (const l of ['ko', 'en', 'id', 'ja', 'zh']) { const s = readFileSync(new URL(`../../src/js/i18n/${l}.js`, import.meta.url), 'utf8'); for (const id of QCARD.IDS) assert.ok(s.includes(`"q.${id}"`), `${l} q.${id}`); }
});
