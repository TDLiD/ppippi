import test from 'node:test'; import assert from 'node:assert/strict';
import { fetchNet, ipGroupHash } from '../../src/js/utils/netinfo.js';
const realFetch = globalThis.fetch;
test('ipGroupHash: 같은 IP → 같은 64자 hex, 다른 IP → 다른 값, 원문 미포함', async () => {
  const a = await ipGroupHash('1.2.3.4'); assert.match(a, /^[a-f0-9]{64}$/); assert.equal(a, await ipGroupHash(' 1.2.3.4 ')); assert.notEqual(a, await ipGroupHash('1.2.3.5'));
});
test('fetchNet: Cloudflare trace 파싱', async () => {
  globalThis.fetch = async () => ({ ok: true, text: async () => 'fl=1\nip=203.0.113.9\nloc=ID\n' });
  assert.deepEqual(await fetchNet(), { ip: '203.0.113.9', cc: 'ID' });
});
test('fetchNet: 1차 실패 시 api.country.is 로 대체, 둘 다 실패하면 null(예외 없음)', async () => {
  globalThis.fetch = async (u) => { if (String(u).includes('cloudflare')) throw new Error('blocked'); return { ok: true, json: async () => ({ ip: '198.51.100.7', country: 'KR' }) }; };
  assert.deepEqual(await fetchNet(), { ip: '198.51.100.7', cc: 'KR' });
  globalThis.fetch = async () => { throw new Error('offline'); };
  assert.equal(await fetchNet(), null);
});
test.after(() => { globalThis.fetch = realFetch; });
test('fetchNet: 1·2차가 막혀도 3차(ipwho.is)로 성공', async () => {
  globalThis.fetch = async (u) => { if (!String(u).includes('ipwho')) throw new Error('blocked'); return { ok: true, json: async () => ({ ip: '192.0.2.5', country_code: 'ID' }) }; };
  assert.deepEqual(await fetchNet(), { ip: '192.0.2.5', cc: 'ID' });
});
