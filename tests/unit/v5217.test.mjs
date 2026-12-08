import test from 'node:test'; import assert from 'node:assert/strict';
globalThis.localStorage = (() => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; })();
const P = await import('../../src/js/services/placeinfo.js');
const realFetch = globalThis.fetch;
test('wmoInfo/aqiLevel: 코드·단계 매핑', () => {
  assert.equal(P.wmoInfo(0, 1).ico, '☀️'); assert.equal(P.wmoInfo(0, 0).ico, '🌙'); assert.equal(P.wmoInfo(95).k, 'thunder'); assert.equal(P.wmoInfo(63).k, 'rain'); assert.equal(P.wmoInfo(73).k, 'snow'); assert.equal(P.wmoInfo(81).k, 'shower');
  assert.deepEqual([0, 50, 51, 101, 151, 201, 301].map(P.aqiLevel), ['good', 'good', 'mod', 'sens', 'bad', 'vbad', 'haz']); assert.equal(P.aqiLevel(null), '');
});
test('환율: 단위 올림·쌍 구성·계산', () => {
  assert.equal(P.pickUnit(11.5), 1); assert.equal(P.pickUnit(0.00068), 10000); assert.equal(P.pickUnit(0.07), 100);
  assert.deepEqual(P.fxPairs('IDR', 'KRW'), ['KRW', 'USD']); assert.deepEqual(P.fxPairs('KRW', 'KRW'), ['USD']); assert.deepEqual(P.fxPairs('USD', 'USD'), ['EUR', 'JPY']);
  const rates = { USD: 1, KRW: 1400, IDR: 16000 }; assert.equal(P.fxRate(rates, 'KRW', 'IDR').toFixed(3), '11.429'); assert.equal(P.fxRate(rates, 'XXX', 'IDR'), null);
  assert.equal(P.CC_CUR.ID, 'IDR'); assert.equal(P.CC_CUR.KR, 'KRW');
});
test('parseNews: http(s) 링크만·중복 제거·길이 제한·최대 개수', () => {
  const j = { articles: [{ title: 'A  news', url: 'https://x.test/a', domain: 'x.test' }, { title: 'a news', url: 'https://x.test/b' }, { title: 'bad', url: 'javascript:alert(1)' }, { title: 'ftp', url: 'ftp://x/y' }, { title: '', url: 'https://x.test/c' }, { title: 'B', url: 'http://y.test/' }, { title: 'C'.repeat(400), url: 'https://z.test/' }] };
  const r = P.parseNews(j, 3); assert.deepEqual(r.map((x) => x.title.slice(0, 6)), ['A news', 'B', 'CCCCCC']); assert.equal(r[2].title.length, 140); assert.deepEqual(P.parseNews(null), []);
});
test('parseWeather/localTime/countryName', () => {
  assert.equal(P.parseWeather({ current: {} }), null);
  const w = P.parseWeather({ current: { temperature_2m: 30.2, apparent_temperature: 34, relative_humidity_2m: 70, weather_code: 3, wind_speed_10m: 2, is_day: 1 }, daily: { temperature_2m_max: [33], temperature_2m_min: [25], precipitation_probability_max: [40] }, timezone: 'Asia/Jakarta' });
  assert.equal(w.hi, 33); assert.equal(w.tz, 'Asia/Jakarta'); assert.match(P.localTime('Asia/Jakarta', 'en', new Date('2026-12-08T09:30:00Z')), /16:30/); assert.equal(P.localTime('Bad/Zone', 'en'), '');
  assert.equal(P.countryName('ID', 'en'), 'Indonesia'); assert.equal(P.roundCoord(-6.20876), -6.21);
});
test('fetch*: 좌표 반올림 전송 · 캐시 재사용 · force 우회 · 실패 시 오래된 캐시', async () => {
  const calls = [];
  globalThis.fetch = async (u) => { calls.push(String(u)); return { ok: true, json: async () => ({ current: { temperature_2m: 31, weather_code: 0, is_day: 1 }, daily: {}, timezone: 'Asia/Jakarta' }) }; };
  const w1 = await P.fetchWeather(-6.208763, 106.845599, false); assert.equal(w1.temp, 31);
  assert.match(calls[0], /latitude=-6\.21&longitude=106\.85/); assert.ok(!calls[0].includes('208763'));
  await P.fetchWeather(-6.2091, 106.8458, false); assert.equal(calls.length, 1); // 같은 1km 칸 → 캐시
  await P.fetchWeather(-6.2091, 106.8458, true); assert.equal(calls.length, 2); // force
  globalThis.fetch = async () => { throw new Error('offline'); };
  assert.equal((await P.fetchWeather(-6.2091, 106.8458, true)).temp, 31); // 실패해도 이전 값
  await assert.rejects(P.fetchWeather(10.5, 20.5, false));
});
test('fetchNews: 도시 결과가 적으면 국가 단위로 대체 · 비면 실패', async () => {
  const qs = [];
  globalThis.fetch = async (u) => { const q = decodeURIComponent(String(u)); qs.push(q); return { ok: true, json: async () => ({ articles: q.includes('"Jakarta"') ? [{ title: 'one', url: 'https://a.test/1' }] : [{ title: 't1', url: 'https://a.test/2' }, { title: 't2', url: 'https://a.test/3' }] }) }; };
  const n = await P.fetchNews({ cityEn: 'Jakarta', cc: 'ID' }, true);
  assert.ok(qs[0].includes('"Jakarta" sourcecountry:indonesia') && qs[1].includes('sourcecountry:indonesia')); assert.equal(n.list.length, 2);
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ articles: [] }) });
  await assert.rejects(P.fetchNews({ cityEn: 'X', cc: 'KR' }, true));
});
test('fetchNews: 인도네시아는 현지어 기사 우선, 한국어 탭은 한국어 기사 질의', async () => {
  const qs = []; globalThis.fetch = async (u) => { qs.push(decodeURIComponent(String(u))); return { ok: true, json: async () => ({ articles: [{ title: '인니 x', url: 'https://a.test/1' }, { title: '무관 y', url: 'https://a.test/2' }, { title: '자카르타 z', url: 'https://a.test/3' }] }) }; };
  await P.fetchNews({ cityEn: 'Jakarta', cc: 'ID' }, true, 'local'); assert.ok(qs[0].includes('sourcelang:indonesian'));
  const k = await P.fetchNews({ cityEn: 'Jakarta', cc: 'ID' }, true, 'ko'); assert.equal(k.scope, 'ko'); assert.deepEqual(k.list.map((x) => x.title), ['인니 x', '자카르타 z']); // 제목에 키워드 없는 기사 제외 assert.ok(qs.at(-1).includes('("인도네시아" OR "인니" OR "자카르타") sourcelang:korean'));
});
test('fetchRates: 기준 시각(asOf) 포함', async () => {
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ result: 'success', rates: { USD: 1, KRW: 1400 }, time_last_update_unix: 1796688000 }) });
  assert.equal((await P.fetchRates(true)).asOf, 1796688000000);
});
test.after(() => { globalThis.fetch = realFetch; });
