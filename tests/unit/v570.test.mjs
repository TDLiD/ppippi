// v5.7.0 ①: 반경 자동 확장
import test from 'node:test'; import assert from 'node:assert/strict';
globalThis.localStorage = (() => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; })();
globalThis.document = globalThis.document || { hidden: false, documentElement: {}, addEventListener() {}, removeEventListener() {} };
const { createStore } = await import('../../src/js/core/store.js');
const { createNearbyEngine, AUTO_MIN } = await import('../../src/js/services/nearby.js');
const { encode } = await import('../../src/js/utils/geohash.js');
const me = { lat: -6.2088, lng: 106.8456 };
// 약 7km 북쪽에 사람 1명 → 5km 반경에서는 0명, 10km 에서 1명
const far = { uid: 'u2', g: encode(me.lat + 0.063, me.lng), t: Date.now(), n: 'A', e: '🙂' };
function setup(extra = {}) {
  const calls = [];
  const backend = { async queryNearby(lat, lng, r) { calls.push(r); return r >= 10000 ? [far] : []; } };
  const store = createStore({ me, user: { uid: 'u1' }, blocked: [], filters: {}, sort: 'closest', aff: {}, profile: {}, nearby: [], radius: 5000, radiusAuto: null, autoRadius: true, ...extra });
  const eng = createNearbyEngine({ backend, store });
  return { calls, store, eng };
}
test('결과가 AUTO_MIN 미만이면 반경을 단계적으로 넓혀 찾고 radiusAuto 에 기록', async () => {
  assert.equal(AUTO_MIN, 3);
  const { calls, store, eng } = setup(); eng.start();
  await new Promise((r) => setTimeout(r, 50));
  assert.deepEqual(calls.slice(0, 3), [5000, 10000, 20000]);
  assert.equal(store.get().radiusAuto, 20000); // 1명 < 3명이라 끝(20km)까지
  assert.equal(store.get().nearby.length, 1);
  eng.stop();
});
test('자동 확장을 끄면 선택한 반경만 조회', async () => {
  const { calls, store, eng } = setup({ autoRadius: false }); eng.start();
  await new Promise((r) => setTimeout(r, 50));
  assert.deepEqual(calls.slice(0, 1), [5000]); assert.equal(store.get().radiusAuto, 5000); assert.equal(store.get().nearby.length, 0);
  eng.stop();
});

test.after(() => setTimeout(() => process.exit(0), 100).unref());
const NA = await import('../../src/js/services/newaccount.js');
const MG = await import('../../src/js/services/msgguard.js');
test('신규 계정: 24시간 이내만 제한, 인사 5명 한도, c 없으면 제한 없음', () => {
  const now = Date.now();
  assert.equal(NA.isNewAccount({ c: now - 3600e3 }, now), true);
  assert.equal(NA.isNewAccount({ c: now - 25 * 3600e3 }, now), false);
  assert.equal(NA.isNewAccount({}, now), false);
  const sent = Object.fromEntries([1, 2, 3, 4, 5].map((i) => [`u${i}`, now - 1000]));
  assert.equal(NA.newbieWaveLeft({ c: now - 3600e3 }, sent, now), 0);
  assert.equal(NA.newbieWaveLeft({ c: now - 3600e3 }, { u1: now }, now), 4);
  assert.equal(NA.newbieWaveLeft({ c: now - 48 * 3600e3 }, sent, now), Infinity);
});
test('연락처·링크 감지', () => {
  for (const s of ['wa.me/628123', 'hubungi di 0812-3456-7890', 'ig: @budi_88', 'a@b.com', 'kunjungi situs.com', '카톡 아이디 abc', '+62 812 3456 7890']) assert.equal(MG.hasContactInfo(s), true, s);
  for (const s of ['안녕하세요 반가워요', 'Halo, salam kenal!', '저는 62세예요', 'hobi saya memancing']) assert.equal(MG.hasContactInfo(s), false, s);
});
test('인니어·한국어 사기 문구 탐지(money/code)와 정상 문장 오탐 없음', () => {
  for (const s of ['tolong isi pulsa dulu ya', 'saya butuh uang untuk berobat', 'kirim ke nomor rekening saya', '통관비를 먼저 보내주세요', '투자 리딩방 들어오세요', '원금 보장 수익']) assert.equal(MG.scan(s), 'money', s);
  for (const s of ['kirim kode OTP anda', 'PIN ATM kamu berapa', '카드 번호 알려줘']) assert.equal(MG.scan(s), 'code', s);
  for (const s of ['오늘 날씨가 좋네요', 'Selamat pagi, apa kabar?', '같이 산책해요']) assert.equal(MG.scan(s), '', s);
});
test('모든 src/js 파일이 문법 오류 없이 파싱된다(뷰는 단위 테스트에서 import 되지 않으므로)', async () => {
  const { execFileSync } = await import('node:child_process'); const fs = await import('node:fs'); const path = await import('node:path');
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []));
  for (const f of walk(new URL('../../src/js', import.meta.url).pathname)) execFileSync('node', ['--check', f]);
});
// ── v5.7.1: 격자 상한(60)에 걸린 칸을 한 단계 더 잘게 조회 ──
const GH = await import('../../src/js/utils/geohash.js');
test('queryWithSplit: 상한에 안 걸리면 그대로 1회, 걸린 칸만 자식 32개로 재조회', async () => {
  const calls = [];
  const fetchOk = async (p) => { calls.push(p); return p === 'qq' ? Array.from({ length: 5 }, (_, i) => ({ k: `${p}${i}` })) : []; };
  const a = await GH.queryWithSplit(fetchOk, ['qq', 'qr'], 5, 6);
  assert.equal(a.rows.length, 0); // qq 는 상한(5)에 걸려 자식으로 쪼개졌고 자식은 모두 빈 칸
  assert.equal(calls.filter((c) => c.length === 3).length, 32);
  const calls2 = []; const fetch2 = async (p) => { calls2.push(p); return [{ k: p }]; };
  const b = await GH.queryWithSplit(fetch2, ['qq', 'qr'], 5, 6);
  assert.equal(b.rows.length, 2); assert.equal(calls2.length, 2); assert.equal(b.saturated, 0);
});
test('queryWithSplit: 최대 정밀도에서 상한에 걸리면 더 못 쪼개고 saturated 로 집계', async () => {
  const full = async () => Array.from({ length: 5 }, (_, i) => ({ k: i }));
  const r = await GH.queryWithSplit(full, ['qqguy3'], 5, 6);
  assert.equal(r.rows.length, 5); assert.equal(r.saturated, 1);
});
test('childPrefixes: 32개, 모두 부모로 시작', () => {
  const c = GH.childPrefixes('qq'); assert.equal(c.length, 32); assert.ok(c.every((x) => x.startsWith('qq') && x.length === 3)); assert.equal(new Set(c).size, 32);
});
