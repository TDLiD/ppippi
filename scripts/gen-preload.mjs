// index.html 의 <!-- preload:start --> … <!-- preload:end --> 구간을 모듈 그래프에서 자동 생성한다.
// 목적: ES 모듈은 import 를 읽어야 다음 파일을 알 수 있어 깊이만큼 왕복이 쌓인다(모바일에서 매우 느림).
//       modulepreload 로 첫 HTML 파싱 시점에 전부 병렬 요청하게 한다.
// 사용: node scripts/gen-preload.mjs        (index.html 갱신)
//       node scripts/gen-preload.mjs --check (동기화 확인, 단위 테스트가 호출)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ENTRIES = ['src/js/main.js', 'src/js/ui/views/welcome.js', 'src/js/services/backend/index.js', 'src/js/services/backend/firebase.js'];
const SKIP = new Set(['src/js/ui/debug.js']); // ?debug 전용
const RE = /(?:^|[\n;])\s*(?:import|export)\s[^'"`;]*?from\s*['"](\.[^'"]+)['"]|(?:^|[\n;])\s*import\s*['"](\.[^'"]+)['"]/g;

export function graph() {
  const seen = new Set(); const order = [];
  const visit = (rel) => {
    if (seen.has(rel) || SKIP.has(rel)) return; seen.add(rel);
    const src = readFileSync(join(ROOT, rel), 'utf8');
    for (const m of src.matchAll(RE)) visit(relative(ROOT, resolve(ROOT, dirname(rel), m[1] || m[2])).replaceAll('\\', '/'));
    order.push(rel);
  };
  ENTRIES.forEach(visit);
  return order.filter((r) => r !== 'src/js/main.js'); // main.js 는 <script type=module> 이 직접 요청
}

export function block() {
  const lines = graph().map((r) => `  <link rel="modulepreload" href="${r}">`);
  return `<!-- preload:start (scripts/gen-preload.mjs 가 생성 — 직접 수정 금지) -->\n${lines.join('\n')}\n  <!-- preload:end -->`;
}

export function apply(html) {
  return html.replace(/<!-- preload:start[\s\S]*?<!-- preload:end -->/, block());
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const p = join(ROOT, 'index.html'); const html = readFileSync(p, 'utf8'); const next = apply(html);
  if (process.argv.includes('--check')) { if (html !== next) { console.error('index.html 의 modulepreload 목록이 최신이 아닙니다: node scripts/gen-preload.mjs'); process.exit(1); } console.log('preload OK'); }
  else { writeFileSync(p, next); console.log(`preload ${graph().length} modules`); }
}
