import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { unreadCount, badgeText, READS_SINCE } from '../../src/js/ui/views/inbox.js';

const rules = JSON.parse(fs.readFileSync(new URL('../../firebase/database.rules.json', import.meta.url), 'utf8')).rules;
const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

test('v6.13.4 안 읽은 개수: 서버 개수(u) 우선, 옛 글은 1, 내가 보낸 글·읽은 글은 0', () => {
  const now = READS_SINCE + 1e6;
  assert.equal(unreadCount({ lu: 'b', t: now, r: 0, u: 5 }, 'a'), 5);
  assert.equal(unreadCount({ lu: 'b', t: now, r: 0 }, 'a'), 1);
  assert.equal(unreadCount({ lu: 'b', t: now, r: now + 1, u: 0 }, 'a'), 0);
  assert.equal(unreadCount({ lu: 'a', t: now, r: 0, u: 3 }, 'a'), 0, '내가 마지막으로 보낸 글이면 배지 없음');
  assert.equal(unreadCount(null, 'a'), 0);
  assert.equal(badgeText(7), '7'); assert.equal(badgeText(100), '99+');
});

test('v6.13.4 규칙: userChats 에 pn(≤20)·pin(숫자)·u(0~1000000) 만 새로 허용', () => {
  const uc = rules.userChats.$uid.$chatId;
  assert.match(uc.pn['.validate'], /length <= 20/);
  assert.match(uc.pin['.validate'], /isNumber/);
  assert.match(uc.u['.validate'], /isNumber\(\) && newData\.val\(\) >= 0 && newData\.val\(\) <= 1000000/);
  assert.equal(uc.$other['.validate'], false);
  assert.ok(!/numChildren/.test(JSON.stringify(rules)));
});

test('v6.13.4 백엔드: 보낼 때 상대 안 읽음 +1, 읽으면 0, 이름·고정은 setChatMeta', () => {
  const fb = read('src/js/services/backend/firebase.js');
  assert.equal((fb.match(/D\.increment\(1\)/g) || []).length, 3, '텍스트·사진·약속 3곳');
  assert.match(fb, /\/u`\]: 0/);
  assert.match(fb, /async setChatMeta\(uid, chatId, meta\)/);
  assert.match(read('src/js/services/backend/demo.js'), /async setChatMeta/);
});

test('v6.13.4 i18n: 5개 언어에 inbox 새 키가 모두 있다', () => {
  const keys = ['inbox.more', 'inbox.pin', 'inbox.unpin', 'inbox.pinned', 'inbox.unpinned', 'inbox.pinMax', 'inbox.rename', 'inbox.renameTitle', 'inbox.renameOrig', 'inbox.renamed', 'inbox.renameReset', 'inbox.unreadN'];
  for (const l of ['ko', 'en', 'id', 'ja', 'zh']) { const s = read(`src/js/i18n/${l}.js`); for (const k of keys) assert.ok(s.includes(`"${k}"`), `${l}:${k}`); }
});

test('v6.13.5 소셜 로그인 회원: socialAccounts 규칙·클라이언트 기록·관리자 목록 표시', () => {
  const sa = rules.socialAccounts.$uid;
  assert.match(sa['.write'], /auth\.uid === \$uid/);
  assert.match(sa['.write'], /sign_in_provider !== 'anonymous'/);
  assert.equal(sa.$other['.validate'], false);
  assert.match(read('src/js/services/backend/firebase.js'), /socialAccounts\/\$\{u\.uid\}/);
  const core = read('functions/lib/admin-core.js');
  assert.match(core, /socialAccounts\/\$\{u\}/);
  assert.match(core, /acc\?\.em \|\| soc\?\.em/);
  assert.match(core, /'socialAccounts', 'ipLog'/, '회원 삭제 때 함께 지운다');
  assert.equal(core, read('src/js/ui/admin/vendor/admin-core.src.txt'), '사본 일치');
});
