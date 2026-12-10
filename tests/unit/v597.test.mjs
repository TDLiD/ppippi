import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const notify = readFileSync(new URL('../../src/js/ui/notify.js', import.meta.url), 'utf8');
test('v5.9.7 알림 팝업: 이중 초기화 방지 + 같은 사람 팝업 1장', () => {
  assert.match(notify, /disposePrev/);
  assert.match(notify, /querySelectorAll\('#pop-host'\)/);
  assert.match(notify, /dataset\.who/);
});
test('v5.9.7 국기 폰트: 파일·@font-face·Windows 클래스', () => {
  assert.ok(existsSync(new URL('../../assets/fonts/TwemojiCountryFlags.woff2', import.meta.url)));
  assert.ok(existsSync(new URL('../../assets/fonts/TwemojiCountryFlags.LICENSE.md', import.meta.url)));
  const css = readFileSync(new URL('../../src/css/tokens.css', import.meta.url), 'utf8');
  assert.match(css, /unicode-range:\s*U\+1F1E6-1F1FF/);
  assert.match(css, /html\.flagfont/);
  assert.match(readFileSync(new URL('../../index.html', import.meta.url), 'utf8'), /classList\.add\('flagfont'\)/);
});
test('v5.9.8 이미 대화방 있는 상대의 인사 수락은 방을 다시 만들지 않는다', () => {
  const app = readFileSync(new URL('../../src/js/core/app.js', import.meta.url), 'utf8');
  assert.match(app, /s\.chats\.find\(\(c\) => c\.w === w\.from && !c\.g\)/);
});
test('v5.9.9 사람 카드: 공통 관심사 우선·3개+N', () => {
  const pc = readFileSync(new URL('../../src/js/ui/components/person-card.js', import.meta.url), 'utf8');
  assert.match(pc, /tag-common/); assert.match(pc, /slice\(0, 3\)/); assert.match(pc, /tag-more/);
});
test('v6.0.0 스와이프 판정·남은 카드·모임 좌석·온보딩 조건', async () => {
  const { swipeResult, remaining } = await import('../../src/js/ui/components/hero-deck.js');
  assert.equal(swipeResult(120), 'wave'); assert.equal(swipeResult(-120), 'skip'); assert.equal(swipeResult(40), '');
  assert.deepEqual(remaining([{ uid: 'a' }, { uid: 'b' }], new Set(['a'])).map((p) => p.uid), ['b']);
  const { seatsOf } = await import('../../src/js/services/events.js');
  assert.deepEqual(seatsOf({ m: 2, cap: 6 }), { filled: 3, empty: 3, more: 0, going: 3, cap: 6 });
  assert.equal(seatsOf({ m: 0, cap: 20 }).more, 10);
  const { shouldOnboard } = await import('../../src/js/ui/onboarding.js');
  const base = { phase: 'ready', user: { uid: 'u', anonymous: false }, profile: { c: Date.now() - 1000 } };
  assert.equal(shouldOnboard(base, {}), true);
  assert.equal(shouldOnboard(base, { u: 1 }), false);
  assert.equal(shouldOnboard({ ...base, user: { uid: 'u', anonymous: true } }, {}), false);
  assert.equal(shouldOnboard({ ...base, profile: { c: Date.now() - 3 * 864e5 } }, {}), false);
});
test('v6.0.0 dashboard-lux 통합', () => {
  assert.ok(!readFileSync(new URL('../../index.html', import.meta.url), 'utf8').includes('dashboard-lux.css'));
  assert.ok(readFileSync(new URL('../../src/css/dashboard.css', import.meta.url), 'utf8').includes('구 dashboard-lux.css'));
});
test('v6.0.1 속도·모임 수정 소스 점검', () => {
  const fb = readFileSync(new URL('../../src/js/services/backend/firebase.js', import.meta.url), 'utf8');
  assert.match(fb, /String\(ev\.t\)\.slice\(0, 20\)/);          // 모임 대화방 이름 20자 규칙
  assert.match(fb, /ppippi\.loginEmail/);                         // 아이디→이메일 기기 캐시
  assert.ok(!/password.*localStorage|localStorage.*password/.test(fb.split('signInWithId')[1]?.slice(0, 2500) || ''));
  const map = readFileSync(new URL('../../src/js/ui/views/map.js', import.meta.url), 'utf8');
  assert.ok(!map.includes('unpkg.com') || map.includes('assets/vendor/leaflet'));
  assert.ok(existsSync(new URL('../../assets/vendor/leaflet/leaflet.js', import.meta.url)));
  const app = readFileSync(new URL('../../src/js/core/app.js', import.meta.url), 'utf8');
  assert.match(app, /lastFix/);
});

// v6.0.2 — 위치 미공유 접속자 / 게시 상태 / 모임 대화방 대체 생성 (소스 계약)
import { readFileSync as _rf } from 'node:fs';
test('v6.0.2: nearOnline·locPub 상태와 서비스 연결', () => {
  const st = _rf('src/js/core/state.js', 'utf8');
  assert.match(st, /nearOnline:\s*\[\]/); assert.match(st, /locPub:\s*null/);
  assert.match(_rf('src/js/services/nearby.js', 'utf8'), /nearOnline/);
  assert.match(_rf('src/js/services/presence.js', 'utf8'), /locPub/);
  assert.match(_rf('src/js/ui/components/who-panel.js', 'utf8'), /nearOnline/);
});
test('v6.0.2: eventCreate는 대화방 생성이 거부돼도 모임을 만든다', () => {
  const f = _rf('src/js/services/backend/firebase.js', 'utf8');
  assert.match(f, /noGroup/);
});
