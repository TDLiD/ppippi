// 보안 규칙 시뮬레이터 기반 테스트(Node 단독). 공식 Emulator 테스트(rules.test.mjs)를 대체하지 않는다.
import test from 'node:test'; import assert from 'node:assert/strict'; import { makeSim } from './sim.mjs';
const S = makeSim(); const NOW = 1_800_000_000_000;
const ADM = { uid: 'adm', token: { admin: true, role: 'super' } }; const MOD = { uid: 'mod', token: { admin: true, role: 'moderator' } }; const U = (uid) => ({ uid, token: { firebase: { sign_in_provider: 'password' } } });
const base = () => ({ adminRoster: { adm: { id: 'a', role: 'super' }, mod: { id: 'm', role: 'moderator' } }, users: { alice: { n: 'A', e: 'f01' }, bob: { n: 'B', e: 'm01' } },
  chats: { alice_bob: { a: 'alice', f: 'bob', members: { alice: true, bob: true }, t: 1 } }, friends: { alice: { bob: { t: 1 } }, bob: { alice: { t: 1 } } },
  trust: { alice: { g: 50, lv: 'normal', v: 1 } }, trustWarn: { alice: { w1: { vt: 'spam', p: 10, st: 'active', t: NOW - 1000 } } } });
const ok = (r) => assert.equal(r.ok, true, r.why); const no = (r) => assert.equal(r.ok, false, '허용되면 안 됨');

test('★ 회원은 자기 Good Points 를 어떤 방식으로도 바꿀 수 없다(콘솔에서 100 으로 설정 시도)', () => {
  const db = base();
  no(S.write(db, U('alice'), { 'trust/alice/g': 100 }, NOW)); no(S.write(db, U('alice'), { 'trust/alice': { g: 100, lv: 'excellent', v: 2 } }, NOW));
  no(S.write(db, U('alice'), { 'trust': { alice: { g: 100, lv: 'excellent' } } }, NOW)); no(S.write(db, U('alice'), { '': { trust: { alice: { g: 100, lv: 'excellent' } } } }, NOW));
  no(S.write(db, U('alice'), { 'trustPub/alice': { lv: 'excellent', vf: true, g: 100 } }, NOW)); no(S.write(db, U('alice'), { 'trustTx/alice/x': { k: 'admin+', t: NOW, p: 50 } }, NOW));
  no(S.write(db, U('alice'), { 'trust/alice/last': { id: 'x', k: 'x', t: NOW } }, NOW)); no(S.write(db, U('bob'), { 'trust/alice/g': 0 }, NOW));
  no(S.write(db, { uid: 'alice', token: { admin: false, role: 'super' } }, { 'trust/alice/g': 100 }, NOW)); // 클라이언트가 만든 admin 표시는 무의미(서버 클레임만)
  no(S.write(db, { uid: 'alice', token: { admin: true, role: 'super' } }, { 'trust/alice/g': 100 }, NOW)); // 클레임을 위조해도 서버 명단(adminRoster)에 없으면 거부
  no(S.write(db, null, { 'trust/alice/g': 100 }, NOW));
});
test('★ 경고·제재·이의 결과·사례·정책도 회원은 쓸 수 없다', () => {
  const db = base();
  no(S.write(db, U('alice'), { 'trustWarn/alice/w1/st': 'reversed' }, NOW)); no(S.write(db, U('alice'), { 'trustWarn/alice/w1': null }, NOW)); no(S.write(db, U('alice'), { 'moderation/alice': null }, NOW));
  no(S.write(db, U('bob'), { 'trustWarn/bob/n1': { vt: 'spam', p: 10, st: 'active', t: NOW } }, NOW)); no(S.write(db, U('alice'), { 'trustCase/r1': { s: 'confirmed' } }, NOW)); no(S.write(db, U('alice'), { 'trustPolicy/initGood': 100 }, NOW));
  no(S.write(db, U('alice'), { 'trustNote/alice/n1': { k: 'reward', t: NOW, p: 10 } }, NOW)); no(S.write(db, U('alice'), { 'trustQueue/q': { k: 'x', uid: 'alice', t: NOW } }, NOW));
});
test('관리자 클레임+명단이면 쓸 수 있고, 모더레이터는 점수/경고/정책 불가, 정책은 super 만', () => {
  const db = base(); ok(S.write(db, ADM, { 'trust/alice': { g: 60, lv: 'normal', v: 2 }, 'trustTx/alice/t1': { k: 'admin+', t: NOW, p: 10, b: 50, a: 60 } }, NOW));
  no(S.write(db, MOD, { 'trust/alice/g': 60 }, NOW)); no(S.write(db, MOD, { 'trustWarn/alice/w2': { vt: 'spam', p: 10, st: 'active', t: NOW } }, NOW)); ok(S.write(db, MOD, { 'trustCase/r1': { s: 'review', as: 'mod' } }, NOW));
  ok(S.write(db, ADM, { 'trustPolicy/initGood': 40 }, NOW)); no(S.write(db, { ...ADM, token: { admin: true, role: 'admin' } }, { 'trustPolicy/initGood': 40 }, NOW));
  no(S.write(db, ADM, { 'trust/alice/g': 101 }, NOW)); no(S.write(db, ADM, { 'trust/alice/g': -1 }, NOW)); no(S.write(db, ADM, { 'trust/alice/evil': 1 }, NOW));
});
test('거래 기록(trustTx)은 확정 후 수정·삭제할 수 없다(대기 표식만 교체 가능) — 감사 위·변조 방지', () => {
  let db = base(); db = S.write(db, ADM, { 'trustTx/alice/t1': { k: 'init', t: NOW, pend: true } }, NOW).db;
  ok(S.write(db, ADM, { 'trustTx/alice/t1': { k: 'init', t: NOW, p: 50, b: 0, a: 50 } }, NOW)); db = S.write(db, ADM, { 'trustTx/alice/t1': { k: 'init', t: NOW, p: 50, b: 0, a: 50 } }, NOW).db;
  no(S.write(db, ADM, { 'trustTx/alice/t1': null }, NOW)); no(S.write(db, ADM, { 'trustTx/alice/t1/p': 99 }, NOW));
});
test('읽기: 본인 평판·경고·거래만. 남의 것/공개노드 외 접근 불가. 공개 노드에는 징계 정보가 들어갈 수 없다', () => {
  const db = base();
  assert.equal(S.read(db, U('alice'), 'trust/alice', NOW), true); assert.equal(S.read(db, U('bob'), 'trust/alice', NOW), false); assert.equal(S.read(db, U('bob'), 'trustWarn/alice', NOW), false);
  assert.equal(S.read(db, U('alice'), 'trustWarn/alice', NOW), true); assert.equal(S.read(db, U('bob'), 'trustTx/alice', NOW), false); assert.equal(S.read(db, U('alice'), 'trustWarn', NOW), false);
  assert.equal(S.read(db, U('bob'), 'trustPub/alice', NOW), true); assert.equal(S.read(db, U('bob'), 'trustNote/alice', NOW), false); assert.equal(S.read(db, U('bob'), 'trustCase/r1', NOW), false);
  assert.equal(S.read(db, U('bob'), 'reports', NOW), false); assert.equal(S.read(db, ADM, 'trustWarn/alice', NOW), true);
  no(S.write(db, ADM, { 'trustPub/alice': { lv: 'normal', vf: false, warn: 30 } }, NOW)); // 공개 노드에 경고 점수 필드 불가
});
test('이의제기: 본인 경고에 한해 1회 pending 생성만, 결정 필드·타인 경고·기한 초과·수정은 불가', () => {
  let db = base(); const a = { why: 'mistake', ev: 'x', t: NOW, s: 'pending' };
  ok(S.write(db, U('alice'), { 'trustAppeal/alice/w1': a }, NOW)); no(S.write(db, U('alice'), { 'trustAppeal/alice/w1': { ...a, s: 'approved' } }, NOW));
  no(S.write(db, U('alice'), { 'trustAppeal/alice/w1': { ...a, by: 'x', cm: 'ok' } }, NOW)); no(S.write(db, U('bob'), { 'trustAppeal/alice/w1': a }, NOW)); no(S.write(db, U('alice'), { 'trustAppeal/alice/zz': a }, NOW), '존재하지 않는 경고');
  no(S.write(db, U('alice'), { 'trustAppeal/alice/w1': { ...a, why: '' } }, NOW)); no(S.write(db, U('alice'), { 'trustAppeal/alice/w1': a }, NOW + 15 * 86400000), '기한(14일) 초과');
  db = S.write(db, U('alice'), { 'trustAppeal/alice/w1': a }, NOW).db; no(S.write(db, U('alice'), { 'trustAppeal/alice/w1/s': 'approved' }, NOW)); no(S.write(db, U('alice'), { 'trustAppeal/alice/w1': { ...a, why: 'changed' } }, NOW)); no(S.write(db, U('alice'), { 'trustAppeal/alice/w1': null }, NOW));
  ok(S.write(db, ADM, { 'trustAppeal/alice/w1': { ...a, s: 'approved', by: 'adm', dt: NOW, cm: 'ok' } }, NOW));
});
test('피드백: 1:1 대화 상대(친구)에게만, 대화당 1회, 자기 자신·그룹·비친구·잘못된 카테고리 불가', () => {
  let db = base(); const f = { to: 'bob', c: 'friendly,meet', t: NOW };
  ok(S.write(db, U('alice'), { 'trustFb/alice_bob/alice': f }, NOW)); no(S.write(db, U('alice'), { 'trustFb/alice_bob/alice': { ...f, to: 'alice' } }, NOW)); no(S.write(db, U('alice'), { 'trustFb/alice_bob/alice': { ...f, c: 'hax' } }, NOW));
  no(S.write(db, U('bob'), { 'trustFb/alice_bob/alice': f }, NOW), '남의 이름으로'); no(S.write(db, U('carol'), { 'trustFb/alice_bob/carol': { ...f, to: 'bob' } }, NOW), '대화 참여자 아님');
  db = S.write(db, U('alice'), { 'trustFb/alice_bob/alice': f }, NOW).db; no(S.write(db, U('alice'), { 'trustFb/alice_bob/alice': { ...f, c: 'honest' } }, NOW), '두 번째 제출/수정');
  const db2 = base(); delete db2.friends.alice.bob; no(S.write(db2, U('alice'), { 'trustFb/alice_bob/alice': f }, NOW), '친구 아님');
  const db3 = base(); db3.chats.alice_bob.g = true; no(S.write(db3, U('alice'), { 'trustFb/alice_bob/alice': f }, NOW), '그룹');
  const db4 = base(); db4.moderation = { alice: { state: 'suspended', t: 1 } }; no(S.write(db4, U('alice'), { 'trustFb/alice_bob/alice': f }, NOW), '정지 중');
});
test('신고 접수(reports)는 점수 노드를 건드리지 못한다 + 설명(d) 허용', () => {
  const db = base(); const rec = { by: 'alice', target: 'bob', why: 'harass', t: NOW, d: 'x'.repeat(300) };
  ok(S.write(db, U('alice'), { 'reports/r1': rec, 'reportIdx/bob/alice': NOW }, NOW)); no(S.write(db, U('alice'), { 'reports/r1': { ...rec, d: 'x'.repeat(301) } }, NOW));
  no(S.write(db, U('alice'), { 'reports/r1': rec, 'trust/bob/g': 0 }, NOW), '신고와 함께 상대 점수 변경 시도');
});
test('제재 규칙: 만료(exp) 존중 — 정지 중 메시지 거부, 만료 후 허용, muted 는 메시지 불가·열람 가능, banned 는 만료 없이 거부', () => {
  const msg = { u: 'alice', x: 'hi', t: NOW }; const w = (db, now = NOW) => S.write(db, U('alice'), { 'messages/alice_bob/m1': msg }, now);
  ok(w(base())); const mk = (state, exp) => ({ ...base(), moderation: { alice: { state, t: 1, ...(exp ? { exp } : {}) } } });
  no(w(mk('suspended', NOW + 1000))); ok(w(mk('suspended', NOW - 1000))); no(w(mk('suspended'))); no(w(mk('muted', NOW + 1000))); ok(w(mk('muted', NOW - 1000))); no(w(mk('banned')));
  assert.equal(S.read(mk('muted'), U('alice'), 'messages/alice_bob', NOW), true, 'muted 도 읽기는 가능');
});
test('모더레이터는 muted/suspended 를 직접 쓸 수 없다(검토/제한까지만)', () => {
  const db = base(); no(S.write(db, MOD, { 'moderation/alice': { state: 'muted', t: NOW } }, NOW)); ok(S.write(db, MOD, { 'moderation/alice': { state: 'review', t: NOW } }, NOW)); ok(S.write(db, ADM, { 'moderation/alice': { state: 'muted', t: NOW, by: 'trust:auto' } }, NOW));
});

// ── 기존 규칙 회귀(시뮬레이터 신뢰도 확인 + 기존 기능 보존) ──
test('기존 기능 보존: 프로필 본인만, 메시지 전송, 신고 24시간 1회, 차단 시 전송 불가', () => {
  const db = base(); ok(S.write(db, U('alice'), { 'users/alice/b': 'hello' }, NOW)); no(S.write(db, U('bob'), { 'users/alice/b': 'hacked' }, NOW)); ok(S.write(db, U('alice'), { 'messages/alice_bob/m1': { u: 'alice', x: 'hi', t: NOW } }, NOW));
  no(S.write(db, U('alice'), { 'messages/alice_bob/m1': { u: 'alice', x: 'hi', t: NOW, evil: 1 } }, NOW));
  const rec = { by: 'alice', target: 'bob', why: 'spam', t: NOW }; const d2 = S.write(db, U('alice'), { 'reports/r1': rec, 'reportIdx/bob/alice': NOW }, NOW).db; no(S.write(d2, U('alice'), { 'reports/r2': rec, 'reportIdx/bob/alice': NOW + 1000 }, NOW + 1000));
  const d3 = { ...base(), blocks: { alice: { bob: true } } }; no(S.write(d3, U('bob'), { 'messages/alice_bob/m1': { u: 'bob', x: 'hi', t: NOW } }, NOW));
});
