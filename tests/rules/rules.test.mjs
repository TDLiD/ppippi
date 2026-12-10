// ⚠ 미실행 상태로 제공: Firebase Emulator(JAR)는 인터넷이 열린 PC 에서만 내려받을 수 있다.
// 실행:  npm i -D firebase-tools @firebase/rules-unit-testing firebase   →   npm run test:rules
import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { ref, set, get, update, query, orderByChild, startAt, endAt, equalTo, limitToFirst, limitToLast } from 'firebase/database';

let env;
const NOW = () => Date.now();
const chatId = 'alice_bob'; // pairId(a,b) = 정렬된 uid 를 '_' 로 연결
before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-ppippi', database: { host: '127.0.0.1', port: 9000, rules: readFileSync('firebase/database.rules.json', 'utf8') } });
});
after(() => env?.cleanup());
beforeEach(async () => {
  await env.clearDatabase();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.database();
    await set(ref(db, `chats/${chatId}`), { a: 'alice', f: 'bob', members: { alice: true, bob: true }, t: 1 });
    await set(ref(db, `userChats/alice/${chatId}`), { w: 'bob', n: 'Bob', e: 'm01', t: 1, l: '' });
    await set(ref(db, `userChats/bob/${chatId}`), { w: 'alice', n: 'Alice', e: 'f01', t: 1, l: '' });
    await set(ref(db, 'friends/alice/bob'), { n: 'Bob', e: 'm01', t: 1 });
    await set(ref(db, 'friends/bob/alice'), { n: 'Alice', e: 'f01', t: 1 });
  });
});
const as = (uid) => env.authenticatedContext(uid).database();

test('메시지: 일반 전송 허용 / 만남 카드(k=meet) 허용 / 임의 필드 거부', async () => {
  const db = as('alice');
  await assertSucceeds(set(ref(db, `messages/${chatId}/m1`), { u: 'alice', x: 'hi', t: NOW() }));
  await assertSucceeds(set(ref(db, `messages/${chatId}/m2`), { u: 'alice', x: '📅 2030-01-01 10:00 · cafe', t: NOW(), k: 'meet', mt: NOW() + 1e6, mp: 'cafe', mla: -6.2, mlo: 106.8 }));
  await assertFails(set(ref(db, `messages/${chatId}/m3`), { u: 'alice', x: 'hi', t: NOW(), evil: 1 }));
  await assertFails(set(ref(db, `messages/${chatId}/m4`), { u: 'alice', x: 'hi', t: NOW(), k: 'other' }));
});
test('차단: 차단한/당한 사람 모두 메시지 전송 불가, 상대가 내 채팅 목록 갱신 불가', async () => {
  await env.withSecurityRulesDisabled((c) => set(ref(c.database(), 'blocks/alice/bob'), true));
  await assertFails(set(ref(as('bob'), `messages/${chatId}/m1`), { u: 'bob', x: 'hi', t: NOW() }));
  await assertFails(set(ref(as('alice'), `messages/${chatId}/m1`), { u: 'alice', x: 'hi', t: NOW() }));
  await assertFails(update(ref(as('bob'), `userChats/alice/${chatId}`), { l: 'x', t: NOW() }));
});
test('차단 연쇄 정리: 한 번의 update 로 양쪽 친구/공유/요청/인사 삭제 + 채팅 숨김(h)', async () => {
  await env.withSecurityRulesDisabled(async (c) => { const d = c.database(); await set(ref(d, 'shares/bob/alice'), { la: 1, lo: 1, t: NOW(), x: -1 }); await set(ref(d, 'waves/bob/alice'), { n: 'A', e: 'f01', t: NOW() }); await set(ref(d, 'friendRequests/alice/bob'), { n: 'B', e: 'm01', t: NOW() }); });
  const db = as('alice');
  await assertSucceeds(update(ref(db), {
    'blocks/alice/bob': true, 'waves/alice/bob': null, 'waves/bob/alice': null, 'friendRequests/alice/bob': null, 'friendRequests/bob/alice': null,
    'friends/alice/bob': null, 'friends/bob/alice': null, 'shares/alice/bob': null, 'shares/bob/alice': null, [`userChats/alice/${chatId}/h`]: NOW(),
  }));
  await env.withSecurityRulesDisabled(async (c) => { const d = c.database(); assert.equal((await get(ref(d, 'friends/bob/alice'))).exists(), false); assert.equal((await get(ref(d, 'shares/bob/alice'))).exists(), false); assert.equal((await get(ref(d, 'waves/bob/alice'))).exists(), false); });
});
test('신고: 컨텍스트 저장 허용, 같은 대상 24시간 내 재신고 거부, 자기 자신 신고 거부, 임의 필드 거부', async () => {
  const db = as('alice');
  const rec = { by: 'alice', target: 'bob', why: 'spam', t: NOW(), c: { src: 'chat', n: 'Bob', gd: 'm' }, m: [{ x: 'buy now', t: NOW() }] };
  await assertSucceeds(update(ref(db), { 'reports/r1': rec, 'reportIdx/bob/alice': NOW() }));
  await assertFails(update(ref(db), { 'reports/r2': rec, 'reportIdx/bob/alice': NOW() }));
  await assertFails(update(ref(as('carol')), { 'reports/r3': { ...rec, by: 'carol', target: 'carol' } }));
  await assertFails(update(ref(as('dave')), { 'reports/r4': { ...rec, by: 'dave', c: { src: 'chat', evil: 1 } }, 'reportIdx/bob/dave': NOW() }));
});
test('사진: 본인만 쓰기, 30초 내 연속 교체 거부', async () => {
  const photo = { d: 'data:image/jpeg;base64,AAAA', t: NOW() };
  await assertSucceeds(set(ref(as('alice'), 'photos/alice'), photo));
  await assertFails(set(ref(as('alice'), 'photos/alice'), { ...photo, t: NOW() }));
  await assertFails(set(ref(as('bob'), 'photos/alice'), photo));
});
test('친구 해제: 양쪽 + 공유 + 요청 삭제', async () => {
  await env.withSecurityRulesDisabled((c) => set(ref(c.database(), 'shares/bob/alice'), { la: 1, lo: 1, t: NOW(), x: -1 }));
  await assertSucceeds(update(ref(as('alice')), { 'friends/alice/bob': null, 'friends/bob/alice': null, 'shares/alice/bob': null, 'shares/bob/alice': null, 'friendRequests/alice/bob': null, 'friendRequests/bob/alice': null }));
});

// ── v5.9.0: 위치·접속자 조회 범위, 사진 게이트, 가입 시각, 신규 계정 메시지 ──
test('v5.9 locations: 격자 prefix 쿼리(limit ≤ 60)만 읽을 수 있다', async () => {
  const db = as('bob');
  await assertSucceeds(get(query(ref(db, 'locations'), orderByChild('g'), startAt('qqg'), endAt('qqg'), limitToFirst(60))));
  await assertFails(get(ref(db, 'locations'))); // 전체 덤프
  await assertFails(get(query(ref(db, 'locations'), orderByChild('g'), startAt('qqg'), limitToFirst(61))));
  await assertFails(get(query(ref(db, 'locations'), orderByChild('g'), startAt('qq'), limitToFirst(60))));
  await assertFails(get(query(ref(db, 'locations'), orderByChild('t'), startAt(1), limitToFirst(60))));
});
test('v5.9 online: 접속 순/국가별 상위 200 만', async () => {
  const db = as('bob');
  await assertSucceeds(get(query(ref(db, 'online'), orderByChild('t'), limitToLast(100))));
  await assertSucceeds(get(query(ref(db, 'online'), orderByChild('cc'), equalTo('ID'), limitToFirst(100))));
  await assertFails(get(ref(db, 'online')));
  await assertFails(get(query(ref(db, 'online'), orderByChild('t'), limitToLast(5000))));
});
test('v5.9 photos: photoGate 가 켜지면 승인된 사진만 남에게 보인다', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => { const d = ctx.database(); await set(ref(d, 'photos/alice'), { d: 'data:image/jpeg;base64,AAAA', t: 1 }); });
  await assertSucceeds(get(ref(as('bob'), 'photos/alice'))); // 게이트 꺼짐 = 기존 동작
  await env.withSecurityRulesDisabled(async (ctx) => { await set(ref(ctx.database(), 'settings/public/photoGate'), true); });
  await assertFails(get(ref(as('bob'), 'photos/alice')));
  await assertSucceeds(get(ref(as('alice'), 'photos/alice')));
  await env.withSecurityRulesDisabled(async (ctx) => { await set(ref(ctx.database(), 'photoReview/alice'), { s: 'ok', t: 1 }); });
  await assertSucceeds(get(ref(as('bob'), 'photos/alice')));
});
test('v5.9 users/c: 과거 시각으로 만들거나 나중에 바꿀 수 없다', async () => {
  await assertFails(set(ref(as('carol'), 'users/carol'), { n: 'C', e: 'f01', c: NOW() - 3 * 86400e3 }));
  await assertSucceeds(set(ref(as('carol'), 'users/carol'), { n: 'C', e: 'f01', c: NOW() }));
  await assertFails(update(ref(as('carol'), 'users/carol'), { c: NOW() - 30 * 86400e3 }));
});
test('v5.9 messages: 가입 24시간 이내 계정은 링크·연락처 문구를 보낼 수 없다', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => { await set(ref(ctx.database(), 'users/alice'), { n: 'A', e: 'f01', c: NOW() - 3600e3 }); });
  await assertSucceeds(set(ref(as('alice'), `messages/${chatId}/m1`), { u: 'alice', x: '안녕하세요', t: NOW() }));
  await assertFails(set(ref(as('alice'), `messages/${chatId}/m2`), { u: 'alice', x: 'https://example.com', t: NOW() }));
  await assertFails(set(ref(as('alice'), `messages/${chatId}/m3`), { u: 'alice', x: '연락처 0812-3456-7890', t: NOW() }));
});
