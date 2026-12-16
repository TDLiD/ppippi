// v6.12.4: 브라우저 모드에서 서버 필요 작업 → PC PowerShell 명령 안내(순수 함수) + 문구 키 일치
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pcSpec, UID_RE, envBlock } from '../../src/js/ui/admin/pc-spec.js';

const strings = readFileSync(new URL('../../src/js/ui/admin/strings.js', import.meta.url), 'utf8');
const cmds = (spec) => spec.blocks.map((b) => b.cmd).join('\n');

test('회원 삭제: erase-member 명령에 UID 가 채워짐', () => {
  const s = pcSpec('deleteMember', { uid: 'AbC123_xyz-9' });
  assert.equal(s.kind, 'erase'); assert.ok(s.danger);
  assert.match(cmds(s), /\$env:TARGET_UID="AbC123_xyz-9"/);
  assert.match(cmds(s), /npm run erase-member -- --confirm AbC123_xyz-9/);
});
test('UID 형식이 이상하면 명령에 넣지 않고 <UID> 로 둔다(명령 주입 방지)', () => {
  for (const bad of ['a"; rm -rf /', 'x y', '', 'ab', null, 123, 'a'.repeat(41)]) {
    const t = cmds(pcSpec('deleteMember', { uid: bad }));
    assert.match(t, /<UID>/); assert.ok(!/rm -rf/.test(t));
  }
  assert.ok(UID_RE.test('5UurfQVVOwWhGg1ZarU8u6TUnqR2'));
});
test('게스트 정리: purge-guests 미리보기와 확인 문구', () => {
  const t = cmds(pcSpec('purgeGuests'));
  assert.match(t, /npm run purge-guests -- --older-than 0\n/); assert.match(t, /--execute --confirm DELETE-<N>-GUESTS/);
});
test('그 밖의 서버 작업: 내 PC 관리자 서버 안내', () => {
  for (const a of ['accountAction', 'manageAdmin', 'sendNotification', 'createMember', 'x']) {
    const s = pcSpec(a, { uid: 'abcdef12' }); assert.equal(s.kind, 'server'); assert.match(cmds(s), /npm run admin-server/); assert.equal(s.note, 'pc.serverNote');
  }
});
test('환경 블록: 프로젝트·DB 주소만 있고 비밀값은 없다', () => {
  const e = envBlock();
  assert.match(e, /^cd functions/); assert.match(e, /GCLOUD_PROJECT="ppippi-b67b0"/);
  assert.ok(!/AIza|private_key|password/i.test(e));
});
test('안내 창 문구 키가 ko/en 모두에 있다', () => {
  for (const k of ['pc.title', 'pc.intro', 'pc.env', 'pc.preview', 'pc.run', 'pc.runN', 'pc.server', 'pc.serverNote', 'pc.irrev', 'pc.hint', 'pc.purgeGuests']) {
    assert.equal(strings.split(`"${k}":`).length - 1, 2, k);
  }
});
test('서버 필요 오류 문구에 옛 안내가 남아 있지 않다', () => {
  assert.ok(!strings.includes('PC 스크립트로 처리하세요'));
});
