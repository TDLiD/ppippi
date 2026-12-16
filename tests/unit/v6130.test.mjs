import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spamOk } from '../../src/js/utils/spam.js';
import { isUnread, READS_SINCE } from '../../src/js/ui/views/inbox.js';

const rules = JSON.parse(fs.readFileSync(new URL('../../firebase/database.rules.json', import.meta.url), 'utf8')).rules;
const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

test('도배 방지: 0.5초 이내 연속·10초 8통 초과는 막고, 시간이 지나면 풀린다', () => {
  const t0 = 1_000_000; const q = [];
  assert.equal(spamOk(t0, q), true);
  assert.equal(spamOk(t0 + 200, q), false); // 너무 빠름
  let now = t0; for (let i = 0; i < 7; i++) { now += 600; assert.equal(spamOk(now, q), true, `#${i}`); }
  assert.equal(spamOk(now + 600, q), false); // 10초 안에 9번째
  assert.equal(spamOk(t0 + 11000, q), true); // 10초 지나 풀림
});

test('안 읽음 판정: 상대가 마지막으로 보냈고 내 읽음 시각보다 새 글일 때만', () => {
  const later = READS_SINCE + 5000;
  assert.equal(isUnread({ lu: 'b', t: later, r: 0 }, 'a'), true);
  assert.equal(isUnread({ lu: 'b', t: later, r: later }, 'a'), false); // 읽음
  assert.equal(isUnread({ lu: 'a', t: later, r: 0 }, 'a'), false); // 내가 마지막
  assert.equal(isUnread({ lu: 'b', t: READS_SINCE - 1000, r: 0 }, 'a'), false); // 기능 도입 전 옛 대화
  assert.equal(isUnread({ lu: '', t: later }, 'a'), false);
});

test('규칙: reads 는 멤버만 읽고 본인만 쓴다, 메시지 d/rp/rq 와 userChats r 검증이 있다', () => {
  const rd = rules.reads.$chatId;
  assert.match(rd['.read'], /members'\)\.child\(auth\.uid\)\.val\(\) === true/);
  assert.match(rd.$uid['.write'], /auth\.uid === \$uid/);
  assert.match(rd.$uid['.validate'], /now \+ 60000/);
  const m = rules.messages.$chatId.$mid;
  assert.equal(m.d['.validate'], 'newData.val() === true');
  assert.match(m.rp['.validate'], /<= 30/);
  assert.match(m.rq['.validate'], /<= 60/);
  assert.match(m.rq['.validate'], /카카오톡/); // 새 계정 연락처 차단 정규식이 인용문에도 적용
  assert.match(rules.userChats.$uid.$chatId.r['.validate'], /isNumber/);
  assert.match(m['.write'], /data\.child\('u'\)\.val\(\) === auth\.uid/); // 삭제 표시는 작성자만
});

test('i18n: 5개 언어에 새 키가 모두 있다', () => {
  const keys = ['msg.menu', 'msg.reply', 'msg.copy', 'msg.delete', 'msg.deletedText', 'chat.slow', 'rcpt.read', 'rcpt.n', 'chat.fs', 'chat.hc.on', 'inbox.unread', 'rcpt.offDone'];
  for (const lg of ['ko', 'en', 'id', 'ja', 'zh']) { const s = read(`src/js/i18n/${lg}.js`); for (const k of keys) assert.ok(s.includes(`"${k}":`), `${lg} ${k}`); }
});

test('v6.13.1: 매니페스트에 마스커블 아이콘과 id (APK/설치용)', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.equal(m.id, './');
  const mk = m.icons.filter((i) => i.purpose === 'maskable'); assert.equal(mk.length, 2);
  for (const i of mk) assert.ok(fs.existsSync(new URL(`../../${i.src}`, import.meta.url)), i.src);
});

test('v6.13.2: 규칙 — 공감(reacts)은 멤버만, 본인 uid 아래에만, 1인당 최대 3개', () => {
  const r = rules.reacts.$chatId;
  assert.match(r['.read'], /members'\)\.child\(auth\.uid\)\.val\(\) === true/);
  const u = r.$mid.$uid;
  assert.match(u['.write'], /auth\.uid === \$uid/); assert.match(u['.write'], /messages'\)\.child\(\$chatId\)\.child\(\$mid\)\.exists\(\)/);
  assert.ok(!JSON.stringify(rules.reacts).includes('numChildren')); // RTDB 규칙에는 numChildren 이 없다 — 칸(0~2)으로 3개 제한
  assert.match(u.$slot['.validate'], /\[0-2\]/); assert.match(u.$slot['.validate'], /length <= 12/);
  assert.deepEqual(Object.keys(u).filter((k) => k.startsWith('$')), ['$slot']);
});
test('v6.13.2: i18n — 프로필 팝업·공감 키가 5개 언어에 있다', () => {
  const keys = ['pp.title', 'pp.bio', 'pp.joined', 'pp.fail', 'react.add', 'react.count', 'react.max', 'react.who'];
  for (const lg of ['ko', 'en', 'id', 'ja', 'zh']) { const s = read(`src/js/i18n/${lg}.js`); for (const k of keys) assert.ok(s.includes(`"${k}":`), `${lg} ${k}`); }
});
