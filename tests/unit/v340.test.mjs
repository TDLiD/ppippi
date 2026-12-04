import './_ko.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { passesFilters, isDefaultFilters, DEFAULT_FILTERS } from '../../src/js/services/filters.js';
import { STATUSES, STATUS_BY_ID, REPORT, MEET, MAP_CLUSTER } from '../../src/js/config/constants.js';

test('만남 목적 필터: 상태 id 가 같고 만료 전일 때만 통과', () => {
  const now = 1_000_000;
  const f = { ...DEFAULT_FILTERS, purpose: 'langex' };
  assert.ok(!isDefaultFilters(f));
  assert.ok(passesFilters({ s: 'langex', sx: now + 1000, t: now }, f, now));
  assert.ok(!passesFilters({ s: 'langex', sx: now - 1, t: now }, f, now), '만료된 상태');
  assert.ok(!passesFilters({ s: 'walk', sx: now + 1000, t: now }, f, now), '다른 목적');
  assert.ok(!passesFilters({ t: now }, f, now), '상태 없음');
  assert.ok(isDefaultFilters(DEFAULT_FILTERS));
});
test('새 활동 상태: langex/walk/newbie 등록 + 서버 규칙 정규식(^[a-z]{2,12}$) 호환', () => {
  for (const id of ['langex', 'walk', 'newbie']) { assert.ok(STATUS_BY_ID[id]?.open, id); assert.match(id, /^[a-z]{2,12}$/); }
  assert.equal(new Set(STATUSES.map((x) => x.id)).size, STATUSES.length);
});
test('한도 상수', () => {
  assert.ok(REPORT.MAX_MSGS <= 5 && REPORT.MSG_CHARS <= 100 && REPORT.MAX_PER_WINDOW >= 1);
  assert.ok(MEET.PLACE_MAX <= 40 && MEET.NOTE_MAX <= 80 && MEET.COORD_DIGITS === 3);
  assert.ok(MAP_CLUSTER.CELL_PX >= 40);
});
test('Firebase 규칙(정적 점검): 차단 연쇄·신고 컨텍스트·메시지 카드·사진 제한이 규칙에 들어 있다', () => {
  const r = JSON.parse(readFileSync(new URL('../../firebase/database.rules.json', import.meta.url), 'utf8')).rules;
  const msg = r.messages.$chatId.$mid;
  assert.match(msg['.write'], /blocks/, '차단 시 메시지 불가');
  for (const k of ['k', 'mt', 'mp', 'mn', 'mla', 'mlo']) assert.ok(msg[k], `messages.${k}`);
  assert.ok(msg.$other['.validate'] === false);
  assert.ok(r.userChats.$uid.$chatId.h, 'userChats.h');
  assert.match(r.userChats.$uid.$chatId['.write'], /blocks/);
  const rp = r.reports.$id;
  assert.ok(rp.c && rp.m, '신고 컨텍스트');
  assert.match(rp['.write'], /reportIdx/);
  assert.ok(r.reportIdx.$target.$by);
  assert.match(r.photos.$uid['.write'], /30000/);
  assert.match(r.waves.$to.$from['.write'], /!newData\.exists\(\)/);
  for (const [name, node] of Object.entries(r)) { if (name.startsWith('.')) continue; assert.ok(node && typeof node === 'object', name); }
});
