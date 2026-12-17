import test from 'node:test';
import assert from 'node:assert/strict';
import { inviteUrl, isInviteVisit, inviteQr } from '../../src/js/services/invite.js';
import { parseVersion, startUpdateCheck } from '../../src/js/services/updatecheck.js';

test('초대 링크: 앱 주소 + from=invite 뿐(개인 정보 없음)', () => {
  const u = inviteUrl({ origin: 'https://tdlid.github.io', pathname: '/ppippi/' });
  assert.equal(u, 'https://tdlid.github.io/ppippi/?from=invite');
  assert.ok(!/uid|name|lat|lng/i.test(u));
});
test('초대 방문 판별', () => {
  assert.equal(isInviteVisit('?from=invite'), true);
  assert.equal(isInviteVisit('?demo=1&from=invite'), true);
  assert.equal(isInviteVisit('?from=x'), false);
  assert.equal(isInviteVisit(''), false);
});
test('초대 QR 이 만들어진다(GIF data URI)', async () => {
  const d = await inviteQr('https://tdlid.github.io/ppippi/?from=invite');
  assert.match(d, /^data:image\/gif;base64,/);
  assert.ok(d.length > 200);
});
test('version.js 에서 버전 문자열 읽기', () => {
  assert.equal(parseVersion("export const VERSION = '6.14.8';"), '6.14.8');
  assert.equal(parseVersion(''), '');
  assert.equal(parseVersion('garbage'), '');
});
test('새 버전 확인: 다르면 한 번만 알림, 같으면 알림 없음', async () => {
  globalThis.document = { hidden: false, baseURI: 'http://x/', addEventListener() {}, removeEventListener() {} };
  let n = 0; let ver = '1.0.0';
  const c = startUpdateCheck({ current: '1.0.0', onNew: () => { n++; }, fetchFn: async () => `export const VERSION = '${ver}';`, url: 'http://x/v.js', every: 1e9 });
  await c.check(); assert.equal(n, 0);
  ver = '1.0.1'; await c.check(); assert.equal(n, 1);
  await c.check(); assert.equal(n, 1); // 이미 알렸으면 다시 알리지 않음
  c.stop(); delete globalThis.document;
});
