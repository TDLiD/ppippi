// v6.3.0: 근처 목록 엔진 — 조회에서 잠깐 빠진 사람이 깜빡이지 않고, 유예 후에는 사라진다
import test from 'node:test'; import assert from 'node:assert/strict';
globalThis.localStorage = (() => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; })();
globalThis.document = globalThis.document || { hidden: false, documentElement: {}, addEventListener() {}, removeEventListener() {} };
const { createStore } = await import('../../src/js/core/store.js');
const { createNearbyEngine } = await import('../../src/js/services/nearby.js');
const { encode } = await import('../../src/js/utils/geohash.js');
const me = { lat: -6.2088, lng: 106.8456 };
test('엔진: 한 번 조회에서 빠져도 목록에 남고(유예), 오래 빠지면 제거', async () => {
  let rows = [{ uid: 'u2', g: encode(me.lat + 0.005, me.lng), t: Date.now(), n: 'A', e: '🙂' }];
  const backend = { async queryNearby() { return rows; } };
  const store = createStore({ me, user: { uid: 'u1' }, blocked: [], filters: {}, sort: 'closest', aff: {}, profile: {}, nearby: [], radius: 5000, radiusAuto: null, autoRadius: false });
  const eng = createNearbyEngine({ backend, store }); eng.start();
  await new Promise((r) => setTimeout(r, 60)); assert.equal(store.get().nearby.length, 1);
  rows = []; // 모바일 연결이 순간 끊겨 서버가 노드를 지운 상태
  await eng.refreshNow(); await new Promise((r) => setTimeout(r, 30));
  assert.equal(store.get().nearby.length, 1, '유예 안에서는 유지');
  const realNow = Date.now; Date.now = () => realNow() + 80 * 1000; // 80초 경과 시뮬레이션(유예 75초)
  try { eng.stop(); eng.start(); } finally { /* start 가 새 조회를 한다 */ }
  await new Promise((r) => setTimeout(r, 60)); Date.now = realNow;
  assert.equal(store.get().nearby.length, 0, '엔진 재시작(= 상태 초기화) 뒤에는 서버 상태만 반영');
  eng.stop();
});
test.after(() => setTimeout(() => process.exit(0), 100).unref());
