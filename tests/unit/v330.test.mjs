import './_ko.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { PORTRAIT_CODES, PORTRAIT_COUNT, isPortraitCode, portraitGender, portraitSvg, randomPortraitCode } from '../../src/js/ui/portraits.js';
import { isAvatarCode, avatarText } from '../../src/js/ui/avatar.js';

test('인물 아바타: 남성 20 · 여성 20, 코드 형식(3자)', () => {
  assert.equal(PORTRAIT_COUNT, 20);
  assert.equal(PORTRAIT_CODES.m.length, 20); assert.equal(PORTRAIT_CODES.f.length, 20);
  assert.equal(new Set([...PORTRAIT_CODES.m, ...PORTRAIT_CODES.f]).size, 40);
  for (const c of [...PORTRAIT_CODES.m, ...PORTRAIT_CODES.f]) { assert.ok(isPortraitCode(c), c); assert.ok(c.length <= 8); }
  assert.equal(portraitGender('m07'), 'm'); assert.equal(portraitGender('f20'), 'f'); assert.equal(portraitGender('a231403'), '');
  for (const bad of ['m00', 'm21', 'f1', 'x01', 'm001', '', null, '<svg>']) assert.ok(!isPortraitCode(bad), String(bad));
});
test('인물 아바타 SVG: 40개 모두 서로 다르고 유효하며 스크립트/외부참조가 없다', () => {
  const seen = new Set();
  for (const c of [...PORTRAIT_CODES.m, ...PORTRAIT_CODES.f]) {
    const svg = portraitSvg(c);
    assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'), c);
    assert.ok(!/<script|onload|href=|xlink|<image/i.test(svg), c);
    seen.add(svg.replace(/pt\d+/g, 'pt'));
  }
  assert.equal(seen.size, 40, '모든 프리셋이 서로 다른 그림');
  assert.equal(portraitSvg('m99'), '');
});
test('기본값/호환: 성별별 랜덤, 기존 3D 코드와 이모지 유지', () => {
  for (let i = 0; i < 100; i++) { assert.equal(randomPortraitCode('m')[0], 'm'); assert.equal(randomPortraitCode('f')[0], 'f'); assert.ok(isPortraitCode(randomPortraitCode(''))); }
  assert.ok(isAvatarCode('a231403'));
  assert.equal(avatarText('m01'), ''); assert.equal(avatarText('😀'), '😀');
});
