'use strict';
const test = require('node:test'); const assert = require('node:assert/strict');
const fs = require('fs'); const path = require('path');
const { mkDb } = require('./fake.cjs');
const { createNews, parseNaver, clean, countryKo } = require('../../functions/lib/news-core');
const { run } = require('../../functions/scripts/set-naver-keys.js');
const root = path.join(__dirname, '../..');
const items = [{ title: '<b>인도네시아</b> 수도 이전 &quot;속도&quot;', originallink: 'https://news.test/a?x=1', link: 'https://n.naver.com/1', description: '<b>자카르타</b> &amp; 주변', pubDate: 'Tue, 08 Dec 2026 10:00:00 +0900' },
  { title: '인도네시아 수도 이전 "속도"', originallink: 'https://news.test/dup', link: '' }, { title: 'bad', originallink: 'javascript:alert(1)', link: 'ftp://x' }, { title: '자카르타 두번째', originallink: '', link: 'https://www.n.test/2' }, { title: '무관한 기사', originallink: 'https://x.test/z', link: '' }];
test('parseNaver: 태그·엔티티 제거, 중복 제거, http(s)만, 원문 링크 우선', () => {
  const r = parseNaver({ items }, 10, ['인도네시아', '인니', '자카르타']); assert.equal(r.length, 2); assert.equal(parseNaver({ items }).length, 3); // 키워드 없으면 필터 없음
  assert.equal(r[0].t, '인도네시아 수도 이전 "속도"'); assert.equal(r[0].d, '자카르타 & 주변'); assert.equal(r[0].u, 'https://news.test/a?x=1'); assert.equal(r[0].s, 'news.test'); assert.ok(r[0].p > 0);
  assert.equal(r[1].u, 'https://www.n.test/2'); assert.equal(r[1].s, 'n.test'); assert.deepEqual(parseNaver(null), []); assert.equal(clean('<i>a</i>  b'), 'a b'); assert.equal(countryKo('ID'), '인도네시아');
});
const mk = (db, resp, calls = []) => createNews({ db, now: () => 1e12, fetchFn: async (u, o) => { calls.push([u, o]); return resp; } });
test('refresh: 키로 네이버 호출 → newsCache 저장(키는 캐시에 넣지 않음)', async () => {
  const db = mkDb({ serverConfig: { naver: { clientId: 'IDabcdefgh', clientSecret: 'SECret123' } } }); const calls = [];
  const r = await mk(db, { ok: true, json: async () => ({ items }) }, calls).refresh('ID');
  assert.deepEqual(r, { ok: true, n: 2 }); assert.equal(calls.length, 3); // 인도네시아·인니·자카르타 각각 검색 assert.match(calls[0][0], /query=%EC%9D%B8%EB%8F%84%EB%84%A4%EC%8B%9C%EC%95%84&display=30&sort=date/); assert.ok(decodeURIComponent(calls[1][0]).includes('query=인니')); assert.ok(decodeURIComponent(calls[2][0]).includes('query=자카르타'));
  assert.equal(calls[0][1].headers['X-Naver-Client-Id'], 'IDabcdefgh');
  const c = (await db.ref('newsCache/ID').get()).val(); assert.equal(c.list.length, 2); assert.equal(c.q, '인도네시아,인니,자카르타'); assert.ok(c.list.every((x) => /인도네시아|인니|자카르타/.test(x.t))); assert.ok(!JSON.stringify(c).includes('SECret123'));
});
test('refresh: 키 없음/오류/빈 결과는 캐시를 건드리지 않고, 최근 캐시는 재호출하지 않는다', async () => {
  const db = mkDb({ newsCache: { ID: { v: 3, t: 1e12 - 1000, list: [{ t: 'old' }] } } }); const calls = [];
  assert.deepEqual(await mk(db, { ok: true, json: async () => ({ items }) }, calls).refresh('ID', { minAgeMs: 60000 }), { ok: true, cached: true, n: 1 }); assert.equal(calls.length, 0);
  assert.equal((await mk(db, { ok: true, json: async () => ({ items }) }, calls).refresh('ID')).why, 'no-keys');
  const db2 = mkDb({ serverConfig: { naver: { clientId: 'IDabcdefgh', clientSecret: 'SECret123' } }, newsCache: { ID: { t: 1, list: [{ t: 'old' }] } } });
  assert.equal((await mk(db2, { ok: false, status: 401 }).refresh('ID')).why, 'http-401'); assert.equal((await mk(db2, { ok: true, json: async () => ({ items: [] }) }).refresh('ID')).why, 'empty');
  assert.equal((await db2.ref('newsCache/ID/list/0/t').get()).val(), 'old');
  assert.equal((await mk(db2, { ok: true, json: async () => ({}) }).refresh('xx')).why, 'bad-cc');
});
test('refreshAll: 지정 나라(없으면 ID) + 한국 + 위치 공유 중인 나라를 자동 포함, 한국은 네이버 검색 제외', async () => {
  const keys = { clientId: 'IDabcdefgh', clientSecret: 'SECret123' }; const ok = { ok: true, json: async () => ({ items }), text: async () => '' };
  assert.deepEqual(Object.keys(await mk(mkDb({ serverConfig: { naver: keys } }), ok).refreshAll()), ['ID', 'KR']);
  assert.deepEqual(Object.keys(await mk(mkDb({ serverConfig: { naver: keys, news: { ccs: ['VN', 'TH', 'x'] } } }), ok).refreshAll()), ['VN', 'TH', 'KR']);
  const loc = { locations: { u1: { cc: 'JP', t: 3 }, u2: { cc: 'JP', t: 2 }, u3: { cc: 'ID', t: 1 }, u4: { cc: 'zz9', t: 4 } } };
  const t = await mk(mkDb({ serverConfig: { naver: keys }, ...loc }), ok).targetCountries(); assert.deepEqual(t, ['ID', 'KR', 'JP']);
  assert.equal((await mk(mkDb({ serverConfig: { naver: keys } }), ok).refreshAll()).KR.skipped, true);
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

test('나라별 키워드: 인도네시아=인도네시아·인니·자카르타, 한국=대한민국·한국·서울 · 앱/서버 사본 동일 · 미등록 국가는 나라 이름', async () => {
  const { keywordsOf } = require('../../functions/lib/news-core'); const srv = require('../../functions/lib/news-keywords');
  assert.deepEqual(keywordsOf('ID'), ['인도네시아', '인니', '자카르타']); assert.deepEqual(keywordsOf('KR'), ['대한민국', '한국', '서울']); assert.deepEqual(keywordsOf('BT'), ['부탄']);
  const { NEWS_KEYWORDS } = await import(path.join(root, 'src/js/config/news-keywords.js')); assert.deepEqual(NEWS_KEYWORDS, srv);
  const db = mkDb({ serverConfig: { naver: { clientId: 'IDabcdefgh', clientSecret: 'SECret123' } } });
  const r = await createNews({ db, now: () => 1e12, fetchFn: async (u) => ({ ok: true, json: async () => ({ items: [{ title: '서울 날씨', originallink: 'https://a.test/1', pubDate: 'Tue, 08 Dec 2026 10:00:00 +0900' }, { title: '부산 소식', originallink: 'https://a.test/2' }, { title: '한국 경제', originallink: 'https://a.test/3', pubDate: 'Tue, 08 Dec 2026 11:00:00 +0900' }] }) }) }).refresh('KR');
  assert.equal(r.n, 2); const l = (await db.ref('newsCache/KR/list').get()).val(); assert.deepEqual(l.map((x) => x.t), ['한국 경제', '서울 날씨']); // 최신순, 무관한 제목 제외
});

test('옛 버전(필터 전) 캐시는 최근이어도 다시 만든다 · 새 캐시는 v=2', async () => {
  const { NEWS_V } = require('../../functions/lib/news-core'); const ok = { ok: true, json: async () => ({ items }) }; const calls = [];
  const db = mkDb({ serverConfig: { naver: { clientId: 'IDabcdefgh', clientSecret: 'SECret123' } }, newsCache: { ID: { t: 1e12 - 1000, list: [{ t: '무관한 제목' }] } } });
  const r = await createNews({ db, now: () => 1e12, fetchFn: async (u) => { calls.push(u); return ok; } }).refresh('ID', { minAgeMs: 600000 });
  assert.equal(r.cached, undefined); assert.ok(calls.length > 0); const c = (await db.ref('newsCache/ID').get()).val(); assert.equal(c.v, NEWS_V); assert.ok(c.list.every((x) => /인도네시아|인니|자카르타/.test(x.t)));
  calls.length = 0; assert.equal((await createNews({ db, now: () => 1e12 + 1000, fetchFn: async () => ok }).refresh('ID', { minAgeMs: 600000 })).cached, true);
});

test('refreshLocal: Google News RSS → newsCache/{cc}/loc 저장(네이버 목록은 지우지 않음), 실패하면 기존 loc 유지', async () => {
  const now = 1e12; const rss = (p) => `<rss><channel><item><title>Harga BBM - Kompas</title><link>https://news.google.com/rss/articles/x</link><pubDate>${new Date(p).toUTCString()}</pubDate><source url="https://k.test">Kompas</source></item></channel></rss>`;
  const db = mkDb({ newsCache: { ID: { v: 3, t: now - 1000, list: [{ t: '인도네시아 기사', u: 'https://a.test', p: 1 }] } } }); const calls = [];
  const n = createNews({ db, now: () => now, fetchFn: async (u) => { calls.push(u); return { ok: true, text: async () => rss(now - 600e3) }; } });
  assert.deepEqual(await n.refreshLocal('ID'), { ok: true, n: 1 }); assert.match(calls[0], /news\.google\.com\/rss\?hl=id&gl=ID/);
  const c = (await db.ref('newsCache/ID').get()).val(); assert.equal(c.loc[0].t, 'Harga BBM'); assert.equal(c.lt, now); assert.equal(c.list.length, 1);
  const bad = createNews({ db, now: () => now, fetchFn: async () => ({ ok: false, status: 503 }) });
  assert.equal((await bad.refreshLocal('ID')).why, 'http-503'); assert.equal((await db.ref('newsCache/ID/loc/0/t').get()).val(), 'Harga BBM');
  const stale = createNews({ db, now: () => now, fetchFn: async () => ({ ok: true, text: async () => rss(now - 9 * 86400e3) }) });
  assert.equal((await stale.refreshLocal('ID')).why, 'empty');
  assert.equal((await n.refreshLocal('xx')).why, 'bad-cc');
});
