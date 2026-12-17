import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { unreadCount, badgeText, READS_SINCE } from '../../src/js/ui/views/inbox.js';

const rules = JSON.parse(fs.readFileSync(new URL('../../firebase/database.rules.json', import.meta.url), 'utf8')).rules;
const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

test('v6.13.4 안 읽은 개수: 서버 개수(u) 우선, 옛 글은 1, 내가 보낸 글·읽은 글은 0', () => {
  const now = READS_SINCE + 1e6;
  assert.equal(unreadCount({ lu: 'b', t: now, r: 0, u: 5 }, 'a'), 5);
  assert.equal(unreadCount({ lu: 'b', t: now, r: 0 }, 'a'), 1);
  assert.equal(unreadCount({ lu: 'b', t: now, r: now + 1, u: 0 }, 'a'), 0);
  assert.equal(unreadCount({ lu: 'a', t: now, r: 0, u: 3 }, 'a'), 0, '내가 마지막으로 보낸 글이면 배지 없음');
  assert.equal(unreadCount(null, 'a'), 0);
  assert.equal(badgeText(7), '7'); assert.equal(badgeText(100), '99+');
});

test('v6.13.4 규칙: userChats 에 pn(≤20)·pin(숫자)·u(0~1000000) 만 새로 허용', () => {
  const uc = rules.userChats.$uid.$chatId;
  assert.match(uc.pn['.validate'], /length <= 20/);
  assert.match(uc.pin['.validate'], /isNumber/);
  assert.match(uc.u['.validate'], /isNumber\(\) && newData\.val\(\) >= 0 && newData\.val\(\) <= 1000000/);
  assert.equal(uc.$other['.validate'], false);
  assert.ok(!/numChildren/.test(JSON.stringify(rules)));
});

test('v6.13.4 백엔드: 보낼 때 상대 안 읽음 +1, 읽으면 0, 이름·고정은 setChatMeta', () => {
  const fb = read('src/js/services/backend/firebase.js');
  assert.equal((fb.match(/D\.increment\(1\)/g) || []).length, 3, '텍스트·사진·약속 3곳');
  assert.match(fb, /\/u`\]: 0/);
  assert.match(fb, /async setChatMeta\(uid, chatId, meta\)/);
  assert.match(read('src/js/services/backend/demo.js'), /async setChatMeta/);
});

test('v6.13.4 i18n: 5개 언어에 inbox 새 키가 모두 있다', () => {
  const keys = ['inbox.more', 'inbox.pin', 'inbox.unpin', 'inbox.pinned', 'inbox.unpinned', 'inbox.pinMax', 'inbox.rename', 'inbox.renameTitle', 'inbox.renameOrig', 'inbox.renamed', 'inbox.renameReset', 'inbox.unreadN'];
  for (const l of ['ko', 'en', 'id', 'ja', 'zh']) { const s = read(`src/js/i18n/${l}.js`); for (const k of keys) assert.ok(s.includes(`"${k}"`), `${l}:${k}`); }
});

test('v6.13.5 소셜 로그인 회원: socialAccounts 규칙·클라이언트 기록·관리자 목록 표시', () => {
  const sa = rules.socialAccounts.$uid;
  assert.match(sa['.write'], /auth\.uid === \$uid/);
  assert.match(sa['.write'], /sign_in_provider !== 'anonymous'/);
  assert.equal(sa.$other['.validate'], false);
  assert.match(read('src/js/services/backend/firebase.js'), /socialAccounts\/\$\{u\.uid\}/);
  const core = read('functions/lib/admin-core.js');
  assert.match(core, /socialAccounts\/\$\{u\}/);
  assert.match(core, /acc\?\.em \|\| soc\?\.em/);
  assert.match(core, /'socialAccounts', 'ipLog'/, '회원 삭제 때 함께 지운다');
  assert.equal(core, read('src/js/ui/admin/vendor/admin-core.src.txt'), '사본 일치');
});

test('v6.13.6 회원 생성: 서버 없이(브라우저 직접 모드) 보조 앱으로 계정 생성 · 버튼은 항상 활성', () => {
  const api = read('src/js/ui/admin/browser-api.js');
  assert.match(api, /async function createMemberDirect/);
  assert.match(api, /createUserWithEmailAndPassword\(email, tempPw\)/);
  assert.match(api, /fb\.initializeApp\(firebaseConfig, `ppippi-create-/, '관리자 세션을 건드리지 않는 별도 앱');
  assert.match(api, /sec\.delete\(\)/);
  assert.match(api, /'usernames\/\$\{loginId\}'|`usernames\/\$\{loginId\}`/);
  assert.match(api, /if \(action === 'createMember'\)/);
  assert.ok(!/ag:/.test(api.slice(api.indexOf('createMemberDirect'), api.indexOf('createMemberDirect') + 4000)), '관리자가 대신 나이 동의를 쓰지 않는다');
  const m = read('src/js/ui/admin/sections/members.js');
  assert.ok(!/serverBtn\(api, `＋/.test(m), '회원 생성 버튼은 serverBtn(비활성) 이 아니다');
  const st = read('src/js/ui/admin/strings.js');
  assert.equal((st.match(/"mem\.mailSent"/g) || []).length, 2);
});

test('v6.13.6 날씨 효과: 메인·대시보드는 강하게(입자·구름·번개·튀는 빗방울), ?wx= 로 미리 보기, 위치가 늦게 잡혀도 재시도', () => {
  const w = read('src/js/ui/weather-fx.js');
  assert.match(w, /COUNT_STRONG = \{ rain: 55, storm: 70, snow: 45/);
  assert.match(w, /export function wxForced/);
  assert.match(w, /tries < 40/);
  const css = read('src/css/components.css');
  assert.match(css, /wx-sun-roam/); assert.match(css, /wx-roam-r/); assert.match(css, /wx-flash-strong/); assert.match(css, /wx-snow-strong/); assert.match(css, /\.wx-splash/);
  // 번쩍임은 한 주기에 2번, 6.5초 주기 → 1초에 3번(WCAG) 이내
  assert.match(css, /wx-flash-strong 6\.5s/);
});

test('v6.13.7 그룹 나가기: 마지막 멤버가 나가 members 가 비어도 chats 검증이 통과해야 한다', () => {
  const r = JSON.parse(read('firebase/database.rules.json')).rules.chats.$chatId;
  assert.ok(!/'members'/.test(r['.validate'].split('&&')[0]), 'members 필수 검증 제거');
  assert.match(r['.validate'], /hasChildren\(\['a', 't'\]\)/);
  assert.match(r['.write'], /newData\.child\('members'\)\.child\(auth\.uid\)\.val\(\) === true/, '생성 시에는 여전히 본인이 멤버여야 함');
});

test('v6.13.9 날씨 배경: 날씨×시간대 사진(상단, 작고 반투명), 구름/해 도형 없음', async () => {
  const { wxPhoto, wxTod } = await import('../../src/js/ui/weather-fx.js');
  const w = read('src/js/ui/weather-fx.js');
  assert.match(w, /CLOUDS_STRONG = \{\}/);
  // 시간대: 해 지면 night, 낮에는 시각으로 아침/점심/오후
  assert.equal(wxTod({ day: 0 }, 13), 'night'); assert.equal(wxTod({ day: 1 }, 7), 'morning'); assert.equal(wxTod({ day: 1 }, 12), 'noon'); assert.equal(wxTod({ day: 1 }, 16), 'evening');
  assert.equal(wxTod({ day: 1 }, 20), 'evening'); assert.equal(wxTod({ day: 0 }, 22), 'night');
  // 모든 (날씨 × 시간대) 조합이 실제 파일로 이어진다
  for (const k of ['sun', 'hot', 'night', 'cloud', 'fog', 'rain', 'storm', 'snow']) for (const t of ['morning', 'noon', 'evening', 'night']) {
    const n = wxPhoto(k, t); assert.ok(n, `${k}/${t}`); assert.ok(fs.existsSync(new URL(`../../assets/wx/${n}.webp`, import.meta.url)), `${k}/${t} → ${n}`);
  }
  assert.equal(wxPhoto('sun', 'morning'), 'sunny-morning'); assert.equal(wxPhoto('storm', 'morning'), 'storm-noon'); assert.equal(wxPhoto('rain', 'noon'), 'rain-morning'); assert.equal(wxPhoto('night', 'noon'), 'sunny-night'); assert.equal(wxPhoto('snow', 'night'), 'snow-night');
  const css = read('src/css/components.css');
  assert.match(css, /\.wx-photo \{[^}]*height: min\(30vh, 230px\)[^}]*pointer-events: none/);
  assert.match(css, /\.wx-fixed \.wx-sky, \.wx-fixed \.wx-cl, \.wx-fixed \.wx-sun/);
});

test('v6.14.0 빌드·애니메이션 가드·2단 배치·터치 영역', async () => {
  const b = read('scripts/build.mjs');
  assert.match(b, /splitting: true/); assert.match(b, /minify: true/); assert.match(b, /__PPIPPI_BUNDLED__/);
  assert.match(read('index.html'), /var BUNDLED = !!window\.__PPIPPI_BUNDLED__/);
  assert.ok(!/import\.meta\.url/.test(read('src/js/ui/views/map.js').split('export const LEAFLET')[1].split('};')[0]), '지도 경로는 문서 기준(번들 호환)');
  assert.match(read('src/js/ui/admin/browser-api.js'), /document\.baseURI/);
  const { isLooping, startAnimGuard } = await import('../../src/js/ui/anim-guard.js');
  assert.equal(isLooping({ effect: { getComputedTiming: () => ({ iterations: Infinity }) }, playState: 'running' }), true);
  assert.equal(isLooping({ effect: { getComputedTiming: () => ({ iterations: 1 }) }, playState: 'running' }), false);
  assert.equal(isLooping({ effect: { getComputedTiming: () => ({ iterations: Infinity }) }, playState: 'finished' }), false);
  assert.equal(typeof startAnimGuard({ IO: null }).stop, 'function', 'IntersectionObserver 가 없으면 아무것도 하지 않는다');
  assert.match(read('src/js/main.js'), /startAnimGuard\(\)/);
  const nb = read('src/js/ui/views/nearby.js'); assert.match(nb, /class: 'nb-side'/); assert.match(nb, /class: 'nb-main'/);
  const css = read('src/css/layout.css');
  assert.match(css, /\.nb-side, \.nb-main \{ display: contents; \}/); assert.match(css, /\.page-nearby \{ display: grid; grid-template-columns: minmax\(300px, 360px\)/);
  assert.match(css, /\.trust-chip::after/); assert.match(read('src/css/dashboard.css'), /태블릿 — 할 일 \| 추천/);
});
