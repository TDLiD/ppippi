import './_ko.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createPresence } from '../../src/js/services/presence.js';
import { createStore } from '../../src/js/core/store.js';

test('v5.9.2: geohash 접두 조회의 끝 문자는 이스케이프(\\uf8ff)로 쓴다 — 보이지 않는 문자를 직접 붙이면 사라져 0건이 된다', () => {
  const src = readFileSync(new URL('../../src/js/services/backend/firebase.js', import.meta.url), 'utf8');
  assert.ok(src.includes("const PREFIX_END = '\\uf8ff';"), 'PREFIX_END 상수');
  assert.equal([...src].filter((c) => c === '').length, 0, '소스에 실제 PUA 문자가 섞이지 않음');
  assert.ok(/orderByChild\('g'\), D\.startAt\(p\), D\.endAt\(p \+ PREFIX_END\), D\.limitToFirst\(GEO\.PER_CELL_LIMIT\)/.test(src), '근처(locations) 쿼리');
  assert.ok(/ref\('events'\), D\.orderByChild\('g'\), D\.startAt\(p\), D\.endAt\(p \+ PREFIX_END\)/.test(src), '모임(events) 쿼리');
  assert.ok(!/endAt\(`?\$?\{?p\}?`?\)/.test(src.replace(/endAt\(p \+ PREFIX_END\)/g, '')), 'endAt(p) 단독 사용 금지');
});

test('v5.9.2: 접두 범위 의미 — startAt(p)·endAt(p+\\uf8ff) 는 6자리 g 를 5자리 p 로 찾고, endAt(p) 는 못 찾는다', () => {
  const g = ['qqgvk1', 'qqgvk9', 'qqgvm0'];
  const inRange = (v, a, b) => v >= a && v <= b;
  assert.deepEqual(g.filter((v) => inRange(v, 'qqgvk', 'qqgvk')), ['qqgvk1', 'qqgvk9']);
  assert.deepEqual(g.filter((v) => inRange(v, 'qqgvk', 'qqgvk')), []);
});

test('v5.9.2: 연결이 끊겼다 다시 붙으면(서버가 내 노드를 지운 뒤) 위치·접속 노드를 즉시 다시 게시한다', async () => {
  globalThis.document = { hidden: false, addEventListener() {}, removeEventListener() {} };
  const loc = []; const on = []; let fire = null;
  const backend = {
    publishLocation: async (uid, g) => loc.push(g), removeLocation: async () => {},
    publishOnline: async (uid, cc) => on.push(cc), removeOnline: async () => {},
    onReconnect(cb) { fire = cb; return () => { fire = null; }; },
  };
  const store = createStore({ me: { lat: -6.2, lng: 106.8, source: 'gps' }, user: { uid: 'u1' }, profile: { n: 'A', e: '🙂', cc: 'ID' }, visible: true });
  const p = createPresence({ backend, store });
  p.start();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(loc.length, 1); assert.equal(on.length, 1);
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(loc.length, 1, '하트비트 전에는 다시 올리지 않음');
  assert.ok(fire, 'onReconnect 등록');
  fire();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(loc.length, 2, '재연결 즉시 위치 재게시'); assert.equal(on.length, 2, '재연결 즉시 접속 재게시');
  p.stop(); assert.equal(fire, null, 'stop 에서 해제');
});

test('v5.9.5: 서비스 워커 — 새 버전 설치 직후엔 HTTP 캐시를 우회해 재확인(옛 모듈 섞임 방지), 설치 시각은 캐시에 보관', () => {
  const sw = readFileSync(new URL('../../sw.js', import.meta.url), 'utf8');
  assert.ok(sw.includes("c.put('__installed'"), '설치 시각 기록');
  assert.ok(sw.includes("{ cache: 'no-cache' }") && sw.includes('FRESH_MS'), '신선 구간 재확인');
  assert.ok(sw.includes("req.mode === 'navigate' || Date.now()"), '페이지는 항상 재확인');
});
