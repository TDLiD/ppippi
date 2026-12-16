// v6.12.5: 링크 미리보기(Open Graph) — 카카오톡·메시지·SNS 가 읽는 태그와 이미지가 올바른지
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const html = readFileSync(new URL('index.html', root), 'utf8');
const meta = (k) => (html.match(new RegExp(`<meta (?:property|name)="${k}" content="([^"]*)"`)) || [])[1];
const BASE = 'https://tdlid.github.io/ppippi/';

test('필수 OG 태그가 모두 있다', () => {
  for (const k of ['og:type', 'og:site_name', 'og:url', 'og:title', 'og:description', 'og:image', 'og:image:width', 'og:image:height', 'og:image:alt', 'twitter:card', 'twitter:image']) assert.ok(meta(k), k);
});
test('주소와 이미지는 절대 https 주소(상대 주소는 크롤러가 못 읽음)', () => {
  for (const k of ['og:url', 'og:image', 'twitter:image']) assert.ok(meta(k).startsWith('https://'), k);
  assert.equal(meta('og:url'), BASE);
  assert.ok(meta('og:image').startsWith(BASE));
});
test('og:image 파일이 저장소에 있고 크기·용량이 적당하다', () => {
  const rel = meta('og:image').slice(BASE.length);
  const f = new URL(rel, root); assert.ok(existsSync(f), rel);
  const buf = readFileSync(f); assert.equal(buf[0], 0xff); assert.equal(buf[1], 0xd8); // JPEG
  assert.ok(statSync(f).size < 300 * 1024, '300KB 미만(카카오·메신저 권장)');
  // JPEG SOF 에서 크기 읽기
  let i = 2; let w = 0; let h = 0;
  while (i < buf.length) { if (buf[i] !== 0xff) { i++; continue; } const m = buf[i + 1]; if (m >= 0xc0 && m <= 0xc3) { h = buf.readUInt16BE(i + 5); w = buf.readUInt16BE(i + 7); break; } i += 2 + buf.readUInt16BE(i + 2); }
  assert.equal(w, Number(meta('og:image:width'))); assert.equal(h, Number(meta('og:image:height')));
  assert.ok(w >= 600 && Math.abs(w / h - 1.91) < 0.05, `${w}x${h}`);
});
test('제목·설명은 비어 있지 않고 설명은 길이가 적당하다', () => {
  assert.ok(meta('og:title').length >= 5); const d = meta('og:description'); assert.ok(d.length >= 20 && d.length <= 120);
});
