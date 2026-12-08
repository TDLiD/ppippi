import './_ko.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const R = JSON.parse(readFileSync(new URL('../../firebase/database.rules.json', import.meta.url), 'utf8')).rules;
const ADM = /auth\.token\.admin === true/;

test('규칙: 신고·제한·검수 노드는 관리자만 읽는다', () => {
  for (const n of ['reports', 'moderation', 'reportReview', 'photoReview', 'photoQueue']) assert.match(R[n]['.read'], ADM, n);
});
test('규칙(v5): 제한/신고처리/사진검수 쓰기는 서버(Cloud Functions)만 — 클라이언트 쓰기 불가', () => {
  assert.equal(R.moderation.$uid['.write'], 'false');
  assert.equal(R.reportReview.$id['.write'], 'false');
  assert.equal(R.photoReview.$uid['.write'], 'false');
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
