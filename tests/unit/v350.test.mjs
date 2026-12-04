import './_ko.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { MAX_GROUP_INVITES } from '../../src/js/config/constants.js';

const rules = JSON.parse(readFileSync(new URL('../../firebase/database.rules.json', import.meta.url), 'utf8')).rules;
test('그룹 대화 규칙(정적 점검): 방 생성 분기·수락 시에만 입장·초대 노드·사용자 키', () => {
  const c = rules.chats.$chatId;
  assert.match(c['.write'], /newData\.child\('g'\)\.val\(\) === true/, '그룹 생성 분기');
  assert.ok(!JSON.stringify(rules).includes('numChildren'), 'RTDB 규칙에는 numChildren 이 없다');
  assert.match(c.members.$m['.validate'], /invites/, '초대 없는 임의 멤버 추가 금지(생성 시 a/f 제외)');
  assert.match(c.members.$m['.write'], /invites/, '초대가 있어야 입장');
  const inv = rules.invites.$to;
  assert.match(inv['.read'], /auth\.uid === \$to/);
  assert.match(inv.$gid['.write'], /blocks/, '차단 관계는 초대 불가');
  assert.match(inv.$gid['.write'], /members/, '방 멤버만 초대');
  assert.ok(inv.$gid.$other['.validate'] === false);
  assert.match(rules.messages.$chatId.$mid['.write'], /child\('g'\)\.val\(\) === true/, '그룹은 1:1 차단 검사 대상 아님');
  for (const k of ['g', 'lu']) assert.ok(rules.userChats.$uid.$chatId[k], k);
  assert.ok(rules.messages.$chatId.$mid.un);
});
test('이미지 자산·그룹 상한', () => {
  for (const f of ['ppippi-hero.webp', 'ppippi-hero-720.webp', 'ppippi-street.webp']) assert.ok(existsSync(new URL(`../../assets/img/${f}`, import.meta.url)), f);
  assert.ok(MAX_GROUP_INVITES >= 2 && MAX_GROUP_INVITES < 8);
});
