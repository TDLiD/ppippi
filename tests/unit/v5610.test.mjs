// v5.6.10: 푸터 로고·WhatsApp 아이콘/QR, 뉴스 키워드(인도네시아·인니·자카르타) 균형 선택
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { COMPANY, WHATSAPP_URL } = await import('../../src/js/config/company.js');
const P = await import('../../src/js/services/placeinfo.js');
const { parseNaver, balanced, NEWS_V } = require('../../functions/lib/news-core.js');
test('WhatsApp 번호: +82 10-7714-0910 → wa.me/821077140910', () => {
  assert.equal(COMPANY.whatsapp, '821077140910'); assert.equal(WHATSAPP_URL, 'https://wa.me/821077140910');
});
test('QR 이미지 · 아이콘 파일이 있고 QR 은 SVG', () => {
  for (const f of ['whatsapp-qr.svg', 'whatsapp-64.webp', 'whatsapp-128.webp', 'logo-kr-48.webp', 'logo-kr-96.webp']) assert.ok(fs.statSync(new URL(`../../assets/img/${f}`, import.meta.url)).size > 500, f);
  assert.match(fs.readFileSync(new URL('../../assets/img/whatsapp-qr.svg', import.meta.url), 'utf8'), /^<svg /);
});
test('푸터 문구 키: 5개 언어 모두 {phone} 포함', async () => {
  for (const l of ['ko', 'en', 'id', 'ja', 'zh']) { const d = (await import(`../../src/js/i18n/${l}.js`))[l]; assert.match(d['footer.wa'], /\{phone\}/, l); assert.match(d['footer.waQr'], /\{phone\}/, l); }
});
const mk = (title, i) => ({ title, link: `https://a.test/${i}`, originallink: `https://a.test/${i}`, pubDate: new Date(Date.UTC(2026, 11, 9, 10, 59 - i)).toUTCString() });
test('서버: 인도네시아 기사가 최신 10건을 독점해도 인니·자카르타 기사가 함께 뽑힘', () => {
  const items = Array.from({ length: 25 }, (_, i) => mk(`인도네시아 소식 ${i}`, i)); items.push(mk('인니 광물 수출 확대', 90), mk('자카르타 홍수 피해', 91)); items[25].pubDate = items[26].pubDate = new Date(Date.UTC(2026, 11, 8)).toUTCString();
  const out = parseNaver({ items }, 10, ['인도네시아', '인니', '자카르타']);
  assert.equal(out.length, 10); assert.ok(out.some((x) => x.t.includes('인니'))); assert.ok(out.some((x) => x.t.includes('자카르타')));
  assert.deepEqual(out.map((x) => x.p), [...out.map((x) => x.p)].sort((a, b) => b - a)); // 최신순 유지
  assert.ok(NEWS_V >= 3);
});
test('서버: 키워드가 하나뿐이거나 기사가 적으면 그대로', () => {
  assert.equal(parseNaver({ items: [mk('한국 뉴스', 1)] }, 10, ['한국']).length, 1); assert.deepEqual(balanced([1, 2, 3], ['a'], 2, String), [1, 2]);
});
test('앱(GDELT 보조 경로): 같은 균형 선택', () => {
  const arts = Array.from({ length: 20 }, (_, i) => ({ title: `인도네시아 ${i}`, url: `https://a.test/${i}` })); arts.push({ title: '인니 소식', url: 'https://a.test/x' });
  const r = P.parseNews({ articles: arts }, 10, ['인도네시아', '인니', '자카르타']); assert.equal(r.length, 10); assert.ok(r.some((x) => x.title.includes('인니')));
  assert.equal(P.parseNews({ articles: arts }, 4).length, 4); // 키워드 없는 일반 뉴스는 기존대로
});
