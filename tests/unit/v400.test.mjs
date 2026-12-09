import './_ko.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseM, cleanM, GOALS, TIMES } from '../../src/js/services/plan.js';
import { learn, affinityScore, recentlyPassed, emptyAff, AFFINITY } from '../../src/js/services/affinity.js';
import { compatibility } from '../../src/js/services/compat.js';
import { COMPAT_WEIGHTS } from '../../src/js/config/constants.js';

const NOW = Date.now();
test('가중치 합은 100, 7요소(시간대+상태=10)', () => {
  assert.equal(Object.values(COMPAT_WEIGHTS).reduce((a, b) => a + b, 0), 100);
  assert.equal(COMPAT_WEIGHTS.interests, 25); assert.equal(COMPAT_WEIGHTS.style, 20); assert.equal(COMPAT_WEIGHTS.language, 15);
  assert.equal(COMPAT_WEIGHTS.purpose, 15); assert.equal(COMPAT_WEIGHTS.time + COMPAT_WEIGHTS.activity, 10); assert.equal(COMPAT_WEIGHTS.distance, 10); assert.equal(COMPAT_WEIGHTS.reaction, 5);
});
test('plan: 목적/시간대 검증·정리', () => {
  assert.deepEqual(parseM('walk,cafe|eve,wknd'), { goals: ['walk', 'cafe'], times: ['eve', 'wknd'] });
  assert.deepEqual(parseM('x,walk,walk,sport,meal,talk|zzz,morn'), { goals: ['walk', 'sport', 'meal'], times: ['morn'] }); // 중복·미지원 제거, 최대 3개
  assert.deepEqual(parseM(null), { goals: [], times: [] }); assert.deepEqual(parseM(123), { goals: [], times: [] });
  assert.equal(cleanM(['walk'], []), 'walk|'); assert.equal(cleanM([], []), ''); assert.equal(cleanM(['bad'], ['bad']), '');
  assert.ok(GOALS.length === 7 && TIMES.length === 4);
});
test('목적·시간대가 겹치면 점수와 이유가 생긴다(없으면 요소 제외)', () => {
  const a = compatibility({ m: 'cafe,walk|eve' }, { m: 'cafe|eve,wknd' }, { now: NOW });
  assert.equal(a.parts.purpose, 1); assert.equal(a.parts.time, 1);
  assert.ok(a.reasons.some((r) => r.k === 'goal') && a.reasons.some((r) => r.k === 'time'));
  const b = compatibility({ m: 'sport|morn' }, { m: 'meal|eve' }, { now: NOW });
  assert.equal(b.parts.purpose, 0); assert.equal(b.parts.time, 0);
  assert.equal(compatibility({}, { m: 'cafe|eve' }, { now: NOW }).parts.purpose, undefined);
});
test('활동 성향: 관심사가 달라도 성향(움직임/함께/문화)이 비슷하면 점수', () => {
  const r = compatibility({ i: 'run,hike' }, { i: 'gym,travel' }, { now: NOW });
  assert.equal(r.parts.interests, 0); assert.equal(r.parts.style, 1);
  assert.equal(compatibility({ i: 'run' }, { i: 'book' }, { now: NOW }).parts.style, 0);
});
test('언어/문화: 같은 나라면 가산, 다른 나라의 공통 언어도 후보(언어교환)', () => {
  assert.equal(compatibility({ l: 'en', cc: 'ID' }, { l: 'en', cc: 'ID' }, {}).parts.language, 1);
  assert.equal(compatibility({ l: 'en', cc: 'ID' }, { l: 'en', cc: 'KR' }, {}).parts.language, 0.9);
  assert.equal(compatibility({ l: 'id', cc: 'ID' }, { l: 'ko', cc: 'ID' }, {}).parts.language, 0.35);
  assert.equal(compatibility({ l: 'id', cc: 'ID' }, { l: 'ko', cc: 'KR' }, {}).parts.language, 0);
});
test('온디바이스 학습: 표본이 모이기 전엔 null, 좋아요한 관심사는 점수↑ 패스한 관심사는 ↓', () => {
  let aff = emptyAff();
  assert.equal(affinityScore(aff, { i: 'cafe' }), null);
  for (let k = 0; k < 3; k++) aff = learn(aff, { uid: `a${k}`, i: 'cafe,food' }, 'like', NOW);
  assert.equal(affinityScore(aff, { i: 'cafe' }), null, '3건은 아직 부족');
  aff = learn(aff, { uid: 'p1', i: 'game,art' }, 'pass', NOW);
  assert.ok(affinityScore(aff, { i: 'cafe,food' }) > 0.7); assert.ok(affinityScore(aff, { i: 'game,art' }) < 0.4);
  assert.equal(affinityScore(aff, { i: '' }), null);
  const r = compatibility({ i: 'x' }, { i: 'cafe' }, { affinity: (o) => affinityScore(aff, o) });
  assert.ok(r.parts.reaction > 0.7 && r.reasons.some((x) => x.k === 'taste'));
});
test('패스한 사람은 30일 동안 다시 안 보임, 좋아요하면 해제, 오래된 기록은 정리', () => {
  let aff = learn(emptyAff(), { uid: 'u1', i: 'cafe' }, 'pass', NOW);
  assert.ok(recentlyPassed(aff, 'u1', NOW + 1000)); assert.ok(!recentlyPassed(aff, 'u1', NOW + AFFINITY.PASS_TTL_MS + 1));
  aff = learn(aff, { uid: 'u1', i: 'cafe' }, 'like', NOW + 10); assert.ok(!recentlyPassed(aff, 'u1', NOW + 20));
  let old = learn(emptyAff(), { uid: 'old', i: 'cafe' }, 'pass', NOW - AFFINITY.PASS_TTL_MS - 5000);
  old = learn(old, { uid: 'n', i: 'cafe' }, 'pass', NOW); assert.equal(old.passed.old, undefined);
  assert.equal(learn(aff, { uid: 'z', i: 'cafe' }, 'seen', NOW).n, aff.n, '알 수 없는 동작은 무시');
});
test('규칙·i18n: m 필드 형식, 4개 언어 문구', () => {
  const R = JSON.parse(readFileSync(new URL('../../firebase/database.rules.json', import.meta.url), 'utf8')).rules;
  for (const k of ['users', 'online', 'locations']) assert.match(R[k].$uid.m['.validate'], /<= 40/);
  const keys = ['plan.goals', 'plan.times', 'reason.goal', 'reason.time', 'reason.taste', ...GOALS.map((g) => `goal.${g.id}`), ...TIMES.map((x) => `time.${x.id}`)];
  for (const l of ['ko', 'en', 'id', 'ja', 'zh']) { const s = readFileSync(new URL(`../../src/js/i18n/${l}.js`, import.meta.url), 'utf8'); for (const k of keys) assert.ok(s.includes(`"${k}"`), `${l} ${k}`); }
});
import { scan, needsSendConfirm } from '../../src/js/services/msgguard.js';
test('msgguard: 돈·인증번호·외부유도·욕설 탐지(ko/en/id), 평범한 말은 통과', () => {
  assert.equal(scan('급한데 계좌번호 알려줄게요, 송금 좀 해줘요'), 'money');
  assert.equal(scan('Please send me money, wire transfer'), 'money');
  assert.equal(scan('tolong kirim uang dulu'), 'money');
  assert.equal(scan('인증번호 알려주세요'), 'code');
  assert.equal(scan('send the OTP now'), 'code');
  assert.equal(scan('카톡으로 얘기해요'), 'link');
  assert.equal(scan('add me on telegram'), 'link');
  assert.equal(scan('check https://x.example/a'), 'link');
  assert.equal(scan('fuck you'), 'abuse');
  for (const ok of ['안녕하세요! 오늘 산책 어때요?', 'Nice to meet you, do you like cafes?', 'Selamat pagi, apa kabar?', '']) assert.equal(scan(ok), '');
  assert.equal(scan('계좌번호 https://a.b'), 'money', '위험도 높은 종류가 우선');
  assert.ok(needsSendConfirm('money') && !needsSendConfirm(''));
});
test('msgguard·icebreaker i18n 키가 4개 언어에 모두 있음', () => {
  const keys = ['ice.common', 'ice.goal', 'mg.out.title', 'mg.out.send', ...['money', 'code', 'link', 'abuse'].flatMap((k) => [`mg.in.${k}`, `mg.out.${k}`])];
  for (const l of ['ko', 'en', 'id', 'ja', 'zh']) { const s = readFileSync(new URL(`../../src/js/i18n/${l}.js`, import.meta.url), 'utf8'); for (const k of keys) assert.ok(s.includes(`"${k}"`), `${l} ${k}`); }
});
