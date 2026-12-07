// 이미지 점검: 코드에서 참조되지 않는 이미지와 큰 파일(>150KB)을 알려준다. 사용: node scripts/audit-images.mjs
import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join, extname } from 'node:path';
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? (f === 'node_modules' || f === '.git' || f === 'out' ? [] : walk(p)) : [p]; });
const files = walk('.');
const imgs = files.filter((f) => /\.(png|jpe?g|webp|gif|svg)$/i.test(f) && f.startsWith('assets'));
const code = files.filter((f) => ['.js', '.html', '.css', '.json', '.webmanifest'].includes(extname(f)) && !f.startsWith('tests')).map((f) => readFileSync(f, 'utf8')).join('\n');
let bad = 0;
for (const f of imgs) {
  const name = f.replace(/\\/g, '/'); const base = name.split('/').pop(); const stem = base.replace(/\.[^.]+$/, '');
  const used = code.includes(name) || code.includes(base) || (name.includes('avatars/') && /assets\/avatars/.test(code)) || (name.includes('icons/') && code.includes(stem));
  const kb = Math.round(statSync(f).size / 1024);
  if (!used) { console.log(`UNUSED  ${name} (${kb}KB)`); bad++; }
  else if (kb > 150 && !name.endsWith('.webp')) { console.log(`LARGE   ${name} (${kb}KB) → WebP 변환 권장`); bad++; }
}
console.log(bad ? `${bad}건 확인 필요` : '이미지 점검 통과');
