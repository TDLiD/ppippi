// v5.6.0 신뢰·안전: 클라이언트 기본 정책이 서버 기본값과 같은지, 신고만으로 점수가 깎이는 경로가 없는지, 클라이언트가 점수를 쓰지 않는지 검사
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { DEFAULT_POLICY } = require('../../functions/lib/trust-core.js');
const { TRUST_POLICY_DEFAULT } = await import('../../src/js/config/trust-defaults.js');
const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

test('클라이언트 기본 정책 = 서버 DEFAULT_POLICY(서버 전용 제재 세부는 제외)', () => {
  const norm = (p) => { const o = JSON.parse(JSON.stringify(p)); delete o.tpl; o.warn = Object.fromEntries(Object.entries(o.warn).map(([k, v]) => [k, typeof v === 'object' ? v.p : v])); o.tiers = o.tiers.map((t) => ({ key: t.key, min: t.min })); return o; };
  assert.deepEqual(norm(TRUST_POLICY_DEFAULT), norm(DEFAULT_POLICY));
});
test('신고 색인 함수는 자동 정지·숨김·경고를 하지 않는다(대기열 항목만 추가)', () => {
  const s = read('functions/index.js'); const m = s.match(/onReportIndexed[\s\S]*?\n\}\);/)?.[0] || '';
  assert.ok(m.includes('trustQueue'), 'trustQueue 사용'); assert.ok(!/moderation\//.test(m), 'moderation 쓰기 없음'); assert.ok(!/trustWarn|trust\/|trustTx/.test(m), '경고·점수 쓰기 없음');
});
test('회원 클라이언트 코드는 trust 계열 노드에 쓰지 않는다(제출 가능한 건 이의신청·피드백뿐)', () => {
  const s = read('src/js/services/backend/firebase.js'); const writes = [...s.matchAll(/\bD\.(set|update|push|remove|runTransaction)\(/g)].length; assert.ok(writes > 0);
  for (const bad of ['trust/${', 'trustTx/', 'trustWarn/', 'trustPub/', 'trustPolicy']) {
    const lines = s.split('\n').filter((l) => l.includes(bad) && /\bD\.(set|update|push|remove|runTransaction)\(/.test(l)); assert.deepEqual(lines, [], `${bad} 쓰기 금지`);
  }
});
test('규칙: 점수·경고·거래·정책 노드는 회원 쓰기 불가', () => {
  const r = JSON.parse(read('firebase/database.rules.json')).rules;
  for (const k of ['trust', 'trustPub', 'trustTx', 'trustWarn', 'trustPolicy']) assert.ok(r[k], k);
  assert.ok(!JSON.stringify(r.trust['$uid']['.write'] ?? '').includes('$uid === auth.uid'), 'trust 본인 쓰기 금지');
  assert.ok(/admin|super/.test(JSON.stringify(r.trust['$uid']['.write'] ?? r.trust['.write'] ?? '')));
});
test('버전 6.0.11 일관', () => { assert.ok(read('index.html').includes('v6.0.11')); assert.equal(JSON.parse(read('package.json')).version, '6.0.11'); assert.ok(read('src/js/config/version.js').includes('6.0.11')); });
