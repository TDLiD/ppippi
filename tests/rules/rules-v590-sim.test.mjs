// v5.9.0: 위치·접속자 조회 범위 제한, 사진 승인 게이트, 가입 시각 불변, 신규 계정 연락처 문구 서버 차단. (근사 시뮬레이터 — 최종 확인은 npm run test:rules)
import test from 'node:test'; import assert from 'node:assert/strict'; import { makeSim } from './sim.mjs';
const S = makeSim(); const NOW = 1_800_000_000_000; const DAY = 86400e3;
const U = (uid) => ({ uid, token: { firebase: { sign_in_provider: 'password' } } });
const ADMIN = { uid: 'adm', token: { admin: true, role: 'super', firebase: { sign_in_provider: 'password' } } };
const ok = (r) => assert.equal(r.ok ?? r, true, r.why); const no = (r) => assert.equal(r.ok ?? r, false, '허용되면 안 됨');
const chat = { chats: { c1: { a: 'alice', f: 'bob', members: { alice: true, bob: true } } } };
const dbWith = (c) => ({ users: { alice: { n: 'A', e: 'f01', ...(c === undefined ? {} : { c }) }, bob: { n: 'B', e: 'm01', c: NOW - 10 * DAY } }, ...chat });
const msg = (x) => ({ u: 'alice', x, t: NOW });

test('locations: 격자 prefix(3자 이상) + limitToFirst ≤ 60 인 쿼리만 허용, 전체 덤프·넓은 쿼리 거부', () => {
  const db = { users: {} };
  ok(S.read(db, U('bob'), 'locations', NOW, { orderByChild: 'g', startAt: 'qqg', endAt: 'qqg', limitToFirst: 60 }));
  ok(S.read(db, U('bob'), 'locations', NOW, { orderByChild: 'g', startAt: 'qqguy3', limitToFirst: 60 }));
  no(S.read(db, U('bob'), 'locations', NOW)); // 쿼리 없이 통째로
  no(S.read(db, U('bob'), 'locations', NOW, { orderByChild: 'g', startAt: 'qqg', limitToFirst: 61 }));
  no(S.read(db, U('bob'), 'locations', NOW, { orderByChild: 'g', startAt: 'qq', limitToFirst: 60 })); // 너무 넓은 prefix
  no(S.read(db, U('bob'), 'locations', NOW, { orderByChild: 'g', limitToFirst: 60 })); // startAt 없음
  no(S.read(db, U('bob'), 'locations', NOW, { orderByChild: 't', startAt: 'qqg', limitToFirst: 60 })); // 다른 정렬 기준
  no(S.read(db, null, 'locations', NOW, { orderByChild: 'g', startAt: 'qqg', limitToFirst: 60 })); // 비로그인
  ok(S.read(db, ADMIN, 'locations', NOW)); // 운영자
  ok(S.read({ locations: { alice: { g: 'qqguy3' } } }, U('alice'), 'locations/alice', NOW)); // 내 위치 직접 읽기
  no(S.read({ locations: { alice: { g: 'qqguy3' } } }, U('bob'), 'locations/alice', NOW)); // 남의 위치 직접 읽기
});
test('online: 접속 순 상위 200 / 국가 지정 상위 200 만 허용', () => {
  const db = {};
  ok(S.read(db, U('bob'), 'online', NOW, { orderByChild: 't', limitToLast: 100 }));
  ok(S.read(db, U('bob'), 'online', NOW, { orderByChild: 'cc', equalTo: 'ID', limitToFirst: 100 }));
  no(S.read(db, U('bob'), 'online', NOW));
  no(S.read(db, U('bob'), 'online', NOW, { orderByChild: 't', limitToLast: 5000 }));
  no(S.read(db, U('bob'), 'online', NOW, { orderByChild: 'cc', limitToFirst: 100 })); // equalTo 없음
  ok(S.read(db, ADMIN, 'online', NOW));
});
test('photos: 게이트가 꺼져 있으면 기존대로, 켜지면 승인된 사진과 내 사진만 보인다', () => {
  const photos = { alice: { d: 'data:image/jpeg;base64,AAAA', t: NOW } };
  ok(S.read({ photos }, U('bob'), 'photos/alice', NOW)); // 기본(꺼짐) = 기존 동작
  const gated = { photos, settings: { public: { photoGate: true } } };
  no(S.read(gated, U('bob'), 'photos/alice', NOW)); // 미승인
  ok(S.read(gated, U('alice'), 'photos/alice', NOW)); // 본인
  ok(S.read({ ...gated, photoReview: { alice: { s: 'ok', t: NOW } } }, U('bob'), 'photos/alice', NOW)); // 승인됨
  no(S.read({ ...gated, photoReview: { alice: { s: 'removed', t: NOW } } }, U('bob'), 'photos/alice', NOW)); // 삭제 판정
});
test('users/c: 만들 때는 서버 시각 ±60초, 만든 뒤에는 바꿀 수 없다(가입 시각 위조로 신규 제한 회피 불가)', () => {
  const none = { users: {} };
  ok(S.write(none, U('alice'), { 'users/alice': { n: 'A', e: 'f01', c: NOW } }, NOW));
  no(S.write(none, U('alice'), { 'users/alice': { n: 'A', e: 'f01', c: NOW - 3 * DAY } }, NOW)); // 과거로 위조
  const mine = { users: { alice: { n: 'A', e: 'f01', c: NOW - 3600e3 } } };
  no(S.write(mine, U('alice'), { 'users/alice/c': NOW - 30 * DAY }, NOW)); // 나중에 바꾸기
  ok(S.write(mine, U('alice'), { 'users/alice/n': 'Alice' }, NOW)); // 다른 필드 수정은 그대로 가능
});
test('messages: 가입 24시간 이내 계정은 링크·전화·SNS 문구를 서버가 거부, 일반 대화·기존 계정·c 없는 계정은 통과', () => {
  const fresh = dbWith(NOW - 3600e3);
  const w = (db, x) => S.write(db, U('alice'), { 'messages/c1/m1': msg(x) }, NOW);
  ok(w(fresh, '안녕하세요 반갑습니다'));
  ok(w(fresh, 'Halo, apa kabar?'));
  ok(w(fresh, '3시에 만나요 ^^'));
  for (const bad of ['https://example.com 들어와', 'www.site.id', 'wa.me/62812', '연락처 0812-3456-7890', '번호 08123456789', 'DM Instagram', '카톡 주세요', 'me@mail.com', 'toko.com/jual', 'WHATSAPP 해요', 'Telegram']) no(w(fresh, bad));
  assert.equal(w(dbWith(NOW - 2 * DAY), 'https://example.com').ok, true); // 가입 24시간 지난 계정
  assert.equal(w(dbWith(undefined), 'https://example.com').ok, true); // c 없음(옛 계정) = 제한 안 함
  no(S.write(fresh, U('alice'), { 'messages/c1/m2': { u: 'bob', x: 'hi', t: NOW } }, NOW)); // 남 이름으로는 여전히 불가
});
test('eventJoin: 주최자도 인원 수(m)가 정원-1 에 도달한 모임은 더 승인할 수 없다', () => {
  const H = U('host'); const ev = (m) => ({ events: { e1: { h: 'host', cap: 3, m, t: 'x', g: 'qqguy3', at: NOW + DAY } }, eventJoin: { e1: { bob: { n: 'B', e: 'm01', s: 'req', t: NOW } } } });
  ok(S.write(ev(1), H, { 'eventJoin/e1/bob/s': 'ok' }, NOW)); // 정원 3 = 주최자 + 참가자 2명(m ≤ 2). 지금 m=1 이라 1명 더 승인 가능
  no(S.write(ev(2), H, { 'eventJoin/e1/bob/s': 'ok' }, NOW)); // 이미 정원
  ok(S.write(ev(2), H, { 'eventJoin/e1/bob': null }, NOW)); // 거절·삭제는 언제든
});

// v6.0.6: events 목록 쿼리(근처 g 접두 / 내가 연 모임 h)는 일반 사용자도 읽을 수 있어야 한다(목록이 빈 채로 보이던 버그)
test('v6.0.6 events 쿼리 읽기', () => {
  const db = { events: { e1: { h: 'alice', g: 'qqguy3', t: 'x' } } };
  ok(S.read(db, U('bob'), 'events', NOW, { orderByChild: 'g', startAt: 'qqgu', endAt: 'qqgu\uf8ff', limitToFirst: 30 }));
  ok(S.read(db, U('alice'), 'events', NOW, { orderByChild: 'h', equalTo: 'alice', limitToLast: 10 }));
  no(S.read(db, U('bob'), 'events', NOW, { orderByChild: 'h', equalTo: 'alice', limitToLast: 10 })); // 남의 모임을 h 로 훑는 것은 금지
  no(S.read(db, U('bob'), 'events', NOW)); // 전체 덤프 금지
  no(S.read(db, U('bob'), 'events', NOW, { orderByChild: 'g', startAt: 'qq', limitToFirst: 30 }));
});

test('v6.2.0 users/r·w: 그 시절 카드·배우고 싶은 언어 형식만 허용(users·locations·online)', () => {
  const base = { n: 'A', e: 'f01' };
  const put = (path, v, auth = U('alice')) => S.write({ users: {} }, auth, { [path]: v }, NOW);
  ok(put('users/alice', { ...base, r: '78s|학교 앞 음악다방', w: 'ko,id' }));
  ok(put('users/alice', { ...base, r: '05w|' }));
  no(put('users/alice', { ...base, r: '78x|abc' })); // 종류 아님
  no(put('users/alice', { ...base, r: '7s|abc' })); // 연도 1자리
  no(put('users/alice', { ...base, r: '78s|' + 'x'.repeat(31) })); // 한 줄 31자
  no(put('users/alice', { ...base, r: '78s|a|b' })); // 구분자 중복
  no(put('users/alice', { ...base, w: 'KO' })); // 대문자
  no(put('users/alice', { ...base, w: 'ko,id,en,ja,zh,ko' })); // 6개
  ok(put('locations/alice', { g: 'qqguy3', t: NOW, n: 'A', e: 'f01', r: '78s|x', w: 'ko' }));
  no(put('locations/alice', { g: 'qqguy3', t: NOW, n: 'A', e: 'f01', r: 'zzz' }));
  ok(put('online/alice', { cc: 'ID', t: NOW, n: 'A', e: 'f01', r: '78s|x', w: 'ko' }));
  no(put('online/alice', { cc: 'ID', t: NOW, n: 'A', e: 'f01', w: 'korean' }));
});
