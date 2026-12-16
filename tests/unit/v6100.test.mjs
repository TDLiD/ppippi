import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PAGER_CODES, cleanDigits, encodePager, parsePager, meaningKey, spaced, PAGER_MAX } from '../../src/js/services/pager.js';
import { boltPick, boltWhen } from '../../src/js/services/bolt.js';
import { buildAchievements, achievementCtx } from '../../src/js/services/achievements.js';
import { hasContactInfo } from '../../src/js/services/msgguard.js';
import { scan } from '../../src/js/services/msgguard.js';

const rd = (f) => fs.readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');

test('삐삐: 숫자 정리·인코딩·해석', () => {
  assert.equal(cleanDigits('79-42 8282 99'), '79428282');
  assert.equal(cleanDigits('abc'), '');
  assert.equal(encodePager('7942'), '📟7942');
  assert.equal(encodePager(''), '');
  assert.equal(parsePager('📟7942'), '7942');
  assert.equal(parsePager(' 📟8282 '), '8282');
  assert.equal(parsePager('📟'), '');
  assert.equal(parsePager('📟123456789'), ''); // 8자리 초과는 삐삐가 아님
  assert.equal(parsePager('hi 📟7942'), '');
  assert.equal(spaced('79428282'), '7942-8282');
  assert.equal(spaced('1004'), '1004');
});
test('삐삐: 코드 뜻 키·길이 제한이 신규 계정 연락처 검사·안전 점검에 걸리지 않는다', () => {
  assert.equal(meaningKey('7942'), 'pager.c7942');
  assert.equal(meaningKey('1111'), '');
  for (const c of PAGER_CODES) { assert.ok(c.n.length <= PAGER_MAX); assert.equal(hasContactInfo(encodePager(c.n)), false); assert.equal(scan(encodePager(c.n)), ''); }
  assert.equal(hasContactInfo(encodePager('99999999')), false);
});
test('번개: 3시간 이내·자리 있는 모임만 시간순', () => {
  const now = 1_000_000_000_000; const H = 3600000;
  const mk = (id, dh, m = 0, cap = 4) => ({ id, t: id, p: 'x', at: now + dh * H, m, cap });
  const list = [mk('far', 5), mk('b', 2), mk('a', 0.5), mk('full', 1, 3, 4), mk('past', -2), mk('justStarted', -0.2)];
  const got = boltPick(list, null, now).map((x) => x.id);
  assert.deepEqual(got, ['justStarted', 'a', 'b']);
  assert.equal(boltPick(list, null, now, 1).length, 1);
  assert.deepEqual(boltWhen(now - 1, now), { now: true });
  assert.deepEqual(boltWhen(now + 20 * 60000, now), { m: 20 });
  assert.deepEqual(boltWhen(now + 90 * 60000, now), { h: 2 });
  assert.deepEqual(boltPick(null, null, now), []);
});
test('업적: 실제 교류 기반으로만 달성', () => {
  const none = buildAchievements(achievementCtx({}));
  assert.ok(none.every((a) => !a.done));
  const ctx = achievementCtx({ friends: new Array(10).fill(1), chats: [1], profile: { l: 'ko', w: 'id' }, user: { phone: '+62' }, goals: 2, pager: true, att: { total: 30, weeksFull: 1 } });
  assert.ok(buildAchievements(ctx).every((a) => a.done));
  const p = buildAchievements(achievementCtx({ friends: [1, 2, 3] }));
  assert.deepEqual(p.find((a) => a.id === 'friend10').prog, [3, 10]);
  assert.equal(p.find((a) => a.id === 'friend1').done, true);
});
test('문서·저장소 위생: README 에 옛 버전 숫자 없음, 백업·비밀 파일 무시, 하드코딩 UI 문자열 없음', () => {
  const readme = rd('README.md');
  assert.ok(!/^# .*\(v\d+\.\d+\.\d+\)/m.test(readme), 'README 제목에 버전 숫자를 적지 않는다');
  assert.ok(!/항상 버전이 표시\*\*됩니다 \(`v\d/.test(readme));
  const ig = rd('.gitignore');
  for (const pat of ['backup*/', '*serviceAccount*.json', 'functions/.env']) assert.ok(ig.includes(pat), `.gitignore 에 ${pat}`);
  // UI 코드(관리자 제외)에 한글 문구를 직접 박지 않는다 — 문구는 i18n 사전으로(법적 고지·데이터 목록은 예외)
  const bad = [];
  const walk = (dir) => { for (const f of fs.readdirSync(new URL(`../../${dir}`, import.meta.url), { withFileTypes: true })) {
    const rel = `${dir}/${f.name}`;
    if (f.isDirectory()) { if (f.name !== 'admin') walk(rel); continue; }
    if (!f.name.endsWith('.js')) continue;
    rd(rel).split('\n').forEach((ln, i) => { if (/(text|title|placeholder|ariaLabel|alt)\s*:\s*['"`][^'"`]*[가-힣]/.test(ln) && !/^\s*\/\//.test(ln)) bad.push(`${rel}:${i + 1}`); });
  } };
  walk('src/js/ui');
  assert.deepEqual(bad, []);
});
test('i18n: 새 키가 5개 언어에 모두 있다', () => {
  const keys = ['pager.btn', 'pager.title', 'pager.sub', 'pager.hint', 'pager.send', 'pager.c8282', 'pager.c1004', 'pager.c7942', 'pager.c1010235', 'bolt.title', 'bolt.sub', 'bolt.none', 'bolt.now', 'bolt.inMin', 'bolt.inHour', 'bolt.seats', 'ach.title', 'ach.sub', 'ach.count', 'ach.chat1', 'ach.friend1', 'ach.friend10', 'ach.quiz', 'ach.phone', 'ach.lang', 'ach.pager', 'ob.1.peek', 'ob.1.peekNone', 'ob.1.pick'];
  for (const l of ['ko', 'en', 'id', 'ja', 'zh']) { const s = rd(`src/js/i18n/${l}.js`); for (const k of keys) assert.ok(s.includes(`"${k}"`), `${l}:${k}`); }
});
