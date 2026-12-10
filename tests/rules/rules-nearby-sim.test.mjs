// v5.7.1: 위치(locations)·인사(waves) 보안 규칙을 시뮬레이터(Node 단독)로 검증. ⚠ 공식 Emulator 가 아니라 근사 구현이므로
// 최종 확인은 PC 에서 `npm run test:rules`(Emulator) 로 한다.
import test from 'node:test'; import assert from 'node:assert/strict'; import { makeSim } from './sim.mjs';
const S = makeSim(); const NOW = 1_800_000_000_000;
const U = (uid) => ({ uid, token: { firebase: { sign_in_provider: 'anonymous' } } });
const ok = (r) => assert.equal(r.ok ?? r, true, r.why); const no = (r) => assert.equal(r.ok ?? r, false, '허용되면 안 됨');
const card = (o = {}) => ({ g: 'qqguy3', t: NOW, n: 'Alice', e: 'f01', ...o });
const base = () => ({ users: { alice: { n: 'A', e: 'f01' }, bob: { n: 'B', e: 'm01' } } });

test('위치: 본인만 쓰기, 로그인 필요, 격자는 정확히 6자리, 허용되지 않은 필드 거부', () => {
  const db = base();
  ok(S.write(db, U('alice'), { 'locations/alice': card() }, NOW));
  no(S.write(db, U('bob'), { 'locations/alice': card() }, NOW));
  no(S.write(db, null, { 'locations/alice': card() }, NOW));
  no(S.write(db, U('alice'), { 'locations/alice': card({ g: 'qqguy3x' }) }, NOW)); // 정밀 좌표(7자리 이상)는 서버에 못 올린다
  no(S.write(db, U('alice'), { 'locations/alice': card({ g: 'qq' }) }, NOW));
  no(S.write(db, U('alice'), { 'locations/alice': card({ lat: -6.2088, lng: 106.8456 }) }, NOW)); // 정확한 좌표 필드 금지
  no(S.write(db, U('alice'), { 'locations/alice': { g: 'qqguy3', t: NOW, n: 'A' } }, NOW)); // 필수 필드 누락
  no(S.write(db, U('alice'), { 'locations/alice': card({ t: NOW + 3600e3 }) }, NOW)); // 미래 시각
});
test('위치: 정지·차단·제한 상태와 점검·위치 끔 설정에서는 쓰기 거부, 단 숨기기(삭제)는 항상 가능', () => {
  const sus = { ...base(), moderation: { alice: { state: 'suspended', exp: NOW + 3600e3 } } };
  no(S.write(sus, U('alice'), { 'locations/alice': card() }, NOW));
  ok(S.write({ ...sus, locations: { alice: card() } }, U('alice'), { 'locations/alice': null }, NOW)); // 내 위치 숨기기
  const expired = { ...base(), moderation: { alice: { state: 'suspended', exp: NOW - 1 } } };
  ok(S.write(expired, U('alice'), { 'locations/alice': card() }, NOW)); // 기간 만료
  no(S.write({ ...base(), settings: { public: { maint: true } } }, U('alice'), { 'locations/alice': card() }, NOW));
  no(S.write({ ...base(), settings: { public: { loc: false } } }, U('alice'), { 'locations/alice': card() }, NOW));
});
test('위치: 로그인한 사람만 읽을 수 있다', () => {
  const db = { ...base(), locations: { alice: card() } };
  const Q = { orderByChild: 'g', startAt: 'qqg', limitToFirst: 60 }; ok(S.read(db, U('bob'), 'locations', NOW, Q)); no(S.read(db, null, 'locations', NOW, Q)); no(S.read(db, U('bob'), 'locations', NOW)); // v5.9: 전체 덤프(쿼리 없음) 금지
});
test('인사: 보낸 사람만 쓰기, 10분 쿨다운, 차단당하면 거부, 받는 사람만 읽기·지우기', () => {
  const w = (t) => ({ n: 'Alice', e: 'f01', t });
  const db = base();
  ok(S.write(db, U('alice'), { 'waves/bob/alice': w(NOW) }, NOW));
  no(S.write(db, U('carol'), { 'waves/bob/alice': w(NOW) }, NOW)); // 제3자는 남의 이름으로 보낼 수 없다
  const sent = { ...db, waves: { bob: { alice: w(NOW) } } };
  no(S.write(sent, U('alice'), { 'waves/bob/alice': w(NOW + 60e3) }, NOW + 60e3)); // 1분 뒤 재전송
  ok(S.write(sent, U('alice'), { 'waves/bob/alice': w(NOW + 601e3) }, NOW + 601e3)); // 10분 지난 뒤
  ok(S.write(sent, U('bob'), { 'waves/bob/alice': null }, NOW)); // 받은 사람이 거절(삭제)
  ok(S.write(sent, U('alice'), { 'waves/bob/alice': null }, NOW)); // 보낸 사람이 취소
  no(S.write({ ...db, blocks: { bob: { alice: true } } }, U('alice'), { 'waves/bob/alice': w(NOW) }, NOW)); // 차단당함
  ok(S.read(sent, U('bob'), 'waves/bob', NOW)); no(S.read(sent, U('alice'), 'waves/bob', NOW)); no(S.read(sent, U('carol'), 'waves/bob', NOW));
  no(S.write({ ...db, moderation: { alice: { state: 'muted', exp: NOW + 1e6 } } }, U('alice'), { 'waves/bob/alice': w(NOW) }, NOW));
  no(S.write(db, U('alice'), { 'waves/bob/alice': { n: 'A', e: 'f01', t: NOW, evil: 1 } }, NOW));
});
