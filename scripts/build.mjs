// v6.14.0: 운영용 번들 빌드 — `npm run build` → dist/ (GitHub Pages 에 그대로 올릴 폴더).
//  · JS: esbuild 로 main.js 를 하나로 묶고(분할: 관리자·언어·지도 등은 필요할 때 받는 조각) 압축 → 첫 방문 요청 110개 → 약 10개
//  · CSS: 9개 → 5개 묶음으로 압축. 로그인 기록이 있으면 앱용(tabs·dashboard), 없으면 환영용(landing)만 렌더링을 막고 나머지는 뒤에서 받는다(원래 순서 그대로 적용)
//  · index.html 을 dist 용으로 다시 쓴다(개별 모듈 modulepreload 제거). 소스 index.html 은 개발용 그대로.
// 개발은 지금처럼 `python -m http.server`(번들 없이)로 한다.
import { build, transform } from 'esbuild';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'dist');
const R = (p) => join(ROOT, p);
const hash = (s) => createHash('sha256').update(s).digest('hex').slice(0, 8);
const kb = (n) => `${(n / 1024).toFixed(0)}KB`;

export async function runBuild({ quiet = false } = {}) {
  rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
  const log = (...a) => { if (!quiet) console.log(...a); };

  // 1) JS
  const res = await build({
    entryPoints: [R('src/js/main.js')], outdir: join(OUT, 'js'), entryNames: 'app-[hash]', chunkNames: 'c/[name]-[hash]',
    bundle: true, splitting: true, format: 'esm', target: ['es2022'], minify: true, legalComments: 'none', metafile: true, logLevel: 'warning',
    external: ['https://*'], // Firebase SDK(CDN) 는 그대로 CDN 에서
  });
  const outs = Object.entries(res.metafile.outputs);
  const entry = outs.find(([, o]) => o.entryPoint === 'src/js/main.js');
  const entryFile = entry[0].replace(/^.*dist\//, '');
  // 정적 import 로 이어지는 조각 목록(깊이 만큼의 왕복을 없애려고 modulepreload 로 한꺼번에 요청)
  const byFile = Object.fromEntries(outs.map(([k, o]) => [k.replace(/^.*dist\//, ''), o]));
  const closure = (f, seen = new Set()) => { if (seen.has(f) || !byFile[f]) return seen; seen.add(f); for (const i of byFile[f].imports) if (i.kind === 'import-statement') closure(i.path.replace(/^.*dist\//, ''), seen); return seen; };
  const byEntry = (ep) => { const e = outs.find(([, o]) => o.entryPoint === ep); return e ? e[0].replace(/^.*dist\//, '') : null; };
  const core = [...closure(entryFile)].filter((f) => f !== entryFile);
  const langs = Object.fromEntries(['ko', 'en', 'id', 'ja', 'zh'].map((l) => [l, byEntry(`src/js/i18n/${l}.js`)]).filter(([, f]) => f));
  const viewIn = byEntry('src/js/ui/views/dashboard.js'); const viewOut = byEntry('src/js/ui/views/welcome.js');
  const pre = (f) => [...closure(f)];
  const jsBytes = outs.reduce((a, [, o]) => a + o.bytes, 0);
  log(`JS  ${outs.length}개 조각, 합계 ${kb(jsBytes)} (엔트리 ${kb(entry[1].bytes)})`);

  // 2) CSS — 원래 적용 순서(tokens, layout, components, premium, tabs, landing, dashboard, trust, footer, deck)를 그대로 유지하는 5묶음
  const GROUPS = [
    ['a', ['tokens', 'layout', 'components', 'premium'], 'core'],
    ['t', ['tabs'], 'app'],
    ['l', ['landing'], 'landing'],
    ['d', ['dashboard'], 'app'],
    ['z', ['trust', 'footer', 'deck'], 'core'],
  ];
  mkdirSync(join(OUT, 'css'), { recursive: true });
  const cssFiles = [];
  for (const [id, names, kind] of GROUPS) {
    const src = names.map((n) => readFileSync(R(`src/css/${n}.css`), 'utf8')).join('\n');
    const min = (await transform(src, { loader: 'css', minify: true, legalComments: 'none' })).code;
    const file = `css/${id}-${hash(min)}.css`; writeFileSync(join(OUT, file), min); cssFiles.push({ file, kind, bytes: min.length });
  }
  const admin = (await transform(readFileSync(R('src/css/admin.css'), 'utf8'), { loader: 'css', minify: true })).code;
  mkdirSync(join(OUT, 'src/css'), { recursive: true }); writeFileSync(join(OUT, 'src/css/admin.css'), admin);
  log(`CSS ${cssFiles.length}개 합계 ${kb(cssFiles.reduce((a, c) => a + c.bytes, 0))} (core ${kb(cssFiles.filter((c) => c.kind === 'core').reduce((a, c) => a + c.bytes, 0))})`);

  // 3) index.html 다시 쓰기
  let html = readFileSync(R('index.html'), 'utf8');
  html = html.replace(/<link rel="stylesheet" href="src\/css\/[^"]+">\n?/g, '');
  html = html.replace(/<!-- preload:start[\s\S]*?<!-- preload:end -->\n?/, '');
  html = html.replace(/<script type="module" src="src\/js\/main\.js[^"]*"><\/script>/, `<script type="module" src="${entryFile}"></script>`);
  const loader = `<script>window.__PPIPPI_BUNDLED__=1;(function(){var P=${JSON.stringify({ core, langs, viewIn: viewIn ? pre(viewIn) : [], viewOut: viewOut ? pre(viewOut) : [] })};var F=${JSON.stringify(cssFiles.map((c) => [c.file, c.kind]))};var h=0;try{h=localStorage.getItem('ppippi.authHint')==='"in"'}catch(e){}var d=document.head;F.forEach(function(f){var l=document.createElement('link');l.rel='stylesheet';l.href=f[0];var need=f[1]==='core'||(f[1]==='app'&&h)||(f[1]==='landing'&&!h);if(!need){l.media='print';l.onload=function(){l.media='all'}}d.appendChild(l)});var mp=function(u){var l=document.createElement('link');l.rel='modulepreload';l.href=u;d.appendChild(l)};P.core.forEach(mp);(h?P.viewIn:P.viewOut).forEach(function(u){if(P.core.indexOf(u)<0)mp(u)});try{var lg=(JSON.parse(localStorage.getItem('ppippi.prefs')||'{}')).lang;if(!lg){var z=Intl.DateTimeFormat().resolvedOptions().timeZone||'';lg=/^Asia\\/(Jakarta|Pontianak|Makassar|Jayapura)$/.test(z)?'id':z==='Asia/Seoul'?'ko':'en'}if(P.langs[lg])mp(P.langs[lg])}catch(e){}})()</script>\n`;
  // 로더는 첫 인라인 스크립트보다 앞(<head> 안, 폰트/아이콘 링크 다음)에 둔다
  html = html.replace('<script>\n    var BUNDLED', `${loader}  <script>\n    var BUNDLED`);
  if (!html.includes('__PPIPPI_BUNDLED__')) throw new Error('build: index.html 로더 삽입 실패');
  if (/src\/js\/(?!config\/version)/.test(html.replace(/<!--[\s\S]*?-->/g, '')) ) { /* 인라인 스크립트에 개별 모듈 경로가 남으면 알린다 */ const m = html.replace(/<!--[\s\S]*?-->/g, '').match(/.{40}src\/js\/(?!config\/version).{40}/); log('경고: dist/index.html 에 개별 모듈 경로가 남아 있음:', m && m[0]); }
  writeFileSync(join(OUT, 'index.html'), html);

  // 4) 정적 파일
  cpSync(R('assets'), join(OUT, 'assets'), { recursive: true });
  for (const f of ['manifest.webmanifest', 'sw.js', '.nojekyll']) if (existsSync(R(f))) cpSync(R(f), join(OUT, f));
  mkdirSync(join(OUT, 'src/js/config'), { recursive: true }); cpSync(R('src/js/config/version.js'), join(OUT, 'src/js/config/version.js')); // 새 버전 알림이 읽는다
  mkdirSync(join(OUT, 'src/js/ui/admin/vendor'), { recursive: true });
  for (const f of readdirSync(R('src/js/ui/admin/vendor'))) cpSync(R(`src/js/ui/admin/vendor/${f}`), join(OUT, `src/js/ui/admin/vendor/${f}`));

  const first = [entryFile, ...cssFiles.filter((c) => c.kind === 'core' || c.kind === 'app').map((c) => c.file)];
  const firstBytes = first.reduce((a, f) => a + statSync(join(OUT, f)).size, 0);
  log(`dist 준비 완료. 로그인 상태 첫 화면 JS+CSS ≈ ${kb(firstBytes)}(압축 전; 서버가 gzip 하면 약 1/3)`);
  return { entryFile, cssFiles, jsCount: outs.length };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await runBuild();
