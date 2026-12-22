import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { cleanTag, inviteUrl, inviteTag } from '../../src/js/services/invite.js';
test('v6.20.0 초대 이름표: 영문·숫자·하이픈만, 개인정보 없음', () => {
  assert.equal(cleanTag('JKT-KBRI!! 한글'), 'jkt-kbri'); assert.equal(cleanTag('-a-'), 'a'); assert.equal(cleanTag('x'.repeat(40)).length, 24);
  const loc = { origin: 'https://tdlid.github.io', pathname: '/ppippi/' };
  assert.equal(inviteUrl(loc), 'https://tdlid.github.io/ppippi/?from=invite');
  assert.equal(inviteUrl(loc, 'Jkt-Kbri'), 'https://tdlid.github.io/ppippi/?from=invite&c=jkt-kbri');
  assert.equal(inviteTag('?from=invite&c=jkt-kbri'), 'jkt-kbri'); assert.equal(inviteTag('?c=<script>'), 'script');
});
test('v6.20.0 방문 기록에 이름표(sr) 규칙·코드', () => {
  const R = JSON.parse(fs.readFileSync('firebase/database.rules.json', 'utf8')).rules.visits.$day.$vid;
  assert.match(R.sr['.validate'], /\[a-z0-9-\]\{1,24\}/);
  assert.match(fs.readFileSync('src/js/services/visits.js', 'utf8'), /rec\.sr = src/);
});
test('v6.20.0 포스터·푸시 워커·i18n', () => {
  assert.match(fs.readFileSync('src/js/ui/views/profile.js', 'utf8'), /invite-poster/);
  for (const l of ['ko', 'en', 'id', 'ja', 'zh']) { const s = fs.readFileSync(`src/js/i18n/${l}.js`, 'utf8'); for (const k of ['inv.tagLabel', 'inv.tagPh', 'inv.poster', 'inv.posterTitle', 'inv.posterSub', 'inv.print']) assert.ok(s.includes(`"${k}"`), `${l} ${k}`); }
  assert.ok(fs.existsSync('functions/scripts/push-worker.js')); assert.ok(fs.existsSync('docs/ops/push-worker.yml'));
  const w = fs.readFileSync('functions/scripts/push-worker.js', 'utf8'); assert.doesNotMatch(w, /\.x\b|\.l\b/, '메시지 본문(x)·미리보기(l)를 읽어 보내지 않는다');
});
