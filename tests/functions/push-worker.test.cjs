'use strict';
const test = require('node:test'); const assert = require('node:assert/strict');
const { plan, run } = require('../../functions/scripts/push-worker.js');
const S = 1000;
test('plan: 새 안 읽은 메시지·인사만 사용자별 1건', () => {
  const items = plan({ since: S, userChats: {
    a: { c1: { t: 2000, lu: 'b', u: 2 }, c2: { t: 500, lu: 'b', u: 1 } },   // c2 는 이전 것
    b: { c1: { t: 2000, lu: 'b', u: 0 } },                                    // 내가 보낸 것
    c: { c9: { t: 3000, lu: 'a', u: 1 }, c8: { t: 3100, lu: 'a', u: 1 } },
  }, waves: { a: { x: { t: 2500 } }, d: { y: { t: 100 } } } });
  const m = Object.fromEntries(items.map((i) => [i.uid, i]));
  assert.deepEqual(Object.keys(m).sort(), ['a', 'c']);
  assert.match(m.a.body, /메시지와 인사/); assert.equal(m.a.url, '#/chats');
  assert.equal(m.c.url, '#/chats');
});
test('plan: 한 채팅만이면 그 채팅으로 이동, 본문 내용은 포함하지 않는다', () => {
  const [it] = plan({ since: S, userChats: { a: { cx: { t: 2000, lu: 'b', u: 1, l: '비밀 내용' } } } });
  assert.equal(it.url, '#/chat/cx'); assert.ok(!JSON.stringify(it).includes('비밀'));
});
test('run: 토큰으로 발송하고 만료 토큰은 정리, 시각 기록', async () => {
  const store = { systemJobs: { push: { t: 1000 } }, userChats: { a: { c1: { t: 2000, lu: 'b', u: 1 } } }, waves: {},
    pushTokens: { a: { k1: { k: 'tokOK' }, k2: { k: 'tokDEAD' } } } };
  const get = (path) => path.split('/').reduce((o, k) => (o == null ? o : o[k]), store);
  const snapOf = (v) => ({ val: () => v ?? null, forEach: (f) => Object.entries(v || {}).forEach(([k, x]) => f({ key: k, val: () => x })) });
  const sets = {}; let upd = null;
  const db = { ref: (p) => (p === undefined ? {} : { get: async () => snapOf(get(p)), set: async (v) => { sets[p] = v; }, update: async (u) => { upd = u; } }) };
  db.ref = ((orig) => (p) => { const r = orig(p); return p ? r : { update: async (u) => { upd = u; } }; })(db.ref);
  const messaging = { sendEachForMulticast: async ({ tokens, data }) => { assert.equal(data.url, '#/chat/c1'); return { responses: tokens.map((t) => (t === 'tokOK' ? { success: true } : { success: false, error: { code: 'messaging/registration-token-not-registered' } })) }; } };
  const r = await run({ db, messaging, now: () => 5000, log: () => {} });
  assert.equal(r.sent, 1); assert.equal(r.dead, 1);
  assert.deepEqual(upd, { 'pushTokens/a/k2': null });
  assert.equal(sets['systemJobs/push'].t, 5000);
});
