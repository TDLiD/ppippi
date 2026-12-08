import './_ko.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const R = JSON.parse(readFileSync(new URL('../../firebase/database.rules.json', import.meta.url), 'utf8')).rules;
const ADM = /auth\.token\.admin === true/;

test('규칙: 신고·제한·검수 노드는 관리자만 읽는다', () => {
  for (const n of ['reports', 'moderation', 'reportReview', 'photoReview', 'photoQueue']) assert.match(R[n]['.read'], ADM, n);
});
test('규칙(v5.2): 제한/신고처리/사진검수 쓰기는 일반 회원 불가 — 관리자 클레임+명단 필요(브라우저 직접 모드)', () => {
  for (const w of [R.moderation.$uid['.write'], R.reportReview.$id['.write'], R.photoReview.$uid['.write']]) {
    assert.match(w, /auth\.token\.admin === true && auth\.token\.mustChange !== true && root\.child\('adminRoster'\)\.child\(auth\.uid\)\.exists\(\)/);
    assert.ok(!/^auth != null && auth\.uid/.test(w));
  }
});
test('규칙(v5.2): 사진·대기열은 관리자도 삭제만 가능', () => {
  for (const n of ['photos', 'photoQueue']) assert.match(R[n].$uid['.write'], /adminRoster'\)\.child\(auth\.uid\)\.exists\(\) && !newData\.exists\(\)\)$/, n);
});
test('규칙: 관리자 직접 쓰기는 사진·위치·접속 노드 삭제만(내용 작성 불가), mustChange 중에는 불가', () => {
  for (const n of ['photos', 'locations', 'online']) {
    assert.match(R[n].$uid['.write'], /auth\.token\.admin === true && auth\.token\.mustChange !== true\) && !newData\.exists\(\)/, n);
  }
});
test('규칙: 사진 검수 대기열은 본인만 등록', () => {
  assert.match(R.photoQueue.$uid['.write'], /auth\.uid === \$uid && newData\.exists\(\)/);
});
test('규칙: moderation state 는 review|suspended 만', () => {
  assert.match(R.moderation.$uid.state['.validate'], /review.*restricted.*suspended.*banned/);
});
