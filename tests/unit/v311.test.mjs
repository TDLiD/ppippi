import './_ko.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { COUNTRY_CODES, COUNTRY_ALL } from '../../src/js/config/constants.js';
import { validCountry, normalizeScope, flagOf, guessCountry } from '../../src/js/utils/country.js';
import { passesFilters, DEFAULT_FILTERS, isDefaultFilters } from '../../src/js/services/filters.js';
import { createPresence } from '../../src/js/services/presence.js';
import { createCountryEngine } from '../../src/js/services/country.js';
import { createStore } from '../../src/js/core/store.js';
import { createDemoBackend } from '../../src/js/services/backend/demo.js';
import { VERSION } from '../../src/js/config/version.js';

const tick = (ms = 40) => new Promise((r) => setTimeout(r, ms));

test('버전 단일 출처 = 5.6.1', () => assert.equal(VERSION, '5.6.12'));

test('국가 유틸: 코드 검증/국기/추정/범위 정규화', () => {
  assert.equal(COUNTRY_CODES.length, 249);
  assert.equal(new Set(COUNTRY_CODES).size, 249);
  assert.ok(validCountry('KR') && validCountry('ID') && !validCountry('ZZ') && !validCountry('kr') && !validCountry('KOR') && !validCountry(null));
  assert.equal(flagOf('KR'), '🇰🇷');
  assert.equal(flagOf('xx'), '🌐');
  assert.equal(normalizeScope('all'), COUNTRY_ALL);
  assert.equal(normalizeScope('jp'), 'JP');
  assert.equal(normalizeScope('ZZ'), '');
  assert.equal(guessCountry('Asia/Jakarta', ['ko-KR']), 'ID', '시간대 우선');
  assert.equal(guessCountry('Etc/UTC', ['ko-KR']), 'KR', '시간대를 모르면 언어 지역');
  assert.equal(guessCountry('Etc/UTC', ['en']), '', '추정 불가는 빈 값');
});

test('i18n: 모든 국가 코드에 5개 언어 이름이 있다', async () => {
  const { ko } = await import('../../src/js/i18n/ko.js');
  for (const l of ['ko', 'en', 'id', 'ja', 'zh']) {
    const d = (await import(`../../src/js/i18n/${l}.js`))[l];
    for (const cc of COUNTRY_CODES) assert.ok(d[`cty.${cc}`], `${l} cty.${cc}`);
    for (const k of ['all', 'tab_near', 'tab_cty', 'pick', 'myc', 'none', 'empty', 'emptyAll', 'count', 'sortCountry', 'sortRecent', 'filterCountry', 'noDist']) assert.ok(d[`ctry.${k}`], `${l} ctry.${k}`);
  }
  assert.ok(ko['cty.KR'] && ko['cty.ID']);
});

test('필터: 국가 필터', () => {
  const u = { t: Date.now(), cc: 'KR' };
  assert.ok(isDefaultFilters(DEFAULT_FILTERS));
  assert.ok(!isDefaultFilters({ ...DEFAULT_FILTERS, country: 'KR' }));
  assert.ok(passesFilters(u, { ...DEFAULT_FILTERS, country: 'KR' }));
  assert.ok(!passesFilters(u, { ...DEFAULT_FILTERS, country: 'JP' }));
  assert.ok(!passesFilters({ t: Date.now() }, { ...DEFAULT_FILTERS, country: 'JP' }), 'cc 없는 사용자는 국가 필터에서 제외');
});

test('Rules: online 노드/cc 검증/인덱스', () => {
  const r = JSON.parse(fs.readFileSync('firebase/database.rules.json', 'utf8')).rules;
  assert.deepEqual(r.online['.indexOn'], ['cc', 't']);
  assert.match(r.online.$uid.cc['.validate'], /\[A-Z\]\{2\}/);
  assert.match(r.online.$uid['.write'], /auth\.uid === \$uid/);
  assert.equal(r.online.$uid.$other['.validate'], false);
  assert.match(r.users.$uid.cc['.validate'], /\[A-Z\]\{2\}/);
  assert.match(r.locations.$uid.cc['.validate'], /\[A-Z\]\{2\}/);
});

test('presence: 위치 없이도 국가별 접속 게시, 숨김/국가 비움 시 삭제', async () => {
  globalThis.document = { hidden: false, addEventListener() {}, removeEventListener() {} };
  const pub = []; const rm = [];
  const backend = { publishOnline: async (uid, cc, card) => pub.push([uid, cc, card.n]), removeOnline: async (uid) => rm.push(uid), publishLocation: async () => { throw new Error('위치 게시 금지'); }, removeLocation: async () => {} };
  const store = createStore({ me: null, user: { uid: 'u1' }, profile: { n: 'A', e: 'a000000', cc: 'KR' }, visible: true });
  const p = createPresence({ backend, store });
  p.start(); await tick();
  assert.deepEqual(pub, [['u1', 'KR', 'A']], 'GPS 없이 게시');
  store.set({ visible: false }); await tick();
  assert.deepEqual(rm, ['u1'], '숨김 시 삭제');
  store.set({ visible: true }); await tick();
  assert.equal(pub.length, 2, '다시 공개 → 즉시 게시');
  store.set({ profile: { n: 'A', e: 'a000000', cc: '' } }); await tick();
  assert.equal(rm.length, 2, '국가를 비우면 삭제');
  p.stop();
});

test('국가 엔진(데모): 국가 전환 즉시 반영·정렬·차단·거리 없음', async () => {
  globalThis.document = { hidden: false, addEventListener() {}, removeEventListener() {} };
  const backend = createDemoBackend({ count: 5 });
  const all = await backend.queryCountry('ALL', 100);
  const ccs = new Set(all.map((x) => x.cc));
  for (const c of ['KR', 'ID', 'JP', 'US', 'TW']) assert.ok(ccs.has(c), c);
  assert.ok(all.every((x) => x.lat === undefined && x.g === undefined), '위치 정보 없음');
  const store = createStore({ user: { uid: 'me' }, profile: { i: 'cafe', l: 'ko' }, blocked: [], filters: { ...DEFAULT_FILTERS }, sort: 'recent', radius: 1000, scope: 'country', country: 'KR', countryUsers: [], countryStatus: 'idle', countryError: '', countryAt: 0 });
  const eng = createCountryEngine({ backend, store });
  eng.start(); await tick(500);
  let s = store.get();
  assert.ok(s.countryUsers.length > 0 && s.countryUsers.every((u) => u.cc === 'KR' && u.dist === undefined && u.compat));
  store.set({ country: 'JP' }); await tick(600);
  s = store.get();
  assert.ok(s.countryUsers.length > 0 && s.countryUsers.every((u) => u.cc === 'JP'), '국가 전환 즉시 갱신');
  store.set({ country: 'ALL' }); await tick(600);
  s = store.get();
  assert.ok(new Set(s.countryUsers.map((u) => u.cc)).size >= 4, '전체 국가');
  store.set({ sort: 'country' }); await tick();
  const order = store.get().countryUsers.map((u) => u.cc);
  assert.deepEqual(order, [...order].sort(), '국가순 정렬');
  store.set({ sort: 'recent' }); await tick();
  const ts = store.get().countryUsers.map((u) => u.t);
  assert.deepEqual(ts, [...ts].sort((a, b) => b - a), '최근 접속순');
  const victim = store.get().countryUsers[0].uid;
  store.set({ blocked: [victim] }); await tick();
  assert.ok(!store.get().countryUsers.some((u) => u.uid === victim), '차단 사용자 제외');
  store.set({ filters: { ...DEFAULT_FILTERS, lang: 'ja' }, blocked: [] }); await tick();
  assert.ok(store.get().countryUsers.every((u) => u.l.split(',').includes('ja')), '언어 필터');
  eng.stop();
});
