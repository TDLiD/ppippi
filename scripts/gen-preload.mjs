// index.html 의 <!-- preload:start --> … <!-- preload:end --> 구간을 모듈 그래프에서 자동 생성한다.
// 목적: ES 모듈은 import 를 읽어야 다음 파일을 알 수 있어 깊이만큼 왕복이 쌓인다(모바일에서 매우 느림).
//       modulepreload 로 첫 HTML 파싱 시점에 전부 병렬 요청하게 한다.
// 사용: node scripts/gen-preload.mjs        (index.html 갱신)
//       node scripts/gen-preload.mjs --check (동기화 확인, 단위 테스트가 호출)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// v5.9.1: 공통(핵심) 그래프만 항상 사전 로딩한다. 환영 화면·각 뷰 전용 모듈은 '지금 주소에서 실제로 쓸 것'만 인라인 스크립트가 추가한다(회원이 대시보드를 열 때 환영 화면용 80KB 를 받지 않도록).
const ENTRIES = ['src/js/main.js', 'src/js/services/backend/index.js', 'src/js/services/backend/firebase.js'];
const SKIP = new Set(['src/js/ui/debug.js']); // ?debug 전용
const RE = /(?:^|[\n;])\s*(?:import|export)\s[^'"`;]*?from\s*['"](\.[^'"]+)['"]|(?:^|[\n;])\s*import\s*['"](\.[^'"]+)['"]/g;

export function graph(entries = ENTRIES, exclude = new Set()) {
  const seen = new Set(); const order = [];
  const visit = (rel) => {
    if (seen.has(rel) || SKIP.has(rel) || exclude.has(rel)) return; seen.add(rel);
    const src = readFileSync(join(ROOT, rel), 'utf8');
    for (const m of src.matchAll(RE)) visit(relative(ROOT, resolve(ROOT, dirname(rel), m[1] || m[2])).replaceAll('\\', '/'));
    order.push(rel);
  };
  entries.forEach(visit);
  return order.filter((r) => r !== 'src/js/main.js'); // main.js 는 <script type=module> 이 직접 요청
}

/** 환영 화면에서만 쓰는 모듈(핵심 그래프 제외) */
export function welcomeGraph() { return graph(['src/js/ui/views/welcome.js'], new Set(graph())); }
/** 라우트(routes.js 의 import('./ui/views/X.js'))별로 그 화면에서만 쓰는 모듈(핵심 제외), 경로의 :파라미터는 뗀다 → {'/dashboard': [...], '/chat': [...]} */
export function routeGraphs() {
  const core = new Set(graph()); const src = readFileSync(join(ROOT, 'src/js/routes.js'), 'utf8'); const out = {};
  for (const m of src.matchAll(/path:\s*'([^']+)'[^\n]*?import\('\.\/(ui\/views\/[^']+)'\)/g)) {
    const key = m[1].replace(/\/:[^/]+/g, ''); if (key === '/welcome') continue;
    out[key] = graph([`src/js/${m[2]}`], core);
  }
  return out;
}

export function block() {
  const lines = graph().map((r) => `  <link rel="modulepreload" href="${r}">`);
  const data = JSON.stringify({ w: welcomeGraph(), r: routeGraphs() });
  // 주소(#/경로)와 로그인 기록으로 "지금 열 화면"의 전용 모듈을 main.js 와 병렬로 받는다(뷰 → 하위 컴포넌트로 이어지는 순차 왕복 제거)
  const script = `  <script>(function(){var D=${data},h='',inn=false;try{h=(location.hash||'').replace(/^#/,'').split('?')[0];inn=localStorage.getItem('ppippi.authHint')==='"in"'}catch(e){}var l;if(!inn&&(h===''||h==='/welcome'))l=D.w;else{var b='';for(var k in D.r)if((h===k||h.indexOf(k+'/')===0)&&k.length>b.length)b=k;l=D.r[b||'/dashboard']||[]}for(var i=0;i<l.length;i++){var e=document.createElement('link');e.rel='modulepreload';e.href=l[i];document.head.appendChild(e)}})()</script>`;
  return `<!-- preload:start (scripts/gen-preload.mjs 가 생성 — 직접 수정 금지) -->\n${lines.join('\n')}\n${script}\n  <!-- preload:end -->`;
}

export function apply(html) {
  return html.replace(/<!-- preload:start[\s\S]*?<!-- preload:end -->/, block());
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const p = join(ROOT, 'index.html'); const html = readFileSync(p, 'utf8'); const next = apply(html);
  if (process.argv.includes('--check')) { if (html !== next) { console.error('index.html 의 modulepreload 목록이 최신이 아닙니다: node scripts/gen-preload.mjs'); process.exit(1); } console.log('preload OK'); }
  else { writeFileSync(p, next); console.log(`preload ${graph().length} modules`); }
}
