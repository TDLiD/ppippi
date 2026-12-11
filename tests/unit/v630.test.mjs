import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mergeSticky } from '../../src/js/services/sticky.js';
import { filterCountries, norm } from '../../src/js/ui/components/country-picker.js';
const require = createRequire(import.meta.url);
const { parseRss, gnUrl } = require('../../functions/lib/news-core.js');

test('mergeSticky: 잠깐 빠진 접속자는 유예 동안 유지, 유예·하트비트가 지나면 제거, 돌아오면 최신 행으로', () => {
  const miss = new Map(); const A = { uid: 'a', t: 1000 }; const B = { uid: 'b', t: 1000 };
  let cur = mergeSticky([], [A, B], miss, 1000, { graceMs: 75000, staleMs: 300000 });
  assert.equal(cur.length, 2);
  cur = mergeSticky(cur, [B], miss, 20000, { graceMs: 75000, staleMs: 300000 }); // a 가 조회에서 빠짐
  assert.deepEqual(cur.map((r) => r.uid).sort(), ['a', 'b']);
  cur = mergeSticky(cur, [B], miss, 70000, { graceMs: 75000, staleMs: 300000 }); // 아직 유예 안(처음 빠진 20000 기준 50초)
  assert.equal(cur.length, 2);
  cur = mergeSticky(cur, [B], miss, 100000, { graceMs: 75000, staleMs: 300000 }); // 유예 초과(80초)
  assert.deepEqual(cur.map((r) => r.uid), ['b']);
  cur = mergeSticky(cur, [A2(), B], miss, 110000, { graceMs: 75000, staleMs: 300000 }); // 돌아옴 → 새 행
  assert.equal(cur.find((r) => r.uid === 'a').t, 109000);
  function A2() { return { uid: 'a', t: 109000 }; }
});
test('mergeSticky: 마지막 하트비트가 stale 이면 유예 중이어도 유지하지 않는다', () => {
  const miss = new Map(); const A = { uid: 'a', t: 0 };
  const cur = mergeSticky([A], [], miss, 400000, { graceMs: 75000, staleMs: 300000 });
  assert.equal(cur.length, 0);
});
test('국가 검색: 한글·영어·코드, 발음 기호 무시, 시작 일치 우선', () => {
  const items = [{ cc: 'ID', name: '인도네시아', en: 'Indonesia' }, { cc: 'IN', name: '인도', en: 'India' }, { cc: 'KR', name: '대한민국', en: 'South Korea' }, { cc: 'RE', name: '레위니옹', en: 'Réunion' }];
  assert.deepEqual(filterCountries(items, '인도').map((x) => x.cc), ['IN', 'ID']); // 정확히 '인도'로 시작: 인도 → 인도네시아 (이름순)
  assert.deepEqual(filterCountries(items, 'indo').map((x) => x.cc), ['ID']);
  assert.deepEqual(filterCountries(items, 'kr').map((x) => x.cc), ['KR']);
  assert.deepEqual(filterCountries(items, 'reunion').map((x) => x.cc), ['RE']);
  assert.equal(filterCountries(items, '').length, 4); assert.equal(filterCountries(items, 'zzz').length, 0); assert.equal(norm(' É '), 'e');
});
test('현지 뉴스 RSS: 최근 기사만·최신순·출처 분리·중복 제거', () => {
  const now = Date.parse('2026-12-11T03:00:00Z');
  const it = (t, p, s = 'Kompas') => `<item><title>${t} - ${s}</title><link>https://news.google.com/rss/articles/${encodeURIComponent(t)}</link><pubDate>${new Date(p).toUTCString()}</pubDate><source url="https://k.test">${s}</source></item>`;
  const xml = `<rss><channel>${it('A &amp; B', now - 3600e3)}${it('Fresh', now - 600e3)}${it('Fresh', now - 500e3)}${it('Old', now - 5 * 86400e3)}${it('Future', now + 5 * 3600e3)}</channel></rss>`;
  const r = parseRss(xml, now);
  assert.deepEqual(r.map((x) => x.t), ['Fresh', 'A & B']); assert.equal(r[0].s, 'Kompas'); assert.ok(r[0].u.startsWith('https://')); assert.deepEqual(parseRss('', now), []);
  assert.match(gnUrl('ID'), /hl=id&gl=ID/); assert.match(gnUrl('US'), /hl=en&gl=US/);
});
