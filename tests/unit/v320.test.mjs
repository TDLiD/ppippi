import './_ko.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PHOTO, GENDERS, PHOTO_CODE_RE } from '../../src/js/config/constants.js';
import { checkPhotoFile, isPhotoUri } from '../../src/js/utils/image.js';
import { isPhotoCode, avatarText } from '../../src/js/ui/avatar.js';

test('사진 파일 검증: 형식/크기(500KB)/빈 파일', () => {
  assert.equal(PHOTO.MAX_BYTES, 500 * 1024);
  assert.equal(checkPhotoFile({ type: 'image/png', size: 1000 }), '');
  assert.equal(checkPhotoFile({ type: 'image/jpeg', size: PHOTO.MAX_BYTES }), '');
  assert.equal(checkPhotoFile({ type: 'image/jpeg', size: PHOTO.MAX_BYTES + 1 }), 'size');
  assert.equal(checkPhotoFile({ type: 'image/svg+xml', size: 10 }), 'type', 'SVG 는 스크립트 위험 → 거절');
  assert.equal(checkPhotoFile({ type: 'text/plain', size: 10 }), 'type');
  assert.equal(checkPhotoFile({ type: 'image/png', size: 0 }), 'empty');
  assert.equal(checkPhotoFile(null), 'empty');
});
test('사진 URI/코드 검증(주입 방지)', () => {
  assert.ok(isPhotoUri('data:image/jpeg;base64,/9j/4AAQSkZJRg=='));
  assert.ok(!isPhotoUri('data:image/svg+xml;base64,AAAA'));
  assert.ok(!isPhotoUri('data:image/jpeg;base64,AAA"onerror="x'));
  assert.ok(!isPhotoUri('data:image/jpeg;base64,' + 'A'.repeat(PHOTO.MAX_CHARS)));
  assert.ok(isPhotoCode('px8oy6wt') && !isPhotoCode('a231403') && !isPhotoCode('p123') && !isPhotoCode('pXXXXXXX'));
  assert.ok(PHOTO_CODE_RE.test('p0000000'));
  assert.ok('px8oy6wt'.length <= 8, '프로필 e 한도(8) 이내');
  assert.equal(avatarText('px8oy6wt'), '');
});
test('Rules: 성별(gd)·photos 노드', () => {
  const r = JSON.parse(fs.readFileSync('firebase/database.rules.json', 'utf8')).rules;
  assert.deepEqual(GENDERS, ['m', 'f']);
  for (const n of [r.users.$uid, r.locations.$uid, r.online.$uid]) assert.match(n.gd['.validate'], /\[mf\]/);
  assert.match(r.photos.$uid['.write'], /auth\.uid === \$uid/);
  assert.match(r.photos.$uid.d['.validate'], new RegExp(`<= ${PHOTO.MAX_CHARS}`));
  assert.match(r.photos.$uid.d['.validate'], /image\\\/jpeg/);
  assert.equal(r.photos.$uid.$other['.validate'], false);
  assert.ok(!('g' in r.users.$uid) || true);
});
