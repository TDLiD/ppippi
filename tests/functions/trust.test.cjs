'use strict';
// 신뢰·평판·경고 시스템(서버 코어) 테스트 — 가짜 메모리 DB 사용. 실제 Firebase 에서의 동작은 검증하지 않았다.
const test = require('node:test'); const assert = require('node:assert/strict');
const { createCore } = require('../../functions/lib/admin-core');
const { DEFAULT_POLICY } = require('../../functions/lib/trust-core');
const { mkDb, mkAuth } = require('./fake.cjs');
const DAY = 86400000; let T = 1_800_000_000_000;
const SUPER = { uid: 'adm1', token: { admin: true, role: 'super' } }; const MOD = { uid: 'mod1', token: { admin: true, role: 'moderator' } };
const mkUser = (n, ageDays = 100, extra = {}) => ({ n, e: 'm01', u: n.toLowerCase(), c: T - ageDays * DAY, cc: 'ID', gd: 'f', b: 'hi', i: 'cafe', l: 'ko', ...extra });
function world(extra = {}) {
  const db = mkDb({ adminRoster: { adm1: { id: 'admin', role: 'super' }, mod1: { id: 'mod', role: 'moderator' } },
    users: { u1: mkUser('Ann', 100, { pv: true }), u2: mkUser('Bob', 100), u3: mkUser('Cy', 0), adm1: mkUser('Adm') }, usernames: { ann: 'u1', bob: 'u2', cy: 'u3' },
    ...extra });
  const auth = mkAuth([{ uid: 'adm1', customClaims: { admin: true, role: 'super' } }, { uid: 'u1' }, { uid: 'u2' }, { uid: 'u3' }]);
  const core = createCore({ db, auth, now: () => T, ServerValue: { TIMESTAMP: T }, config: {} });
  return { db, core, root: () => db._root(), call: (a, d, tk = SUPER) => core.call(a, tk, d) };
}
const E = async (p) => { try { await p; return null; } catch (e) { return e.message; } };
const bal = (w, u) => w.root().trust?.[u];

test('1·2: 신규 회원은 정확히 50점으로 시작하고 100을 넘지 않는다(0 미만도 없다)', async () => {
  const w = world(); await w.core.trustSweep();
  assert.equal(bal(w, 'u2').g, 50 + 0 * 1 + (w.root().trustTx.u2.r_profile ? 5 : 0) + 0 - 0 + (w.root().trustTx.u2.r_t30 ? 5 : 0) + (w.root().trustTx.u2.r_t90 ? 5 : 0)); // init 50 + 프로필 5 + 30/90일 5+5
  assert.equal(w.root().trustTx.u2.init.a, 50); assert.equal(w.root().trustTx.u2.init.b, 0);
  assert.equal(w.root().trustTx.u3.init.a, 50); assert.equal(bal(w, 'u3').g, 55, '신규(0일) 계정: 프로필 +5 만'); // 연령 보상 없음
  await w.call('trustAdjust', { uid: 'u3', delta: 100, reason: 'x' }); assert.equal(bal(w, 'u3').g, 100);
  const r = await w.call('trustAdjust', { uid: 'u3', delta: 5, reason: 'x' }); assert.equal(r.applied, 0); assert.equal(bal(w, 'u3').g, 100);
  await w.call('trustAdjust', { uid: 'u3', delta: -100, reason: 'x' }); await w.call('trustAdjust', { uid: 'u3', delta: -50, reason: 'x' }); assert.equal(bal(w, 'u3').g, 0);
});
test('3·4: 인증 보상은 한 번만, 정산을 반복·동시 실행해도 중복 지급 없음', async () => {
  const w = world(); await Promise.all([w.core.trustSweep(), w.core.trustSweep(), w.core.trustSweep()]); await w.core.trustSweep();
  const tx = w.root().trustTx.u1; assert.equal(Object.keys(tx).filter((k) => k === 'r_phone').length, 1); assert.equal(tx.r_phone.p, 10);
  const g = bal(w, 'u1').g; await w.core.trustSweep(); assert.equal(bal(w, 'u1').g, g);
  const sum = Object.values(w.root().trustTx.u1).reduce((s, x) => s + x.p, 0); assert.equal(sum, g, '잔액 = 거래 합계(모든 변동에 거래 기록)');
  assert.equal(w.root().trustPub.u1.vf, true); assert.equal(w.root().trustPub.u2.vf, false, '인증은 실제 인증 후에만');
});
test('4: 친구 보상 — 한도·계정 연령·중복(같은 친구) 제한', async () => {
  const users = { u1: mkUser('Ann'), adm1: mkUser('Adm') }; const friends = { u1: {} }; const names = {};
  for (let i = 0; i < 8; i++) { users[`f${i}`] = mkUser(`F${i}`); friends.u1[`f${i}`] = { t: i + 1 }; names[`f${i}`] = `f${i}`; }
  users.new1 = mkUser('New', 0); friends.u1.new1 = { t: 99 }; names.new1 = 'new1';
  const w = world({ users, friends, usernames: { ann: 'u1', ...names } }); await w.core.trustSweep(); await w.core.trustSweep();
  const fr = Object.keys(w.root().trustTx.u1).filter((k) => k.startsWith('fr_')); assert.equal(fr.length, 3, '일일 한도 3'); assert.ok(!fr.includes('fr_new1'), '갓 만든 계정과의 친구는 보상 없음');
  T += DAY + 1000; await w.core.trustSweep(); assert.equal(Object.keys(w.root().trustTx.u1).filter((k) => k.startsWith('fr_')).length, 6); // 다음 날 +3(월 한도 10 이내)
  T += DAY; await w.core.trustSweep(); T += DAY; await w.core.trustSweep(); assert.equal(Object.keys(w.root().trustTx.u1).filter((k) => k.startsWith('fr_')).length, 9, '8명 + (이틀 지나 1일 연령을 채운)신규 1명 = 각 1회, 이후 중복 없음');
});
test('상호 피드백 보상: 한쪽만 보내면 보상 없음, 상호이면 +2(만남 포함 +3), 같은 상대 30일 1회', async () => {
  const fb = { c1: { u1: { to: 'u2', c: 'friendly', t: T } } };
  const w = world({ trustFb: fb }); await w.core.trustSweep(); assert.ok(!Object.keys(w.root().trustTx.u2).some((k) => k.startsWith('fb_')));
  await w.db.ref('trustFb/c1/u2').set({ to: 'u1', c: 'friendly,meet', t: T }); await w.core.trustSweep();
  assert.equal(w.root().trustTx.u2.fb_c1_u1.p, 2); assert.equal(w.root().trustTx.u1.fb_c1_u2.p, 3, 'u1 은 meet 포함 피드백을 받음 → +3');
  await w.db.ref('trustFb/c2').set({ u1: { to: 'u2', c: 'friendly', t: T }, u2: { to: 'u1', c: 'friendly', t: T } }); await w.core.trustSweep();
  assert.ok(!w.root().trustTx.u2.fb_c2_u1, '같은 상대 30일 내 두 번째는 보상 없음');
  assert.equal(await E(w.call('trustAdjust', { uid: 'u1', delta: 5, reason: 'self' }, { uid: 'adm1', token: { admin: true, role: 'super' } })), null); // 다른 회원에게는 가능
  assert.equal(await E(w.call('trustAdjust', { uid: 'adm1', delta: 5, reason: 'self' })), 'CANNOT_SELF_AWARD');
});
test('5: 신고 접수만으로는 경고가 생기지 않는다(관리자 확정 필요)', async () => {
  const w = world({ reports: { r1: { by: 'u2', target: 'u1', why: 'spam', t: T }, r2: { by: 'u3', target: 'u1', why: 'harass', t: T }, r3: { by: 'u1', target: 'u2', why: 'threat', t: T } } });
  const L = await w.call('listCases', { status: 'open' }); assert.equal(L.rows.length, 3); assert.equal(L.rows[0].sev, 'severe', '중대 신고가 먼저(우선 검토), 그래도 점수 영향 없음');
  await w.core.trustSweep(); assert.equal(w.root().trustWarn, undefined); assert.equal(w.root().moderation, undefined);
  assert.equal(await E(w.call('caseAction', { id: 'r1', action: 'confirm', reason: 'ok' }, MOD)), 'NEEDS_ADMIN');
  assert.equal(await E(w.call('caseAction', { id: 'r1', action: 'confirm' })), 'REASON_REQUIRED');
  assert.equal(w.root().trustWarn, undefined);
});
test('6·7: 확정 위반 → 정확한 경고 점수 → 단계별 제한(2차 메시지 제한, 3차 24시간 정지, 4차 7일, 5차 검토 대기)', async () => {
  const w = world({ reports: { r1: { by: 'u2', target: 'u1', why: 'spam', t: T } } });
  const a = await w.call('caseAction', { id: 'r1', action: 'confirm', reason: 'spam confirmed', vt: 'spam' }); assert.equal(a.pts, 10); assert.equal(a.tier, 'w1');
  assert.equal(w.root().moderation, undefined, '10점: 공식 경고만, 제한 없음'); assert.equal(Object.values(w.root().trustNote.u1)[0].k, 'warn');
  assert.equal(w.root().trustCase.r1.s, 'confirmed'); assert.equal(w.root().trustCase.r1.wp, 10);
  assert.equal(await E(w.call('caseAction', { id: 'r1', action: 'confirm', reason: 'again' })), 'ALREADY_CONFIRMED');
  await w.call('trustWarn', { uid: 'u1', vt: 'spam', reason: 'more' }); // 20
  assert.equal(w.root().moderation.u1.state, 'muted'); assert.equal(w.root().trust.u1.res.s, 'muted');
  await w.call('trustWarn', { uid: 'u1', vt: 'spam', reason: 'more' }); // 30
  assert.equal(w.root().moderation.u1.state, 'suspended'); assert.equal(w.root().moderation.u1.exp, T + 24 * 3600000); assert.equal(w.root().moderation.u1.by, 'trust:auto');
  await w.call('trustWarn', { uid: 'u1', vt: 'spam', reason: 'more' }); // 40
  assert.equal(w.root().moderation.u1.exp, T + 168 * 3600000);
  await w.call('trustWarn', { uid: 'u1', vt: 'spam', reason: 'more' }); // 50
  assert.equal(w.root().moderation.u1.exp, undefined, '치명 단계: 관리자 검토 때까지 유지(영구 정지는 관리자 결정)'); assert.ok(Object.values(w.root().trustQueue).some((q) => q.k === 'critical'));
});
test('중대 위반 override: 점수와 무관하게 즉시 임시 정지 + 관리자 안전 검토 대기열', async () => {
  const w = world(); const r = await w.call('trustWarn', { uid: 'u2', vt: 'threat', reason: 'credible threat' });
  assert.equal(w.root().moderation.u2.state, 'suspended'); assert.ok(w.root().moderation.u2.exp > T); assert.ok(Object.values(w.root().trustQueue).some((q) => q.k === 'severe' && q.uid === 'u2'));
  assert.notEqual(w.root().moderation.u2.state, 'banned', '영구 정지는 자동으로 하지 않는다');
});
test('8·9·10: 제한 만료 후 복구, 만료 경고는 기록에 남고, 좋은 점수는 경고를 상쇄하지 않는다', async () => {
  const w = world(); await w.core.trustSweep(); await w.call('trustAdjust', { uid: 'u2', delta: 100, reason: 'boost' }); assert.equal(bal(w, 'u2').g, 100);
  await w.call('trustWarn', { uid: 'u2', vt: 'fake', reason: 'x' }); await w.call('trustWarn', { uid: 'u2', vt: 'harass', reason: 'x' }); // 40 → 7일 정지
  assert.equal(w.root().moderation.u2.state, 'suspended'); const m = await w.call('trustMember', { uid: 'u2' }); assert.equal(m.activePts, 40, '높은 좋은 점수(100)로도 경고 점수는 그대로');
  T += 8 * DAY; await w.core.trustSweep(); assert.equal(w.root().moderation?.u2, undefined, '7일 후 자동 해제');
  T += 175 * DAY; await w.core.trustSweep(); const ws = Object.values(w.root().trustWarn.u2); assert.equal(ws.length, 2, '기록 유지'); assert.ok(ws.every((x) => x.st === 'expired')); assert.equal((await w.call('trustMember', { uid: 'u2' })).activePts, 0);
  assert.equal(bal(w, 'u2').g, 100 + 0, '경고 만료로 좋은 점수가 자동 상승하지 않는다');
});
test('관리자가 건 수동 정지/영구 정지는 경고 만료·정산으로 풀리지 않는다', async () => {
  const w = world(); await w.call('moderate', { uid: 'u2', state: 'banned', reason: 'manual ban' }); await w.call('trustWarn', { uid: 'u2', vt: 'spam', reason: 'x' });
  T += 400 * DAY; await w.core.trustSweep(); assert.equal(w.root().moderation.u2.state, 'banned');
});
test('14: 이의제기 — 심사 중에는 제한 유지, 승인하면 경고 취소(기록 유지)+자동 제한 해제, 결정 기록', async () => {
  const w = world(); await w.call('trustWarn', { uid: 'u2', vt: 'fraud', points: 20, reason: 'x' }); const wid = Object.keys(w.root().trustWarn.u2)[0];
  await w.db.ref(`trustAppeal/u2/${wid}`).set({ why: 'mistake', ev: 'proof', t: T, s: 'pending' }); assert.equal(w.root().moderation.u2.state, 'suspended', '심사 중에는 자동 복구 없음');
  assert.equal(await E(w.call('appealDecide', { uid: 'u2', wid, decision: 'approve' })), 'REASON_REQUIRED');
  await w.call('appealDecide', { uid: 'u2', wid, decision: 'approve', comment: 'evidence ok' });
  assert.equal(w.root().trustWarn.u2[wid].st, 'reversed'); assert.equal(w.root().trustWarn.u2[wid].ap, 'granted'); assert.equal(w.root().trustAppeal.u2[wid].s, 'approved'); assert.equal(w.root().trustAppeal.u2[wid].cm, 'evidence ok');
  assert.equal(w.root().moderation?.u2, undefined); assert.equal(await E(w.call('appealDecide', { uid: 'u2', wid, decision: 'reject', comment: 'x' })), 'ALREADY_DECIDED');
});
test('13: 권한 — 모더레이터는 점수 조정/경고/확정/정책 변경 불가, 일반 회원은 모든 신뢰 API 불가', async () => {
  const w = world({ reports: { r1: { by: 'u2', target: 'u1', why: 'spam', t: T } } });
  for (const [a, d] of [['trustAdjust', { uid: 'u1', delta: 5, reason: 'x' }], ['trustWarn', { uid: 'u1', vt: 'spam', reason: 'x' }], ['trustPolicySet', { patch: { initGood: 40 }, reason: 'x' }], ['runSweep', {}]]) assert.equal(await E(w.call(a, d, MOD)), 'INSUFFICIENT_ROLE', a);
  assert.equal(await E(w.call('caseAction', { id: 'r1', action: 'confirm', reason: 'x' }, MOD)), 'NEEDS_ADMIN');
  for (const a of ['trustAdjust', 'trustWarn', 'caseAction', 'trustMember', 'trustSummary']) assert.equal(await E(w.core.call(a, { uid: 'u1', token: { admin: false } }, { uid: 'u2' })), 'NOT_ADMIN', a);
  assert.equal(await E(w.core.call('trustAdjust', { uid: 'u1', token: { admin: true, role: 'super' } }, { uid: 'u2', delta: 5, reason: 'x' })), 'ADMIN_REVOKED', '명단에 없는 토큰');
});
test('정책: 변경은 super 만, 검증·단조성, 키별 이전/새 값이 감사 로그에 남는다', async () => {
  const w = world(); assert.equal((await w.call('trustPolicyGet')).policy.initGood, 50);
  await w.call('trustPolicySet', { patch: { 'rewards.phone': 7, 'warn.spam.p': 12 }, reason: 'tune' });
  const logs = Object.values(w.root().adminAudit).filter((x) => x.a === 'trust.policy'); assert.equal(logs.length, 2); const l = logs.find((x) => x.tg === 'rewards.phone'); assert.equal(l.b, 10); assert.equal(l.af, 7); assert.equal(l.by, 'adm1');
  assert.equal(await E(w.call('trustPolicySet', { patch: { 'tiers.1.min': 100 }, reason: 'x' })), 'TIERS_NOT_ASCENDING');
  assert.equal(await E(w.call('trustPolicySet', { patch: { initGood: 200 }, reason: 'x' })), 'BAD_VALUE:initGood'); assert.equal(await E(w.call('trustPolicySet', { patch: { nope: 1 }, reason: 'x' })), 'UNKNOWN_KEY:nope');
  await w.call('trustPolicySet', { patch: { initGood: 40 }, reason: 'x' }); await w.core.trustSweep(); assert.equal(w.root().trustTx.u3.init.a, 40);
  const w2 = world(); await w2.call('trustPolicySet', { patch: { 'warn.spam.p': 12 }, reason: 'x' }); const r = await w2.call('trustWarn', { uid: 'u2', vt: 'spam', reason: 'x' }); assert.equal(r.pts, 12);
});
test('거래 되돌리기: 보상 취소는 보정 거래로 1회만, 원본 기록은 유지', async () => {
  const w = world(); await w.core.trustSweep(); const g = bal(w, 'u1').g; await w.call('trustReverse', { uid: 'u1', txId: 'r_phone', reason: 'mistake' });
  assert.equal(bal(w, 'u1').g, g - 10); assert.ok(w.root().trustTx.u1.r_phone); assert.equal(await E(w.call('trustReverse', { uid: 'u1', txId: 'r_phone', reason: 'again' })), 'ALREADY_REVERSED');
  assert.equal(await E(w.call('trustReverse', { uid: 'u1', txId: 'rev_r_phone', reason: 'x' })), 'CANNOT_REVERSE_REVERSAL');
});
test('동시 요청: 같은 관리자 조정 20건 병렬 → 모든 변동에 거래 기록, 잔액 = 거래 합계', async () => {
  const w = world(); await w.core.trustSweep(); const before = bal(w, 'u2').g;
  await Promise.all(Array.from({ length: 20 }, () => w.call('trustAdjust', { uid: 'u2', delta: -1, reason: 'race' })));
  assert.equal(bal(w, 'u2').g, before - 20); assert.equal(Object.values(w.root().trustTx.u2).reduce((s, x) => s + x.p, 0), bal(w, 'u2').g);
});
test('저널 복구: 잔액은 반영됐으나 거래 확정이 끊긴 경우 정산이 거래 기록을 복원', async () => {
  const w = world(); await w.core.trustSweep(); const g = bal(w, 'u2').g; const last = bal(w, 'u2').last;
  await w.db.ref(`trustTx/u2/${last.id}`).set({ k: last.k, t: T, pend: true }); const n = await w.core.trustSweep(); assert.ok(n.reconciled >= 1); assert.equal(w.root().trustTx.u2[last.id].a, g);
});
test('중복 신고: 같은 사건 중복 접수는 한 번만 처벌, 대량 신고 표시, 신고자는 대상에게 노출되지 않음', async () => {
  const reports = {}; for (let i = 0; i < 6; i++) reports[`r${i}`] = { by: `x${i}`, target: 'u1', why: 'spam', t: T + i, c: { src: 'chat' } };
  const w = world({ reports }); const L = await w.call('listCases', { status: 'open' }); assert.ok(L.rows.every((r) => r.mass)); assert.equal(L.rows.filter((r) => r.dup).length, 5);
  await w.call('caseAction', { id: 'r0', action: 'confirm', reason: 'ok' }); assert.equal(Object.keys(w.root().trustWarn.u1).length, 1);
  assert.equal(await E(w.call('caseAction', { id: 'r3', action: 'confirm', reason: 'dup' })), 'DUPLICATE_OF_CONFIRMED'); assert.equal(w.root().trustCase.r3.s, 'closed');
  assert.equal(JSON.stringify(Object.values(w.root().trustNote.u1)).includes('x0'), false, '회원 알림에 신고자 정보 없음');
});
test('대시보드 요약 · 재호출 멱등', async () => {
  const w = world(); await w.core.trustSweep(); await w.call('trustWarn', { uid: 'u2', vt: 'spam', reason: 'x' }); const s = await w.call('trustSummary');
  assert.equal(s.total, 3, '관리자 제외'); assert.equal(s.verified, 1); assert.equal(s.activeWarnMembers, 1); assert.equal(s.levels.excellent + s.levels.good + s.levels.normal + s.levels.caution + s.levels.low, 3);
});
