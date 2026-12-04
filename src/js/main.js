// 진입점. 가장 먼저 버전을 화면에 표시하고, 라우터와 앱 오케스트레이터를 시작한다.
import { VERSION, BUILD_DATE, APP_NAME } from './config/version.js';
import { store } from './core/state.js';
import { actions } from './core/actions.js';
import { createRouter } from './core/router.js';
import { routes } from './routes.js';
import { startApp } from './core/app.js';
import { toast } from './ui/toast.js';
import { $ } from './utils/dom.js';
import { t, getLang, setLang } from './i18n/index.js';
import { load } from './utils/storage.js';

// 1) 버전 표시 (항상 상단에 보이는 topbar — 어떤 화면/상태에서도 유지)
const verEl = $('#app-version');
verEl.textContent = `v${VERSION}`;
verEl.title = `${APP_NAME} v${VERSION} · build ${BUILD_DATE}`;
document.title = `${APP_NAME} v${VERSION} · ${t('app.tagline')}`;

const appEl = $('#app');

// 접속 기기 감지 → <html data-layout/data-input/data-orient/data-device>. 폭 기준(phone<700, tablet<1000, desktop)이라 폴더블/창 크기 변경에도 맞는다.
const rootEl = document.documentElement;
function detectDevice() {
  const w = innerWidth;
  const touch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0 && !matchMedia('(hover: hover)').matches;
  const ua = navigator.userAgent || '';
  rootEl.dataset.layout = w < 700 ? 'phone' : w < 1000 ? 'tablet' : 'desktop';
  rootEl.dataset.input = touch ? 'touch' : 'mouse';
  rootEl.dataset.orient = innerWidth >= innerHeight ? 'landscape' : 'portrait';
  rootEl.dataset.device = /iPad|Tablet/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1) ? 'tablet' : /Mobi|Android|iPhone|iPod/i.test(ua) ? (/Android/i.test(ua) && !/Mobile/i.test(ua) ? 'tablet' : 'phone') : 'desktop';
}
let devRaf = 0;
const onResize = () => { cancelAnimationFrame(devRaf); devRaf = requestAnimationFrame(detectDevice); };
detectDevice();
addEventListener('resize', onResize);
addEventListener('orientationchange', onResize);
// 소프트 키보드: visualViewport 높이를 CSS 변수로 전달 → 입력창이 키보드에 가려지지 않음
if (window.visualViewport) {
  const vv = window.visualViewport;
  const setVvh = () => rootEl.style.setProperty('--vvh', `${Math.round(vv.height)}px`);
  vv.addEventListener('resize', setVvh); setVvh();
}

const tabbar = $('#tabbar');
const badge = $('#badge-inbox');
const badgeFriends = $('#badge-friends');
for (const k of ['map', 'friends', 'nearby', 'inbox', 'profile']) {
  const key = { map: 'tab.map', friends: 'tab.friends', nearby: 'tab.discover', inbox: 'tab.messages', profile: 'tab.profile' }[k];
  $(`#t-${k}`).textContent = t(key);
}
// index.html 고정 문구도 선택 언어로
document.title = t('html.title');
document.documentElement.lang = getLang();
$('meta[name="description"]')?.setAttribute('content', t('html.desc'));
$('.brand')?.setAttribute('aria-label', t('html.home'));
$('#net-status')?.setAttribute('title', t('html.online'));
$('#tabbar')?.setAttribute('aria-label', t('html.menu'));
// 상단 언어 전환(KO/EN/ID). 그 외 언어(ja/zh)는 내 정보 > 언어에서 선택
const langBox = $('#lang-switch');
for (const [code, label] of [['ko', 'KO'], ['en', 'EN'], ['id', 'ID']]) {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = label; b.dataset.lang = code;
  b.setAttribute('aria-pressed', String(getLang() === code));
  b.addEventListener('click', () => { if (getLang() !== code) setLang(code); });
  langBox.append(b);
}
// 화면 모드(라이트/다크). 저장값이 없으면 시스템 설정을 따른다.
const theme = load('prefs', {}).theme;
if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
const netEl = $('#net-status');
const modeEl = $('#mode-pill');

// 2) 라우터 (로그인 전에 열린 딥링크는 기억해 두었다가 준비되면 그곳으로 이동)
let pendingPath = null;
const router = createRouter({
  outlet: $('#view'),
  routes,
  guard(route) {
    const { phase } = store.get();
    if (phase !== 'ready' && !route.public) {
      pendingPath ??= location.hash.replace(/^#/, '').split('?')[0] || null;
      return '/welcome';
    }
    if (phase === 'ready' && route.path === '/welcome') {
      const to = pendingPath || '/map';
      pendingPath = null;
      return to;
    }
    return null;
  },
  onChange(route) {
    appEl.classList.toggle('is-fullscreen', Boolean(route.fullscreen));
    for (const a of tabbar.querySelectorAll('a[data-tab]')) {
      if (a.dataset.tab === route.tab) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }
    $('#view').focus({ preventScroll: true });
  },
});

// 3) 상태 → 크롬(상단/하단) 반영
function paintChrome(s) {
  tabbar.hidden = s.phase !== 'ready';
  badge.hidden = s.waves.length === 0;
  badge.textContent = s.waves.length > 9 ? '9+' : String(s.waves.length);
  badgeFriends.hidden = s.friendRequests.length === 0;
  badgeFriends.textContent = s.friendRequests.length > 9 ? '9+' : String(s.friendRequests.length);
  netEl.dataset.state = s.online ? 'on' : 'off';
  netEl.title = s.online ? t('common.online') : t('common.offline');
  modeEl.hidden = s.backendKind !== 'demo';
}
store.subscribe(['phase', 'waves', 'friendRequests', 'online', 'backendKind'], paintChrome);
paintChrome(store.get());
store.subscribe(['phase'], () => router.refresh());

// 4) 전역 오류 → 토스트(폭주 방지) + 콘솔
let lastErrAt = 0;
function onGlobalError(e) {
  console.error('[global]', e?.reason ?? e?.error ?? e);
  if (Date.now() - lastErrAt > 5000) { lastErrAt = Date.now(); toast(t('app.error'), 'error'); }
}
addEventListener('error', onGlobalError);
addEventListener('unhandledrejection', onGlobalError);

// 5) 시작
router.start();
startApp();

// 6) ?debug → 성능 오버레이 (지연 로딩)
if (new URLSearchParams(location.search).has('debug')) import('./ui/debug.js').then((m) => m.mountDebug());

window.__ppippi = { version: VERSION, store, actions };

// PWA: 서비스 워커 등록(https 또는 localhost 에서만 동작). 버전이 바뀌면 새 캐시로 교체된다.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  addEventListener('load', () => navigator.serviceWorker.register(`sw.js?v=${encodeURIComponent(VERSION)}`).catch((e) => console.warn('[sw] register failed', e)));
}
