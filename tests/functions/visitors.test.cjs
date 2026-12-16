'use strict';
const test = require('node:test'); const assert = require('node:assert/strict');
const core = require('../../functions/lib/admin-core.js');
test('listVisitors: 집계·실시간·IP 필드 없음', async () => {
  const now = Date.now(); const day = new Date(now).toISOString().slice(0, 10).replace(/-/g, '');
  const data = { [`visits/${day}`]: { aaaaaaaaaaaa1: { f: now - 9e5, t: now - 60000, cc: 'KR', rg: 'Seoul', pg: 'map', au: 'n', dv: 'm', lg: 'ko', n: 3 }, bbbbbbbbbbbb2: { f: now - 9e5, t: now - 900000, cc: 'ID', pg: 'home', au: 'g', dv: 'd', lg: 'id', n: 1, ip: '1.2.3.4' } } };
  const snapOf = (v) => ({ exists: () => v != null, val: () => v, forEach: (f) => { Object.entries(v || {}).forEach(([k, x]) => f({ key: k, val: () => x })); } });
  const db = { ref: (p) => ({ orderByChild: () => ({ limitToLast: () => ({ get: async () => snapOf(data[p]) }) }), get: async () => snapOf(data[p]) }) };
  const c = core.createCore({ db, auth: {}, config: { browserMode: true } });
  const out = await c._h.listVisitors({ uid: 'x', role: 'admin' }, { days: 1 });
  assert.equal(out.total, 2); assert.equal(out.liveCount, 1); assert.deepEqual(out.byCountry.map((x) => x[0]).sort(), ['ID', 'KR']); assert.equal(out.byRegion[0][1], 'Seoul');
  assert.ok(!JSON.stringify(out).includes('1.2.3.4'));
});
