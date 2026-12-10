// v5.9.1: 로딩 성능(사전 로딩 구조·언어 사전 지연 로딩·정적 첫 화면)과 반응형 보강
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
test.after(() => setTimeout(() => process.exit(0), 100).unref());
test('i18n: ko 사전을 정적으로 import 하지 않는다(선택한 언어만 내려받음)', () => {
  const s = read('src/js/i18n/index.js');
  assert.ok(!/^import\s+\{\s*ko\s*\}\s+from/m.test(s)); assert.match(s, /await import\(`\.\/\$\{lang\}\.js`\)/);
});
test('index.html: 스타일시트가 모듈 사전 로딩보다 앞, 선택 언어(ko 포함) 사전만 미리 받고, 화면별 선로딩 스크립트와 정적 첫 화면 문구가 있다', () => {
  const h = read('index.html');
  assert.ok(h.indexOf('rel="stylesheet" href="src/css/tokens.css') < h.indexOf('<!-- preload:start'));
  assert.match(h, /\['ko', 'en', 'id', 'ja', 'zh'\]\.indexOf\(lg\)/);
  assert.match(h, /<script>\(function\(\)\{var D=\{"w":\[/); assert.match(h, /class="boot-note"/); assert.match(h, /fetchpriority="high"/);
  assert.ok(!h.includes('rel="modulepreload" href="src/js/ui/views/welcome.js"'), '환영 화면 모듈은 공통 사전 로딩 목록에 없다');
});
test('main.js: 한가할 때 미리 받기는 공개 화면(환영·약관)을 제외하고 하단 탭 화면을 먼저', () => {
  const s = read('src/js/main.js'); assert.match(s, /!r\.public/); assert.match(s, /\(y\.tab \? 1 : 0\) - \(x\.tab \? 1 : 0\)/); assert.match(s, /effectiveType/);
});
test('반응형: 터치 대상·보조 글자 최소 크기 규칙이 있다', () => {
  const l = read('src/css/layout.css'); assert.match(l, /\.brand \{ min-height: 44px; \}/); assert.match(l, /@media \(pointer: coarse\) \{[\s\S]*\.lang-switch button::after \{ content: ''; position: absolute; inset: -7px -3px; \}/);
  assert.match(read('src/css/footer.css'), /\.site-footer \.sf-links a \{ display: inline-flex; align-items: center; min-height: 36px/);
  assert.match(read('src/css/tabs.css'), /\.vbadge\.vbadge-label \{[^}]*font-size: \.76rem/);
});
