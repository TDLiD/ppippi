// Node 버전과 무관하게 tests/unit/*.test.mjs 를 실행한다 (Node 20 의 node --test 는 glob 미지원).
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const dir = new URL('../tests/unit/', import.meta.url);
const files = readdirSync(dir).filter(f => f.endsWith('.test.mjs')).sort().map(f => new URL(f, dir).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const r = spawnSync(process.execPath, ['--test', ...files], { stdio: 'inherit' });
process.exit(r.status ?? 1);
