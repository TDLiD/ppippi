import './_ko.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PHONE } from '../../src/js/config/constants.js';

test('전화번호 형식(E.164)과 인증번호 6자리', () => {
  for (const ok of ['+6281234567890', '+821012345678', '+14155552671']) assert.ok(PHONE.RE.test(ok), ok);
  for (const bad of ['081234567890', '+0123456789', '+62 812', '+62812', '', '+6281234567890123456']) assert.ok(!PHONE.RE.test(bad), bad);
  assert.ok(PHONE.CODE_RE.test('123456')); assert.ok(!PHONE.CODE_RE.test('12345')); assert.ok(!PHONE.CODE_RE.test('abcdef'));
});
test('규칙: pv(전화 인증)는 phone_number 토큰이 있을 때만 true 로 쓸 수 있다 (users/locations/online)', () => {
  const r = JSON.parse(readFileSync(new URL('../../firebase/database.rules.json', import.meta.url), 'utf8')).rules;
  for (const [node, rule] of [['users', r.users.$uid.pv], ['locations', r.locations.$uid.pv], ['online', r.online.$uid.pv]]) {
    assert.ok(rule && /newData\.val\(\) === true/.test(rule['.validate']) && /auth\.token\.phone_number != null/.test(rule['.validate']), node);
  }
});
