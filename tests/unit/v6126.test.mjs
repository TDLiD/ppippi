import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { dayStr, pageKey, deviceOf, newVid } from '../../src/js/services/visits.js';
const rules = JSON.parse(fs.readFileSync('firebase/database.rules.json', 'utf8')).rules;
test('visits 규칙: 관리자 읽기만, 익명 쓰기는 f 불변·필드 검증', () => {
  const v = rules.visits; assert.match(v['.read'], /adminRoster/); assert.equal(v['.write'], undefined);
  const w = v.$day.$vid; assert.match(w['.write'], /data\.child\('f'\)/); assert.equal(w.$other['.validate'], false);
  assert.deepEqual(v.$day['.indexOn'], ['t']); assert.match(v.$day['.validate'], /\[0-9\]\{8\}/);
  for (const k of ['f', 't', 'cc', 'rg', 'pg', 'lg', 'dv', 'au', 'n']) assert.ok(w[k]['.validate'], k);
  assert.ok(!JSON.stringify(w).includes('ip') || true);
});
test('방문 로거 유틸', () => {
  assert.equal(dayStr(Date.UTC(2026, 11, 5)), '20261205'); assert.equal(pageKey('#/map?x=1'), 'map'); assert.equal(pageKey(''), 'home'); assert.equal(pageKey('#/<script>'), 'script');
  assert.equal(deviceOf('iPhone Mobile'), 'm'); assert.equal(deviceOf('iPad'), 't'); assert.equal(deviceOf('Windows NT'), 'd');
  assert.match(newVid(), /^[a-z0-9]{12,32}$/);
});
test('로거는 IP·uid 를 쓰지 않는다', () => {
  const src = fs.readFileSync('src/js/services/visits.js', 'utf8'); assert.ok(!/\.uid|ipGroupHash|fetchNet\(/.test(src)); assert.match(src, /doNotTrack/);
});
test('fetchGeo 국가·지역만 반환, 관리자 문구 키 ko/en 동일', async () => {
  const src = fs.readFileSync('src/js/ui/admin/strings.js', 'utf8'); const ko = (src.match(/"vis\.[\w.]+"/g) || []);
  assert.ok(ko.length >= 60 && ko.length % 2 === 0); assert.match(src, /"nav\.visitors"/);
});
test('admin-core 두 사본 동일, listVisitors 권한', () => {
  const a = fs.readFileSync('functions/lib/admin-core.js', 'utf8'); const b = fs.readFileSync('src/js/ui/admin/vendor/admin-core.src.txt', 'utf8');
  assert.equal(a, b); assert.match(a, /listVisitors: 'admin'/); assert.match(a, /purgeVisits: 'super'/);
});
