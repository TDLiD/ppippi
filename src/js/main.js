// 진입점. 가장 먼저 버전을 화면에 표시하고, 라우터와 앱 오케스트레이터를 시작한다.
import { applyDisplay } from './ui/display.js';
import { VERSION, APP_NAME } from './config/version.js';
import { store } from './core/state.js';
import { actions, whenActionsReady } from './core/actions.js';
import { createRouter } from './core/router.js';
import { routes } from './routes.js';
import { startApp } from './core/app.js';
import { toast } from './ui/toast.js';
import { initNotify } from './ui/notify.js';
import { initCallUi } from './ui/call-ui.js';
import { initAlertsUi } from './ui/alerts-ui.js';
import { initGuestGate } from './ui/guest-gate.js';
import { initOnboarding } from './ui/onboarding.js';
import { initEffects } from './ui/effects.js';
import { $ } from './utils/dom.js';
import { avatarEl } from './ui/avatar.js';
import { rankIconEl } from './ui/components/crown.js';
import { summarize } from './services/attendance.js';
import { trustView } from './services/trust.js';
import { confirmSheet } from './ui/sheet.js';
import { siteFooter } from './ui/footer.js';
import { initTopQuote } from './ui/quote.js';
import { t, getLang, setLang } from './i18n/index.js';
import { load } from './utils/storage.js';
import { initInstall } from './services/install.js';
import { startUpdateCheck } from './services/updatecheck.js';
import { startAnimGuard } from './ui/anim-guard.js';

// v5.0.0: 관리자 센터(#/admin*)는 일반 회원 앱(위치·접속·채팅 등)을 전혀 시작하지 않는 별도 앱으로 부팅한다.
const isAdminHash = () => /^#\/admin(-login)?(\/|$|\?)/.test(location.hash);
function bootMember() {
  // 회원 앱에서 관리자 주소로 이동하면(예: 내 정보의 링크) 라우터보다 먼저 가로채 전체를 다시 불러와 관리자 앱으로 부팅한다(두 앱의 상태가 섞이지 않는다)
  addEventListener('hashchange', (e) => { if (isAdminHash()) { e.stopImmediatePropagation(); location.reload(); } });
  // 1) 상단바: 요일별 친구 글귀(v5.6.12부터 버전 표시는 하단 푸터 — ui/footer.js)
  initTopQuote($('#app-quote'));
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
  // 소프트 키보드: visualViewport 의 높이/위치를 CSS 변수로 전달 → 앱 프레임이 키보드 위 보이는 영역에 딱 맞춰짐.
  // iOS Safari 는 입력창에 포커스하면 레이아웃 뷰포트를 위로 밀어 올리므로(offsetTop>0) 높이뿐 아니라 위치도 따라가야 한다.
  if (window.visualViewport) {
    const vv = window.visualViewport;
    let kbRaf = 0;
    const setVv = () => {
      rootEl.style.setProperty('--vvh', `${Math.round(vv.height)}px`);
      rootEl.style.setProperty('--vvt', `${Math.max(0, Math.round(vv.offsetTop))}px`);
      rootEl.classList.toggle('kb-open', window.innerHeight - vv.height > 120);
    };
    const sync = () => { cancelAnimationFrame(kbRaf); kbRaf = requestAnimationFrame(setVv); };
    vv.addEventListener('resize', sync);
    vv.addEventListener('scroll', sync);
    // 문서 자체가 스크롤되어 있으면 되돌린다(키보드 열림 중 iOS 가 페이지를 밀어 올림)
    addEventListener('scroll', () => { if (window.scrollY || window.scrollX) window.scrollTo(0, 0); }, { passive: true });
    addEventListener('focusin', (e) => {
      if (!/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '')) return;
      for (const ms of [0, 120, 320, 600]) setTimeout(() => { window.scrollTo(0, 0); setVv(); }, ms);
    });
    addEventListener('focusout', () => setTimeout(() => { window.scrollTo(0, 0); setVv(); }, 80));
    setVv();
  }

  const tabbar = $('#tabbar');
  const badge = $('#badge-inbox');
  for (const k of ['dashboard', 'map', 'nearby', 'events', 'inbox', 'profile']) {
    const key = { dashboard: 'tab.dashboard', map: 'tab.map', friends: 'tab.friends', nearby: 'tab.discover', events: 'tab.events', inbox: 'tab.messages', profile: 'tab.profile' }[k];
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
    b.addEventListener('click', () => {
      if (getLang() === code) return;
      // v6.0.8: 로그인된 상태에서 메인 페이지를 보다가 언어를 바꾸면, 다시 불러온 뒤에도 그 페이지에 머문다(대시보드로 넘기지 않음)
      try { if (store.get().phase === 'ready' && location.hash.replace(/^#/, '').split('?')[0] === '/welcome') sessionStorage.setItem('ppippi.langStay', '/welcome'); } catch { /* 저장 불가 환경 */ }
      setLang(code);
    });
    langBox.append(b);
  }
  // 화면 모드(라이트/다크). 저장값이 없으면 시스템 설정을 따른다.
  const theme = load('prefs', {}).theme;
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  applyDisplay(); // 큰 글씨 · 간단 모드
  const netEl = $('#net-status');
  const modeEl = $('#mode-pill');

  // 2) 라우터 (로그인 전에 열린 딥링크는 기억해 두었다가 준비되면 그곳으로 이동)
  let pendingPath = null;
  let homeReq = false; // 로고를 눌러 '메인 페이지'(/welcome)를 일부러 연 경우에는 대시보드로 되돌리지 않는다
  try { // v6.0.8: 언어 변경으로 다시 불러온 경우, 메인 페이지(/welcome)에 있었다면 그대로 머문다(한 번만)
    const stay = sessionStorage.getItem('ppippi.langStay'); sessionStorage.removeItem('ppippi.langStay');
    if (stay === '/welcome') homeReq = true;
  } catch { /* 저장 불가 환경 */ }
  $('.brand')?.addEventListener('click', () => { if (store.get().phase === 'ready') homeReq = true; });
  let peek = null;
  const router = createRouter({
    outlet: $('#view'),
    routes,
    beforeMount: (route) => (!route.public && store.get().optimistic ? whenActionsReady() : null),
    skeleton: () => { const d = document.createElement('div'); d.className = 'boot-skel'; d.setAttribute('aria-hidden', 'true'); d.innerHTML = '<i></i><i></i><i></i>'; return d; },
    guard(route) {
      const { phase } = store.get();
      if (phase !== 'ready' && !route.public) {
        pendingPath ??= location.hash.replace(/^#/, '').split('?')[0] || null;
        return '/welcome';
      }
      if (phase === 'ready' && route.path === '/welcome' && !homeReq) {
        const to = pendingPath || '/dashboard';
        pendingPath = null;
        return to;
      }
      return null;
    },
    onChange(route) {
      if (route.path !== '/welcome') homeReq = false;
      appEl.classList.toggle('is-fullscreen', Boolean(route.fullscreen));
      for (const a of tabbar.querySelectorAll('a[data-tab]')) {
        if (a.dataset.tab === route.tab) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      }
      const view = $('#view'); view.querySelector(':scope > .site-footer')?.remove();
      const deckFoot = view.querySelector('.deck-foot'); // v6.23.0: 자동 회전 화면에서는 마지막 화면 안에 푸터를 넣는다
      if (deckFoot) deckFoot.replaceChildren(siteFooter());
      else if (!route.fullscreen && route.path !== '/map') { const f = siteFooter(); view.append(f); requestAnimationFrame(() => { if (f.parentNode === view && view.lastElementChild !== f) view.append(f); }); } // 뷰가 나중에 내용을 덧붙여도 푸터가 맨 아래
      view.focus({ preventScroll: true });
      peek?.route(); // v6.22.0: 새 화면의 탭 경계에서 아바타가 고개를 내민다
    },
  });

  // 3) 상태 → 크롬(상단/하단) 반영
  function paintChrome(s) {
    tabbar.hidden = s.phase !== 'ready';
    const unread = s.waves.length + s.friendRequests.length; // v5.3.0: 친구 탭을 메시지 탭으로 합쳐 하단 탭을 5개로 줄였다
    badge.hidden = unread === 0;
    badge.textContent = unread > 9 ? '9+' : String(unread);
    netEl.dataset.state = s.online ? 'on' : 'off';
    netEl.title = s.online ? t('common.online') : t('common.offline');
    modeEl.hidden = s.backendKind !== 'demo';
  }
  store.subscribe(['phase', 'waves', 'friendRequests', 'online', 'backendKind'], paintChrome);
  paintChrome(store.get());
  store.subscribe(['phase'], () => router.refresh());

  // 3-1) 상단 '내 정보' 칩: 내 프로필 사진 + 이름 + 게스트/로그인 구분. 누르면 내 정보 탭으로 이동
  const meChip = $('#me-chip');
  let meSig = ''; let meAttReq = false;
  function paintMe(s) {
    const on = s.phase === 'ready' && s.user && s.profile;
    meChip.hidden = !on;
    if (!on) { meSig = ''; return; }
    const guest = Boolean(s.user.anonymous);
    const role = guest ? t('me.guest') : (s.account?.id ? `${t('me.member')} · ${s.account.id}` : t('me.member'));
    if (!guest && !s.attend.loaded && !meAttReq) { meAttReq = true; actions.attendLoad().finally(() => { meAttReq = false; }); } // 출석 정보가 없으면 한 번 불러와 계급 아이콘을 채운다
    const att = guest ? null : summarize(s.attend.days, undefined, s.attend.adj);
    const sig = [s.profile.e, s.profile.n, role, getLang(), s.user.uid, att ? att.rank.lv : -1, att?.total ?? 0].join('|');
    if (sig === meSig) return; meSig = sig;
    meChip.dataset.kind = guest ? 'guest' : 'member';
    meChip.title = t('me.go'); meChip.setAttribute('aria-label', `${t('me.go')}: ${s.profile.n} (${role})`);
    const txt = document.createElement('span'); txt.className = 'me-txt';
    const nm = document.createElement('strong'); nm.className = 'person-name'; nm.textContent = s.profile.n;
    const rl = document.createElement('small'); rl.textContent = role;
    txt.append(nm, rl);
    const rk = att ? rankIconEl(att.rank.lv, { size: 32, title: `${t('att.rankLabel')}: ${t(`att.rank.${att.rank.id}`)} · ${t('att.total', { n: att.total })}` }) : null;
    if (rk) { rk.removeAttribute('aria-hidden'); rk.setAttribute('role', 'img'); rk.setAttribute('aria-label', t(`att.rank.${att.rank.id}`)); }
    meChip.replaceChildren(...[avatarEl(s.profile.e, 'avatar sm', s.user.uid), rk, txt].filter(Boolean));
  }
  store.subscribe(['phase', 'user', 'profile', 'account', 'attend'], paintMe);
  paintMe(store.get());

  // 3-2) v5.6.0 상단 '내 신뢰 점수' 칩 + 로그아웃 버튼. 점수는 서버가 쓴 값을 보여 줄 뿐이며(클라이언트는 쓸 수 없다) 누르면 '내 평판' 화면으로 이동한다.
  const trustChip = $('#trust-chip'); const logoutBtn = $('#logout-btn');
  logoutBtn.querySelector('.logout-t').textContent = t('prof.signOut');
  logoutBtn.title = t('prof.signOut'); logoutBtn.setAttribute('aria-label', t('prof.signOut'));
  logoutBtn.addEventListener('click', async () => { if (await confirmSheet({ title: t('top.logoutTitle'), message: t('top.logoutMsg'), confirmLabel: t('prof.signOut') })) { await actions.signOut(); location.hash = '#/welcome'; } });
  let trustSig = '';
  function paintTrust(s) {
    const on = s.phase === 'ready' && s.user && s.profile;
    logoutBtn.hidden = !on; trustChip.hidden = !on;
    if (!on) { trustSig = ''; return; }
    const v = trustView(s.trust, s.trustPolicy); const warn = (s.trustWarns || []).filter((w) => w.st === 'active' && (!w.exp || w.exp > Date.now())).reduce((a, w) => a + (Number(w.p) || 0), 0);
    const sig = [v.g, v.lv, warn, v.verified, v.res?.s || '', getLang()].join('|'); if (sig === trustSig) return; trustSig = sig;
    trustChip.dataset.lv = v.lv; trustChip.dataset.res = v.res ? '1' : '0'; trustChip.dataset.warn = warn > 0 ? '1' : '0';
    trustChip.title = `${t('trust.chipTitle')}: ${t(`trust.lv.${v.lv}`)}`; trustChip.setAttribute('aria-label', `${t('trust.good')} ${v.g}, ${t(`trust.lv.${v.lv}`)}, ${t('trust.warn')} ${warn}${v.res ? `, ${t('trust.restricted')}` : ''}`);
    const mk = (cls, txt) => { const e = document.createElement('span'); e.className = cls; e.textContent = txt; return e; };
    trustChip.replaceChildren(mk('tc-g', `★ ${v.g}`), mk('tc-lv', t(`trust.lv.${v.lv}`)), mk('tc-w', `⚠ ${warn}`), ...(v.verified ? [mk('tc-v', '✔')] : []), ...(v.res ? [mk('tc-r', '⛔')] : []));
  }
  store.subscribe(['phase', 'user', 'profile', 'trust', 'trustWarns', 'trustPolicy'], paintTrust);
  paintTrust(store.get());

  // 4) 전역 오류 → 토스트(폭주 방지) + 콘솔
  let lastErrAt = 0;
  function onGlobalError(e) {
    console.error('[global]', e?.reason ?? e?.error ?? e);
    if (Date.now() - lastErrAt > 5000) { lastErrAt = Date.now(); toast(t('app.error'), 'error'); }
  }
  addEventListener('error', onGlobalError);
  addEventListener('unhandledrejection', onGlobalError);

  // 4-1) 운영 공지/점검/최소 버전(관리자 전역 설정). 점검 중 쓰기 차단은 DB 규칙이 강제하고, 여기서는 안내만 한다.
  const noticeEl = document.createElement('div'); noticeEl.className = 'app-notice'; noticeEl.hidden = true; noticeEl.setAttribute('role', 'status');
  appEl.append(noticeEl);
  const vNum = (v) => String(v || '').split('.').map((x) => parseInt(x, 10) || 0);
  const older = (a, b) => { const x = vNum(a); const y = vNum(b); for (let i = 0; i < 3; i += 1) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); } return false; };
  async function refreshNotice() {
    let s = {}; try { s = (await actions.publicSettings()) || {}; } catch { /* 설정을 못 읽어도 앱은 계속 동작 */ }
    let text = ''; let lvl = 'info';
    if (s.maint === true) { text = s.maintMsg || t('notice.maint'); lvl = 'warn'; }
    else if (s.minV && older(VERSION, s.minV)) { text = t('notice.update'); lvl = 'warn'; }
    else if (s.banner?.on === true && s.banner.text) { text = String(s.banner.text); lvl = s.banner.lvl === 'warn' ? 'warn' : 'info'; }
    noticeEl.hidden = !text; noticeEl.textContent = text; noticeEl.dataset.lvl = lvl;
  }
  store.subscribe(['phase'], () => { if (store.get().phase === 'ready') refreshNotice(); });
  setInterval(() => { if (!document.hidden && store.get().phase === 'ready') refreshNotice(); }, 5 * 60 * 1000);

  // v6.0.1: 로그인 직후 한가할 때 지도 라이브러리를 미리 받아 둔다(지도 탭 첫 진입이 즉시 뜨도록). 절약 모드(저사양/데이터 절약)에서는 건너뜀.
  let leafletPrefetched = false;
  store.subscribe(['phase'], () => {
    if (leafletPrefetched || store.get().phase !== 'ready' || document.documentElement.classList.contains('lite') || document.documentElement.classList.contains('slownet')) return;
    leafletPrefetched = true;
    setTimeout(() => { for (const [href, as] of [['assets/vendor/leaflet/leaflet.css', 'style'], ['assets/vendor/leaflet/leaflet.js', 'script']]) { const l = document.createElement('link'); l.rel = 'prefetch'; l.as = as; l.href = href; document.head.append(l); } }, 1500);
  });

  // 5) 시작
  initNotify();
  initCallUi();
  initAlertsUi();
  initGuestGate();
  initOnboarding();
  initEffects();
  // v4.1.0: 이전에 로그인한 기록이 없으면 Firebase 준비를 기다리지 않고 시작 화면을 바로 보여 준다(첫 방문 체감 속도).
  // 로그인 기록이 있으면 기존처럼 로딩 → 결과 화면(깜빡임 방지).
  if (load('authHint', null) !== 'in') store.set({ phase: 'signedOut', early: true });
  router.start();
  startApp();
  window.__ppippiBoot = 1; // v6.14.8: index.html 의 시작 감시에게 '여기까지 왔다'고 알린다

  // 6) ?debug → 성능 오버레이 (지연 로딩)
  if (new URLSearchParams(location.search).has('debug')) import('./ui/debug.js').then((m) => m.mountDebug());

  // v5.2.2: 로그인 후 한가할 때 나머지 화면 코드를 미리 받아 둔다 → 탭 이동이 즉시(느린 모바일망에서 화면마다 기다리지 않게). 데이터 절약 모드면 건너뜀.
  let warmed = false;
  store.subscribe(['phase'], () => {
    if (warmed || store.get().phase !== 'ready' || navigator.connection?.saveData || /(^|-)(2g|3g)$/.test(navigator.connection?.effectiveType || '')) return; warmed = true;
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 800));
    // v5.9.1: 하단 탭 화면을 먼저, 환영·약관 같은 공개 화면(회원은 거의 안 감)과 채팅(:id)은 미리 받지 않는다 → 불필요한 지구본·문서 코드 다운로드 제거
    const todo = routes.filter((r) => (!r.path.includes(':') || r.path === '/chat/:id') && !r.public).sort((x, y) => (y.tab ? 1 : 0) - (x.tab ? 1 : 0) || (x.path.includes(':') ? 1 : 0) - (y.path.includes(':') ? 1 : 0)).map((r) => r.load); // v6.14.6: 채팅 화면 코드도 맨 마지막에 미리 받아 둔다(채팅을 처음 열 때 망이 흔들려도 열리게)
    const next = () => { const f = todo.shift(); if (!f) return; f().catch(() => {}); idle(next, { timeout: 4000 }); };
    idle(next, { timeout: 4000 });
  });
  // v6.22.0: 탭 경계에서 고개 내미는 아바타(장식) — 로그인 뒤 한가할 때 불러온다. 데이터 절약 모드면 건너뜀
  let peekAsked = false;
  const askPeek = () => {
    if (peekAsked || store.get().phase !== 'ready' || navigator.connection?.saveData) return;
    peekAsked = true; setTimeout(() => import('./ui/peek.js').then((m) => { peek = m.startPeek(); }).catch(() => { peekAsked = false; }), 1200);
  };
  store.subscribe(['phase'], askPeek); askPeek();
  initInstall();
  startAnimGuard(); // v6.14.0: 화면 밖·반복 애니메이션 일시정지(CPU·배터리 절약)
  // v6.1.0: 열어 둔 사이 새 버전이 나오면 새로고침 안내(자동 새로고침은 입력 중인 내용을 잃을 수 있어 하지 않는다)
  startUpdateCheck({ current: VERSION, onNew: () => {
    const bar = document.createElement('div'); bar.className = 'update-bar'; bar.setAttribute('role', 'status');
    const msg = document.createElement('span'); msg.textContent = t('upd.msg');
    const go = document.createElement('button'); go.type = 'button'; go.className = 'btn btn-primary'; go.id = 'upd-reload'; go.textContent = t('upd.reload'); go.onclick = () => location.reload();
    const x = document.createElement('button'); x.type = 'button'; x.className = 'link-btn'; x.textContent = '✕'; x.setAttribute('aria-label', t('common.close')); x.onclick = () => bar.remove();
    bar.append(msg, go, x); document.body.append(bar);
  } });
  window.__ppippi = { version: VERSION, store, actions };

  // PWA: 서비스 워커 등록(https 또는 localhost 에서만 동작). 버전이 바뀌면 새 캐시로 교체된다.
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    const regSw = () => navigator.serviceWorker.register(`sw.js?v=${encodeURIComponent(VERSION)}`).catch((e) => console.warn('[sw] register failed', e));
    if (document.readyState === 'complete') regSw(); else addEventListener('load', regSw); // load 가 이미 지났어도 등록되게(모듈이 늦게 실행되는 경우)
  }
}
if (isAdminHash()) import('./ui/admin/boot.js').then((m) => { window.__ppippiBoot = 1; return m.bootAdmin(); }).catch((e) => { console.error('[admin] boot failed', e); document.body.textContent = 'Admin failed to load.'; });
else bootMember();
