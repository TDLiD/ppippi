import './_ko.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { PORTRAIT_CODES, isPortraitCode, portraitGender, randomPortraitCode } from '../../src/js/ui/portraits.js';
import { isAvatarCode, avatarText } from '../../src/js/ui/avatar.js';

import { existsSync } from 'node:fs';
import { PORTRAIT_COUNTS, portraitFile } from '../../src/js/ui/portraits.js';
test('인물 아바타: 코드 형식(3자)과 개수', () => {
  assert.equal(PORTRAIT_CODES.m.length, PORTRAIT_COUNTS.m); assert.equal(PORTRAIT_CODES.f.length, PORTRAIT_COUNTS.f);
  assert.equal(new Set([...PORTRAIT_CODES.m, ...PORTRAIT_CODES.f]).size, PORTRAIT_COUNTS.m + PORTRAIT_COUNTS.f);
  for (const c of [...PORTRAIT_CODES.m, ...PORTRAIT_CODES.f]) { assert.ok(isPortraitCode(c), c); assert.ok(c.length <= 8); }
  assert.equal(portraitGender('m07'), 'm'); assert.equal(portraitGender('f20'), 'f'); assert.equal(portraitGender('a231403'), '');
  for (const bad of ['m00', 'f1', 'x01', 'm001', '', null, '<svg>', '../m01']) assert.ok(!isPortraitCode(bad), String(bad));
});
test('목록의 모든 코드에 assets/avatars/{코드}.webp 이미지가 있다', () => {
  for (const c of [...PORTRAIT_CODES.m, ...PORTRAIT_CODES.f]) assert.ok(existsSync(new URL(`../../assets/avatars/${c}.webp`, import.meta.url)), c);
});
test('예전 번호(목록 밖)는 같은 성별의 있는 이미지로 대신한다', () => {
  assert.equal(portraitFile('m05'), 'm05');
  for (const c of ['m99', 'f88', 'm40']) { const r = portraitFile(c); assert.ok(PORTRAIT_CODES[c[0]].includes(r), c); assert.equal(r[0], c[0]); }
  assert.equal(portraitFile('zz'), '');
});
test('기본값/호환: 성별별 랜덤, 기존 3D 코드와 이모지 유지', () => {
  for (let i = 0; i < 100; i++) { assert.equal(randomPortraitCode('m')[0], 'm'); assert.equal(randomPortraitCode('f')[0], 'f'); assert.ok(isPortraitCode(randomPortraitCode(''))); }
  assert.ok(isAvatarCode('a231403'));
  assert.equal(avatarText('m01'), ''); assert.equal(avatarText('😀'), '😀');
});
