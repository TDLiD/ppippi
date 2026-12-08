'use strict';
const test = require('node:test'); const assert = require('node:assert/strict');
const fs = require('fs'); const path = require('path');
const { mkDb } = require('./fake.cjs');
const { createNews, parseNaver, clean, countryKo } = require('../../functions/lib/news-core');
const { run } = require('../../functions/scripts/set-naver-keys.js');
const root = path.join(__dirname, '../..');
const items = [{ title: '<b>인도네시아</b> 수도 이전 &quot;속도&quot;', originallink: 'https://news.test/a?x=1', link: 'https://n.naver.com/1', description: '<b>자카르타</b> &amp; 주변', pubDate: 'Tue, 08 Dec 2026 10:00:00 +0900' },
  { title: '인도네시아 수도 이전 "속도"', originallink: 'https://news.test/dup', link: '' }, { title: 'bad', originallink: 'javascript:alert(1)', link: 'ftp://x' }, { title: '두번째', originallink: '', link: 'https://www.n.test/2' }];
test('parseNaver: 태그·엔티티 제거, 중복 제거, http(s)만, 원문 링크 우선', () => {
  const r = parseNaver({ items }); assert.equal(r.length, 2);
  assert.equal(r[0].t, '인도네시아 수도 이전 "속도"'); assert.equal(r[0].d, '자카르타 & 주변'); assert.equal(r[0].u, 'https://news.test/a?x=1'); assert.equal(r[0].s, 'news.test'); assert.ok(r[0].p > 0);
  assert.equal(r[1].u, 'https://www.n.test/2'); assert.equal(r[1].s, 'n.test'); assert.deepEqual(parseNaver(null), []); assert.equal(clean('<i>a</i>  b'), 'a b'); assert.equal(countryKo('ID'), '인도네시아');
});
const mk = (db, resp, calls = []) => createNews({ db, now: () => 1e12, fetchFn: async (u, o) => { calls.push([u, o]); return resp; } });
test('refresh: 키로 네이버 호출 → newsCache 저장(키는 캐시에 넣지 않음)', async () => {
  const db = mkDb({ serverConfig: { naver: { clientId: 'IDabcdefgh', clientSecret: 'SECret123' } } }); const calls = [];
  const r = await mk(db, { ok: true, json: async () => ({ items }) }, calls).refresh('ID');
  assert.deepEqual(r, { ok: true, n: 2 }); assert.match(calls[0][0], /query=%EC%9D%B8%EB%8F%84%EB%84%A4%EC%8B%9C%EC%95%84&display=30&sort=date/);
  assert.equal(calls[0][1].headers['X-Naver-Client-Id'], 'IDabcdefgh');
  const c = (await db.ref('newsCache/ID').get()).val(); assert.equal(c.list.length, 2); assert.equal(c.q, '인도네시아'); assert.ok(!JSON.stringify(c).includes('SECret123'));
});
test('refresh: 키 없음/오류/빈 결과는 캐시를 건드리지 않고, 최근 캐시는 재호출하지 않는다', async () => {
  const db = mkDb({ newsCache: { ID: { t: 1e12 - 1000, list: [{ t: 'old' }] } } }); const calls = [];
  assert.deepEqual(await mk(db, { ok: true, json: async () => ({ items }) }, calls).refresh('ID', { minAgeMs: 60000 }), { ok: true, cached: true, n: 1 }); assert.equal(calls.length, 0);
  assert.equal((await mk(db, { ok: true, json: async () => ({ items }) }, calls).refresh('ID')).why, 'no-keys');
  const db2 = mkDb({ serverConfig: { naver: { clientId: 'IDabcdefgh', clientSecret: 'SECret123' } }, newsCache: { ID: { t: 1, list: [{ t: 'old' }] } } });
  assert.equal((await mk(db2, { ok: false, status: 401 }).refresh('ID')).why, 'http-401'); assert.equal((await mk(db2, { ok: true, json: async () => ({ items: [] }) }).refresh('ID')).why, 'empty');
  assert.equal((await db2.ref('newsCache/ID/list/0/t').get()).val(), 'old');
  assert.equal((await mk(db2, { ok: true, json: async () => ({}) }).refresh('xx')).why, 'bad-cc');
});
test('refreshAll: 기본 ID, serverConfig/news/ccs 로 지정', async () => {
  const keys = { clientId: 'IDabcdefgh', clientSecret: 'SECret123' }; const ok = { ok: true, json: async () => ({ items }) };
  assert.deepEqual(Object.keys(await mk(mkDb({ serverConfig: { naver: keys } }), ok).refreshAll()), ['ID']);
  assert.deepEqual(Object.keys(await mk(mkDb({ serverConfig: { naver: keys, news: { ccs: ['VN', 'TH', 'x'] } } }), ok).refreshAll()), ['VN', 'TH']);
});
test('set-naver-keys: 형식 검증·저장·출력에 비밀 미노출', async () => {
  const db = mkDb({}); const logs = [];
  assert.equal((await run({ db, id: '', secret: '', log: (m) => logs.push(m) })).code, 2);
  assert.equal((await run({ db, id: 'bad id!', secret: 'x', log: (m) => logs.push(m) })).code, 3);
  assert.equal((await run({ db, id: 'IDabcdefgh', secret: 'SECret123', ccs: 'id, vn', log: (m) => logs.push(m) })).code, 0);
  assert.equal((await db.ref('serverConfig/naver/clientSecret').get()).val(), 'SECret123'); assert.deepEqual((await db.ref('serverConfig/news/ccs').get()).val(), ['ID', 'VN']);
  assert.ok(!logs.join('\n').includes('SECret123') && !logs.join('\n').includes('IDabcdefgh'));
});
test('규칙: 클라이언트는 serverConfig 접근 불가, newsCache 는 로그인 읽기 전용, fxRef 쓰기는 관리자만 · 저장소에 키 문자열 없음', () => {
  const r = JSON.parse(fs.readFileSync(path.join(root, 'firebase/database.rules.json'), 'utf8')).rules;
  assert.equal(r.serverConfig['.read'], false); assert.equal(r.serverConfig['.write'], false); assert.equal(r.newsCache['.write'], false); assert.match(r.newsCache['.read'], /auth != null/);
  assert.match(r.fxRef.$pair['.write'], /adminRoster/); assert.match(r.fxRef['.read'], /auth != null/);
  for (const f of ['functions/lib/news-core.js', 'functions/scripts/set-naver-keys.js', 'functions/index.js']) assert.ok(!/B7Je2Rj4UI|SnUMq_49bHv10Bvp7z2A/.test(fs.readFileSync(path.join(root, f), 'utf8')), f);
});
test('refresh-news 스크립트: 캐시 저장 후 종료코드 0, 키 없으면 1', async () => {
  const { run: go } = require('../../functions/scripts/refresh-news.js');
  const ok = { ok: true, json: async () => ({ items }) };
  const db = mkDb({ serverConfig: { naver: { clientId: 'IDabcdefgh', clientSecret: 'SECret123' } } }); const logs = [];
  assert.equal((await go({ db, fetchFn: async () => ok, log: (m) => logs.push(m) })).code, 0); assert.equal((await db.ref('newsCache/ID/list/0/s').get()).val(), 'news.test'); assert.ok(logs[0].startsWith('ID: 갱신'));
  assert.equal((await go({ db: mkDb({}), fetchFn: async () => ok, log: () => {} })).code, 1);
});
