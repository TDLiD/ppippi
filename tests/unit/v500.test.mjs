import './_ko.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../../', import.meta.url).pathname;
const R = JSON.parse(readFileSync(root + 'firebase/database.rules.json', 'utf8')).rules;
const ADM = 'auth != null && auth.token.admin === true && auth.token.mustChange !== true';
function walk(dir, out = []) { for (const n of readdirSync(dir)) { if (['node_modules', '.git', 'out'].includes(n)) continue; const p = join(dir, n); statSync(p).isDirectory() ? walk(p, out) : out.push(p); } return out; }

test('v5 규칙: 서버 전용 노드는 클라이언트 쓰기 불가, 관리자 쓰기는 클레임+명단+역할 필요(v5.2 브라우저 직접 모드)', () => {
  for (const n of ['adminRoster', 'adminNotify', 'statsDaily', 'systemJobs']) { assert.equal(R[n]['.write'], false, `${n} write`); assert.equal(R[n]['.read'], ADM, `${n} read`); }
  for (const n of ['adminAudit', 'stats', 'systemLog']) { assert.equal(R[n]['.read'], ADM, `${n} read`); }
  assert.equal(R.adminAudit['.write'], false); assert.equal(R.systemLog['.write'], false); // 노드 전체 쓰기 금지 — 새 항목($id)만 추가 가능
  for (const n of ['adminRate', 'adminLoginIds']) { assert.equal(R[n]['.read'], false, n); assert.equal(R[n]['.write'], false, n); }
  assert.match(R.settings['.write'], /role === 'super'/); assert.equal(R.settings['.read'], ADM); assert.equal(R.settings.public['.read'], true);
});
test('v5 규칙: 관리자 읽기는 모두 mustChange 통과 후에만', () => {
  const s = JSON.stringify(R);
  for (const m of s.matchAll(/auth\.token\.admin === true/g)) {
    const ctx = s.slice(m.index, m.index + 80); assert.match(ctx, /auth\.token\.admin === true && auth\.token\.mustChange !== true/, ctx);
  }
});
test('v5 규칙: 제재 상태가 쓰기를 실제로 막는다(인사·친구요청·메시지·모임·접속·위치)', () => {
  const blocked = (node) => /moderation'\)\.child\(auth\.uid\)\.child\('state'\)\.val\(\) !== 'suspended'/.test(JSON.stringify(node)) && /!== 'banned'/.test(JSON.stringify(node));
  for (const n of ['locations', 'online']) assert.ok(blocked(R[n]), n);
  for (const n of ['waves', 'friendRequests', 'events', 'eventJoin']) assert.ok(blocked(R[n]), n);
  assert.ok(blocked(R.messages) || /moderation/.test(JSON.stringify(R.messages)), 'messages');
});
test('v5 규칙: 점검 모드·가입/게스트/위치 스위치는 규칙에서 강제', () => {
  const s = JSON.stringify(R);
  for (const k of ['maint', 'reg', 'guest', 'loc']) assert.ok(s.includes(`child('${k}')`), k);
});
test('보안: 초기 관리자 비밀번호/비밀값이 저장소 소스에 없다', () => {
  const secret = 'admin' + '1234!';
  const hits = walk(root).filter((f) => !/\.(png|webp|jpg|jpeg|gif|ico|woff2?)$/.test(f) && !f.includes('/docs/') && !f.endsWith('v500.test.mjs')).filter((f) => readFileSync(f, 'utf8').includes(secret));
  assert.deepEqual(hits, [], '초기 비밀번호가 코드/설정에 하드코딩됨');
  for (const f of walk(root + 'src').filter((x) => x.endsWith('.js'))) { const t = readFileSync(f, 'utf8'); assert.doesNotMatch(t, /ADMIN_INITIAL_PASSWORD|serviceAccount|private_key/i, f); }
  assert.doesNotMatch(readFileSync(root + 'index.html', 'utf8'), /ADMIN_INITIAL_PASSWORD|private_key/);
});
test('보안: 클라이언트는 관리자 권한을 URL/저장소 플래그로 판단하지 않는다', () => {
  for (const f of walk(root + 'src/js/ui/admin').filter((x) => x.endsWith('.js'))) {
    const t = readFileSync(f, 'utf8');
    assert.doesNotMatch(t, /[?&]admin=1|searchParams\.get\(['"]admin|localStorage\.getItem\(['"][^'"]*(isAdmin|role|admin)['"]\)/i, f);
  }
  const fb = readFileSync(root + 'src/js/services/backend/firebase.js', 'utf8');
  assert.doesNotMatch(fb, /D\.set\(ref\(`reportReview|`moderation\/\$\{target\}`\]: \{ state/, '회원 앱 백엔드가 제재/검수를 직접 쓰지 않는다(서버 전용)');
});
test('보안: 관리자 앱은 데모 백엔드를 운영 설정에서 쓰지 않는다', () => {
  const api = readFileSync(root + 'src/js/ui/admin/api.js', 'utf8');
  assert.match(api, /params\.has\('demo'\) \|\| !isFirebaseConfigured\(\)/);
  assert.match(readFileSync(root + 'src/js/ui/admin/demo-api.js', 'utf8'), /DEMO 전용/);
});
test('서버: 모든 쓰기 액션은 감사 기록 경로를 거친다', () => {
  const core = readFileSync(root + 'functions/lib/admin-core.js', 'utf8');
  const writes = core.match(/const WRITE_ACTIONS = new Set\(\[([^\]]+)\]/)[1].match(/'(\w+)'/g).map((x) => x.replace(/'/g, ''));
  for (const w of writes) assert.match(core, new RegExp(`\\b${w}\\b`), w);
  assert.match(core, /if \(WRITE_ACTIONS\.has\(action\) && out && out\.audit\)/);
  assert.match(core, /ok: false, err: e\.message/);
  const minRole = core.match(/const MIN_ROLE = \{([\s\S]*?)\};/)[1];
  for (const w of writes) assert.match(minRole, new RegExp(`\\b${w}:`), `MIN_ROLE ${w}`);
});
test('서버: 프로비저닝은 환경변수만 사용하고 비밀을 출력하지 않는다', () => {
  const t = readFileSync(root + 'functions/scripts/provision-admin.js', 'utf8');
  for (const k of ['ADMIN_LOGIN_ID', 'ADMIN_LOGIN_EMAIL', 'ADMIN_INITIAL_PASSWORD']) assert.ok(t.includes(`process.env.${k}`) || t.includes(`'${k}'`), k);
  assert.doesNotMatch(t, /console\.(log|error)\([^)]*\bpw\b/);
  assert.match(t, /mustChange: true/); assert.match(t, /이미 프로비저닝됨/);
});
test('i18n: 관리자 문구는 ko/en/ja/zh 모두 같은 키 · 사용된 모든 키가 존재', async () => {
  globalThis.localStorage ??= { getItem: () => null, setItem() {} };
  const src = readFileSync(root + 'src/js/ui/admin/strings.js', 'utf8');
  const D = JSON.parse(src.match(/const D = (\{[\s\S]*?\});\n\nexport function T/)[1]);
  const k = Object.keys(D.ko); for (const l of ['en', 'ja', 'zh']) assert.deepEqual(Object.keys(D[l]).sort(), [...k].sort(), l);
  for (const l of ['ko', 'en', 'ja', 'zh']) for (const key of k) assert.ok(D[l][key].trim().length, `${l}:${key}`);
  const used = new Set();
  for (const f of walk(root + 'src/js/ui/admin').filter((x) => x.endsWith('.js'))) for (const m of readFileSync(f, 'utf8').matchAll(/\bT\(\s*'([\w.+-]+)'/g)) used.add(m[1]);
  assert.deepEqual([...used].filter((x) => !D.ko[x]), []);
  // 동적 키 접두사별로 필요한 키 존재
  for (const key of ['mod.active', 'mod.review', 'mod.restricted', 'mod.suspended', 'mod.banned', 'role.super', 'role.admin', 'role.moderator', 'ev.upcoming', 'ev.past', 'ev.hidden', 'ntf.st.sent', 'ntf.st.partial', 'ntf.st.failed', 'ntf.st.pending', 'ntf.st.no-recipients', 'ntf.st.not-configured', 'photo.approve', 'photo.reject', 'photo.remove', 'rep.dismiss', 'rep.reviewing', 'rep.actioned']) assert.ok(D.ko[key], key);
  for (const s of ['rules', 'rules+client', 'client', 'function', 'stored']) assert.ok(D.ko[`scope.${s}`], s);
  // 서버 오류 코드 문구
  const core = readFileSync(root + 'functions/lib/admin-core.js', 'utf8');
  const codes = new Set([...core.matchAll(/fail\('[a-z-]+', '([A-Z_]+)/g)].map((m) => m[1]));
  const need = [...codes].filter((c) => !D.ko[`err.${c}`] && !['FIELD_NOT_ALLOWED', 'INVALID', 'REQUIRED', 'UNKNOWN_SETTING', 'INVALID_SETTING', 'BAD_STATUS', 'BAD_MODE', 'BAD_PATCH', 'BAD_UID', 'BAD_STATE', 'BAD_ACTION', 'BAD_DECISION', 'BAD_PAIR', 'BAD_CC', 'BAD_UIDS', 'BAD_SCOPE', 'BAD_RANGE', 'NO_EMAIL', 'NOT_ADMIN'].includes(c));
  assert.deepEqual(need, [], '사용자에게 보일 수 있는 오류 코드에 번역이 없음');
});
