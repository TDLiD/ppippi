// 코어(브라우저 직접 모드와 같은 코드)가 실제로 하는 모든 DB 쓰기를 보안 규칙 시뮬레이터에 '관리자 클레임으로' 재생해,
// 규칙이 데이터 모양/권한 때문에 정상 흐름을 거부하지 않는지 확인한다. (공식 Emulator 가 아니라 시뮬레이터 기준)
import test from 'node:test'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module'; import { makeSim } from '../rules/sim.mjs';
const require = createRequire(import.meta.url); const { createCore } = require('../../functions/lib/admin-core'); const { mkDb, mkAuth } = require('./fake.cjs');
const DAY = 86400000; let T = 1_800_000_000_000; const S = makeSim();
const mk = (n, a, x = {}) => ({ n, e: 'm01', u: n.toLowerCase(), c: T - a * DAY, cc: 'ID', gd: 'f', b: 'hi', i: 'cafe', l: 'ko', ...x });
test('브라우저 모드 관리자 흐름의 모든 쓰기가 규칙을 통과한다(정산·확정·경고·제한·이의·정책·되돌리기)', async () => {
  const init = { adminRoster: { adm1: { id: 'admin', role: 'super' } }, users: { u1: mk('Ann', 100, { pv: true }), u2: mk('Bob', 100), u3: mk('Cy', 0) }, usernames: { ann: 'u1', bob: 'u2', cy: 'u3' },
    friends: { u1: { u2: { t: 5 } }, u2: { u1: { t: 5 } } }, chats: { c1: { a: 'u1', f: 'u2', members: { u1: true, u2: true }, t: 1 } },
    trustFb: { c1: { u1: { to: 'u2', c: 'friendly', t: T }, u2: { to: 'u1', c: 'friendly,meet', t: T } } }, reports: { r1: { by: 'u2', target: 'u3', why: 'harass', t: T, c: { src: 'chat' } } }, photos: { u1: { d: 'x', t: 1 } }, photoReview: { u1: { s: 'ok', by: 'a', t: 1, n: 0 } } };
  const writes = []; const db = mkDb(init, (p, v, g) => writes.push([p, v, g])); const auth = mkAuth([{ uid: 'adm1', customClaims: { admin: true, role: 'super' } }]);
  const core = createCore({ db, auth, now: () => T, ServerValue: { TIMESTAMP: T }, config: { browserMode: true } }); const tk = { uid: 'adm1', token: { admin: true, role: 'super' } };
  const c = (a, d) => core.call(a, tk, d);
  await c('runSweep', {}); await c('caseAction', { id: 'r1', action: 'assign' }); await c('caseAction', { id: 'r1', action: 'note', text: 'checking' }); await c('caseAction', { id: 'r1', action: 'confirm', reason: 'harassment confirmed' });
  for (let i = 0; i < 3; i++) await c('trustWarn', { uid: 'u3', vt: 'spam', reason: 'x' }); await c('trustWarn', { uid: 'u2', vt: 'threat', reason: 'severe' });
  await c('trustAdjust', { uid: 'u1', delta: 5, reason: 'bonus' }); await c('trustAdjust', { uid: 'u1', delta: -3, reason: 'fix' }); await c('trustReverse', { uid: 'u1', txId: 'r_phone', reason: 'x' });
  const wid = Object.keys(db._root().trustWarn.u3)[0]; await c('trustPolicySet', { patch: { 'rewards.phone': 8 }, reason: 'tune' });
  db._root().trustAppeal = { u3: { [wid]: { why: 'mistake', ev: '', t: T, s: 'pending' } } }; await c('appealDecide', { uid: 'u3', wid, decision: 'approve', comment: 'ok' }); await c('warnAction', { uid: 'u3', wid: Object.keys(db._root().trustWarn.u3)[1], action: 'reverse', reason: 'x' });
  T += 200 * DAY; await c('runSweep', {}); await c('trustQueueClose', { id: Object.keys(db._root().trustQueue)[0], reason: 'handled' });
  let sim = JSON.parse(JSON.stringify(init)); const bad = []; const skip = /^\/?(adminRate|systemJobs|systemLog|stats)/; const groups = new Map();
  for (const [p, v, g] of writes) { if (skip.test(p) || p.startsWith('trustAppeal')) continue; if (!groups.has(g)) groups.set(g, {}); groups.get(g)[p] = v; } // update() 한 번 = 원자적 multi-path
  for (const upd of groups.values()) { const r = S.write(sim, { uid: 'adm1', token: tk.token }, upd, T); if (!r.ok) bad.push(`${Object.keys(upd)[0]} → ${r.why}`); else sim = r.db; }
  assert.deepEqual(bad.slice(0, 8), [], `규칙이 거부한 쓰기 ${bad.length}건`);
  assert.ok(writes.length > 100, `재생한 쓰기 ${writes.length}건`);
});
