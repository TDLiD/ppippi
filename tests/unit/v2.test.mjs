// v2 단위 테스트: 신선도, 만료, 규칙 구조(정적 검토), 공유 기간 상수 ↔ 규칙 일치, i18n 키 완전성
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// 브라우저 전용 모듈이 import 되지 않도록 storage 만 최소 스텁
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
Object.defineProperty(globalThis, 'navigator', { value: { language: 'ko-KR' }, configurable: true });
globalThis.document = { documentElement: {}, addEventListener() {} };
globalThis.location = { reload() {} };

const { freshness, expiryFor, isExpired } = await import('../../src/js/utils/freshness.js');
const { SHARE, SHARE_DURATIONS, FRIEND_LIMITS } = await import('../../src/js/config/constants.js');
const rules = JSON.parse(fs.readFileSync(new URL('../../firebase/database.rules.json', import.meta.url), 'utf8')).rules;

const NOW = 1_800_000_000_000;

test('신선도: live / recent / last / unavailable 경계', () => {
  const mk = (age, x = -1) => ({ t: NOW - age, x });
  assert.equal(freshness(mk(0), NOW), 'live');
  assert.equal(freshness(mk(SHARE.LIVE_MS), NOW), 'live');
  assert.equal(freshness(mk(SHARE.LIVE_MS + 1), NOW), 'recent');
  assert.equal(freshness(mk(SHARE.RECENT_MS), NOW), 'recent');
  assert.equal(freshness(mk(SHARE.RECENT_MS + 1), NOW), 'last');
  assert.equal(freshness(null, NOW), 'unavailable');
  assert.equal(freshness({ la: 1 }, NOW), 'unavailable');
});

test('신선도: 만료된 공유는 unavailable, -1 은 만료 없음', () => {
  assert.equal(freshness({ t: NOW - 1000, x: NOW - 1 }, NOW), 'unavailable');
  assert.equal(freshness({ t: NOW - 1000, x: NOW + 1 }, NOW), 'live');
  assert.equal(freshness({ t: NOW - 1000, x: -1 }, NOW), 'live');
});

test('expiryFor / isExpired', () => {
  assert.equal(expiryFor(-1, NOW), -1);
  assert.equal(expiryFor(SHARE_DURATIONS['15m'], NOW), NOW + 900000);
  assert.equal(isExpired(-1, NOW), false);
  assert.equal(isExpired(NOW, NOW), true);
  assert.equal(isExpired(NOW + 1, NOW), false);
});

test('공유 기간 상수는 규칙의 최대 허용값(8시간+1분)을 넘지 않는다', () => {
  const x = rules.shares.$viewer.$owner.x['.validate'];
  assert.match(x, /28860000/); // 8h + 60s
  for (const [k, v] of Object.entries(SHARE_DURATIONS)) if (v !== -1) assert.ok(v <= 28860000, k);
  assert.deepEqual(Object.keys(SHARE_DURATIONS), ['15m', '1h', '8h', 'until']);
});

test('규칙: v1 노드가 그대로 남아 있다(비파괴)', () => {
  for (const k of ['users', 'locations', 'waves', 'blocks', 'chats', 'messages', 'userChats', 'reports']) assert.ok(rules[k], k);
  assert.equal(rules['.read'], false);
  assert.equal(rules['.write'], false);
});

test('규칙: shares 읽기는 수신자 본인·친구·차단없음·만료 전을 모두 요구', () => {
  const r = rules.shares.$viewer.$owner['.read'];
  assert.match(r, /auth\.uid === \$viewer/);
  assert.match(r, /friends'\)\.child\(\$owner\)\.child\(\$viewer\)/);
  assert.match(r, /friends'\)\.child\(\$viewer\)\.child\(\$owner\)/);
  assert.match(r, /blocks'\)\.child\(\$owner\)\.child\(\$viewer\)/);
  assert.match(r, /blocks'\)\.child\(\$viewer\)\.child\(\$owner\)/);
  assert.match(r, /x'\)\.val\(\) > now/);
  assert.equal(rules.shares['.read'], undefined, '상위 노드 일괄 읽기는 허용하면 안 된다');
  assert.equal(rules.shares.$viewer['.read'], undefined);
});

test('규칙: shares 쓰기는 소유자(친구 확인) 또는 수신자의 삭제만', () => {
  const w = rules.shares.$viewer.$owner['.write'];
  assert.match(w, /auth\.uid === \$owner/);
  assert.match(w, /auth\.uid === \$viewer && !newData\.exists\(\)/);
});

test('규칙: 사용자명 정규식이 클라이언트 상수와 같다', () => {
  assert.equal(rules.usernames.$name['.validate'].includes('^[a-z0-9_]{3,20}$'), true);
  assert.equal(FRIEND_LIMITS.USERNAME_RE.source, '^[a-z0-9_]{3,20}$');
  assert.match(rules.users.$uid.u['.validate'], /\^\[a-z0-9_\]\{3,20\}\$/);
});

test('규칙: 친구 요청은 차단/이미 친구/자기 자신에게 보낼 수 없다', () => {
  const w = rules.friendRequests.$to.$from['.write'];
  assert.match(w, /\$from !== \$to/);
  assert.match(w, /blocks/);
  assert.match(w, /friends'\)\.child\(\$from\)\.child\(\$to\)/);
});

test('규칙: 모든 .validate/.read/.write 식의 괄호가 균형 잡혀 있다', () => {
  const bad = [];
  (function walk(o, path) {
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === 'string' && k.startsWith('.')) {
        let d = 0; let q = null;
        for (const ch of v) {
          if (q) { if (ch === q) q = null; continue; }
          if (ch === "'" || ch === '"') q = ch;
          else if (ch === '(') d++;
          else if (ch === ')') d--;
          if (d < 0) break;
        }
        if (d !== 0 || q) bad.push(`${path}/${k}`);
      } else if (v && typeof v === 'object') walk(v, `${path}/${k}`);
    }
  })(rules, '');
  assert.deepEqual(bad, []);
});

test('i18n: 모든 언어가 한국어 기준 키를 빠짐없이 가진다', async () => {
  const { ko } = await import('../../src/js/i18n/ko.js');
  for (const l of ['en', 'id', 'ja', 'zh']) {
    const d = (await import(`../../src/js/i18n/${l}.js`))[l];
    assert.deepEqual(Object.keys(d).sort(), Object.keys(ko).sort(), l);
    for (const [k, v] of Object.entries(d)) {
      assert.ok(v && v.length, `${l}.${k} 비어 있음`);
      assert.deepEqual((v.match(/\{\w+\}/g) || []).sort(), (ko[k].match(/\{\w+\}/g) || []).sort(), `${l}.${k} 자리표시자 불일치`);
    }
  }
});
