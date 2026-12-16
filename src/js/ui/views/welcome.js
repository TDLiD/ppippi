// 로그인 전 / 프로필 생성 / 로딩 / 오류 화면 (phase 에 따라 분기). phase 가 바뀌면 라우터가 다시 마운트한다.
import { h } from '../../utils/dom.js';
import { store } from '../../core/state.js';
import { actions } from '../../core/actions.js';
import { createProfileForm } from '../components/profile-form.js';
import { t, getLang } from '../../i18n/index.js';
import { createGlobe } from '../components/globe.js';
import { PROMO_ART } from '../promo-art.js';
import { startOrbit } from '../components/promo-orbit.js';
import { flagOf, detectCountry, detectCountryByTz } from '../../utils/country.js';
import { countryName, fetchWeather } from '../../services/placeinfo.js';
import { mountWeatherFx } from '../weather-fx.js';
import { resolveGlobeTarget, buildTour } from '../../utils/globe-target.js';
import { buildRegion, pinsFor, zoomable } from '../../utils/region-map.js';
import { loadLand } from '../../utils/land-loader.js';
import { isInviteVisit } from '../../services/invite.js';
import { toast } from '../toast.js';
import { createBgm } from '../components/bgm.js';
import { avatarEl } from '../avatar.js';
import { validId, validEmail, passwordChecks, idHint, suggestEmail, normalizeId } from '../../utils/validate.js';
import { load, save, remove } from '../../utils/storage.js';
import { openSignupDone } from '../signup-done.js';

export function mount(root) {
  const unWx = mountWeatherFx(root, { getMe: () => store.get().me, fetchW: fetchWeather, fixed: true }); // v6.12.9: 위치 날씨 배경
  const s = store.get();
  let globe = null;
  let stopOrbit = null;
  let slowTimer = 0;
  let unPgAll = null;
  let idleH = null; let unHome = null; let unMe = null; let unMq = null;
  const wrap = h('section', { class: 'page welcome' });
  if (s.phase === 'ready') wrap.classList.add('has-nav'); // 로그인 상태에선 왼쪽 메뉴(232px)가 본문 폭을 줄이므로 3단은 더 넓은 화면부터
  // v5.2.2: 백엔드(Firebase)가 준비되기 전에도 체크·입력은 즉시 가능하고, 서버가 필요한 동작은 준비되는 순간 이어서 실행한다(예전엔 화면이 잠겨 탭이 무시됐다)
  const isEarly = () => store.get().early === true;
  const ready = () => (!isEarly() ? Promise.resolve() : new Promise((res) => { const un = store.subscribe(['early'], () => { if (!isEarly()) { un(); res(); } }); }));

  if (s.phase === 'boot') {
    const slow = h('p', { class: 'muted small', hidden: true, text: t('wel.slow') });
    const retry = h('button', { class: 'btn btn-soft btn-sm', type: 'button', hidden: true, text: t('common.retry'), onclick: () => location.reload() });
    wrap.append(h('div', { class: 'center' }, h('div', { class: 'spinner', 'aria-hidden': 'true' }), h('p', { class: 'muted', text: t('common.loading') }), slow, retry));
    slowTimer = setTimeout(() => { slow.hidden = false; retry.hidden = false; }, 6000); // 6초 넘게 걸리면 안내 + 다시 시도
  } else if (s.phase === 'error') {
    wrap.append(
      h('div', { class: 'panel center' },
        h('h2', { text: t('wel.connErr') }),
        h('p', { class: 'muted', text: s.error || t('wel.tryLater') }),
        h('button', { class: 'btn btn-primary', type: 'button', text: t('common.retry'), onclick: () => location.reload() }),
      ),
    );
  } else {
    // 시작 화면: 모드 = home(Google/게스트/로그인/회원가입 선택) | login | signup | reset
    const panel = h('div', { class: 'panel auth-panel' });
    // 메인 화면(70·80 세대 콘셉트): 소개 문구 → 기능 안내 → 레트로 히어로 이미지 | 중앙 3D 지구본 + 거리 이미지 | 로그인 패널
    const heroBlock = h('div', { class: 'hero' },
      h('span', { class: 'eyebrow' }, h('i', { class: 'dot', 'aria-hidden': 'true' }), t('wel.eyebrow')),
      h('h1', { text: t('wel.h1') }),
      h('p', { class: 'lead', text: t('wel.lead') }),
      h('ul', { class: 'eras', 'aria-hidden': 'true' },
        h('li', { text: '📼 ' + t('wel.era1') }), h('li', { text: '📟 ' + t('wel.era2') }), h('li', { text: '🪩 ' + t('wel.era3') })));
    const features = h('ul', { class: 'features' },
      h('li', null, h('span', { 'aria-hidden': 'true', text: '🔒' }), h('div', null, h('strong', { text: t('wel.f1t') }), h('small', { text: t('wel.f1d') }))),
      h('li', null, h('span', { 'aria-hidden': 'true', text: '👻' }), h('div', null, h('strong', { text: t('wel.f2t') }), h('small', { text: t('wel.f2d') }))),
      h('li', null, h('span', { 'aria-hidden': 'true', text: '🤝' }), h('div', null, h('strong', { text: t('wel.f3t') }), h('small', { text: t('wel.f3d') }))));
    // 홍보 카드 링: 지구본처럼 천천히 도는 3D 회전 갤러리(사진 2장 + 일러스트 6장). 마우스를 올리면 멈춘다
    const photo = (src, w, hgt, alt) => h('img', { src, width: String(w), height: String(hgt), alt, loading: 'lazy', decoding: 'async', fetchpriority: 'low' });
    const CARDS = [
      { id: 'hero', media: photo('assets/img/ppippi-hero-720.webp', 720, 480, t('wel.imgAlt')) },
      { id: 'grid', art: PROMO_ART.grid }, { id: 'chat', art: PROMO_ART.chat },
      { id: 'street', media: photo('assets/img/ppippi-street.webp', 1200, 655, t('wel.streetAlt')) },
      { id: 'events', art: PROMO_ART.events }, { id: 'safety', art: PROMO_ART.safety },
      { id: 'voice', art: PROMO_ART.voice }, { id: 'daily', art: PROMO_ART.daily },
    ];
    const ringEl = h('div', { class: 'ring' }, CARDS.map((c, i) => {
      const fig = h('figure', { class: 'pcard', style: `--i:${i}`, dataset: { id: c.id } });
      if (c.art) { const a = h('span', { class: 'pcard-art', 'aria-hidden': 'true' }); a.innerHTML = c.art; fig.append(a); } else fig.append(c.media);
      fig.append(h('figcaption', null, h('strong', { text: t(`promo.${c.id}.t`) }), h('small', { text: t(`promo.${c.id}.d`) })));
      return fig;
    }));
    const promo = h('section', { class: 'promo', 'aria-label': t('promo.title') }, h('div', { class: 'ring-stage' }, ringEl));
    // 중앙: 회전하는 3D 지구본(나라마다 깜빡이는 핀) + 네온 간판 + 레트로 소품(LP 판, 카세트 — 직접 그린 SVG)
    const globeTitleEl = h('strong', { text: t('wel.globeTitle') });
    const globeFig = h('figure', { class: 'globe-fig', role: 'img', 'aria-label': t('wel.globeAlt') },
      h('div', { class: 'neon', role: 'img', 'aria-label': t('wel.neonAlt') },
        h('span', { class: 'neon-l1', text: t('wel.neon1') }),
        h('span', { class: 'neon-l2' }, ...t('wel.neon2').split('{img}').flatMap((part, i) => (i ? [h('img', { class: 'neon-word', src: 'assets/img/ppippi-word-120.webp', srcset: 'assets/img/ppippi-word-120.webp 1x, assets/img/ppippi-word-240.webp 2x', width: 61, height: 30, alt: '', decoding: 'async' }), part] : [part])).filter(Boolean))),
      h('figcaption', null, globeTitleEl, h('small', { text: t('wel.globeSub') })));
    // 열 래퍼(.wl): 모바일/태블릿에서는 display: contents 로 사라지고 grid-area 로 배치, PC 에서는 3열(소개 | 지구본 | 로그인)
    // v6.9.0 PC 시안: 왼쪽 아래 삐삐 단말기(장식) · 하단 기능 바 5칸 · 오른쪽 아래 거리 사진 카드. 모바일·태블릿에서는 CSS 로 숨긴다(기존 카드 궤도 갤러리 유지)
    const pager = h('div', { class: 'pager', 'aria-hidden': 'true' }); pager.innerHTML = `<svg viewBox="0 0 360 252" xmlns="http://www.w3.org/2000/svg" focusable="false">
<defs>
<linearGradient id="pgBody" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="#6b6e75"/><stop offset=".25" stop-color="#43454b"/><stop offset=".7" stop-color="#2a2b30"/><stop offset="1" stop-color="#17181b"/></linearGradient>
<linearGradient id="pgRim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9a9da5"/><stop offset=".3" stop-color="#4b4d53"/><stop offset="1" stop-color="#0d0d10"/></linearGradient>
<linearGradient id="pgBezel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#050506"/><stop offset="1" stop-color="#17181b"/></linearGradient>
<linearGradient id="pgLcd" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b6f07a"/><stop offset=".55" stop-color="#7fd548"/><stop offset="1" stop-color="#5fb534"/></linearGradient>
<linearGradient id="pgBtn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a4c52"/><stop offset=".5" stop-color="#2d2e33"/><stop offset="1" stop-color="#1b1c1f"/></linearGradient>
<linearGradient id="pgClip" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#55575d"/><stop offset="1" stop-color="#1b1c1f"/></linearGradient>
<linearGradient id="pgGlass" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#fff" stop-opacity=".02"/></linearGradient>
<clipPath id="pgLcdClip"><rect x="50" y="54" width="260" height="78" rx="7"/></clipPath>
</defs>
<path d="M44 20 L210 10 Q222 9 222 20 L222 30 L44 34 Z" fill="url(#pgClip)" stroke="#0b0b0d" stroke-width="1.5"/>
<rect x="8" y="22" width="344" height="222" rx="36" fill="url(#pgRim)"/>
<rect x="11" y="24" width="338" height="214" rx="34" fill="url(#pgBody)" stroke="#0b0b0d" stroke-width="1.2"/>
<path d="M30 40 Q40 27 62 27 L300 27" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="2" stroke-linecap="round"/>
<rect x="30" y="40" width="300" height="110" rx="18" fill="url(#pgBezel)" stroke="#000" stroke-width="2"/>
<rect x="30" y="40" width="300" height="110" rx="18" fill="none" stroke="#fff" stroke-opacity=".08"/>
<rect x="50" y="54" width="260" height="78" rx="7" fill="url(#pgLcd)"/>
<g clip-path="url(#pgLcdClip)" class="pg-lcd" font-family="'Courier New',monospace" fill="#173a1a">
<circle cx="66" cy="68" r="4" fill="none" stroke="#173a1a" stroke-opacity=".55" stroke-width="1.4"/><path d="M80 65 l8 0 l-4 7 z" fill="#173a1a" fill-opacity=".55"/><path d="M96 66 h4 l6 -4 v12 l-6 -4 h-4 z" fill="none" stroke="#173a1a" stroke-opacity=".55" stroke-width="1.2"/>
<text x="196" y="74" font-size="15" font-weight="700" fill-opacity=".45">88:88</text><path d="M276 63 l9 5 l-9 5 z" fill="#173a1a" fill-opacity=".7"/>
<text x="180" y="108" text-anchor="middle" font-size="29" font-weight="700" letter-spacing="1.5">7942-8282</text>
<text x="180" y="124" text-anchor="middle" font-size="11" font-weight="700" fill-opacity=".7" letter-spacing="2">ppippi  ♥</text>
<path d="M50 54 H210 L130 132 H50 Z" fill="url(#pgGlass)" opacity=".55"/>
</g>
<rect x="50" y="54" width="260" height="78" rx="7" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="1.5"/>
<g stroke="#0a0a0c" stroke-width="1.5">
<rect x="36" y="162" width="64" height="38" rx="15" fill="url(#pgBtn)"/><rect x="108" y="162" width="64" height="38" rx="15" fill="url(#pgBtn)"/><rect x="188" y="162" width="64" height="38" rx="15" fill="url(#pgBtn)"/><rect x="262" y="162" width="64" height="38" rx="15" fill="url(#pgBtn)"/>
</g>
<g stroke="#fff" stroke-opacity=".12" fill="none"><path d="M46 168 H90"/><path d="M118 168 H162"/><path d="M198 168 H242"/><path d="M272 168 H316"/></g>
<path d="M54 182 L82 173 L82 191 Z" fill="#f2c41b"/><path d="M130 176 L152 181 L130 186 Z" fill="#f2c41b"/><path d="M220 174 L234 192 L206 192 Z" fill="#e5473f"/>
<circle cx="294" cy="182" r="9" fill="none" stroke="#2fd16a" stroke-width="3"/><path d="M294 171 V181" stroke="#2fd16a" stroke-width="3" stroke-linecap="round"/>
<path d="M110 214 Q112 206 124 206 H236 Q248 206 250 214 L256 240 H104 Z" fill="url(#pgClip)" stroke="#0b0b0d" stroke-width="1.2"/>
<path d="M118 211 H242" stroke="#fff" stroke-opacity=".14" stroke-width="1.5"/>
</svg>`;
    // v6.10.1: 삐삐를 카드로 감싸 상태 칩 + (회원만) 실제 접속자·주변 인원 타일을 붙인다 — 시안의 왼쪽 열
    const pgSub = h('small', { text: t('wel.pgSubOff') });
    const pgChip = h('div', { class: 'pg-chip', role: 'status' }, h('i', { class: 'dot', 'aria-hidden': 'true' }), h('b', { text: t('wel.pgTitle') }), pgSub);
    const stOn = h('b', { text: '–' }); const stNear = h('b', { text: '–' });
    const pgStats = h('ul', { class: 'pg-stats', hidden: true },
      h('li', null, h('span', { 'aria-hidden': 'true', text: '🟢' }), h('div', null, h('small', { text: t('wel.stOnline') }), stOn)),
      h('li', null, h('span', { 'aria-hidden': 'true', text: '📍' }), h('div', null, h('small', { text: t('wel.stNear') }), stNear)));
    const pgCard = h('div', { class: 'pg-card' }, h('div', { class: 'pg-frame' }, pager, pgChip), pgStats);
    const paintPg = () => { const c = store.get(); const on = Boolean(c.me); pgSub.textContent = on ? t('wel.pgSubOn', { n: c.nearby.length }) : t('wel.pgSubOff'); stNear.textContent = on ? t('wel.stUnit', { n: c.nearby.length }) : '–'; };
    paintPg(); const unPg = store.subscribe(['nearby', 'me'], paintPg); unPgAll = unPg;
    const BAR = [['📍', 'grid'], ['💬', 'chat'], ['🎤', 'voice'], ['🎉', 'events'], ['🔒', 'safety']];
    const featBar = h('ul', { class: 'fbar' }, BAR.map(([ic, id]) => h('li', null, h('b', { 'aria-hidden': 'true', text: ic }), h('strong', { text: t(`promo.${id}.t`) }), h('small', { text: t(`promo.${id}.d`) }))));
    const pstreet = h('figure', { class: 'pstreet', 'aria-hidden': 'true' }, photo('assets/img/ppippi-street.webp', 1200, 655, ''), h('figcaption', null, h('strong', { text: t('promo.street.t') }), h('small', { text: t('promo.street.d') })));
    wrap.append(h('div', { class: 'wl wl-a' }, heroBlock, features, pgCard), panel, h('div', { class: 'wl wl-b' }, globeFig), promo, featBar, pstreet);
    // v5.2.2: 무거운 3D(지구본 캔버스·카드 궤도)는 첫 화면이 그려지고 입력이 가능해진 뒤로 미룬다(저사양 폰에서 탭 반응 지연 방지)
    // v6.4.0: 방문자 위치/국가에 맞춰 지구본 시작 지점을 정한다 — 한국이면 기존 한반도 확대 연출, 그 밖의 나라는 그 나라 도시에서 시작해 세계 도시를 순회한다.
    // 위치는 홈이 그려진 뒤 늦게 잡힐 수 있어서, 처음에 위치 없이 시작했다면 위치가 감지되는 순간 한 번만 다시 맞춘다
    let gSrc = '', gTok = 0;
    const buildGlobe = async () => {
      if (!wrap.isConnected) return;
      const tok = ++gTok, st0 = store.get(), gt = resolveGlobeTarget({ me: st0.me, cc: st0.profile?.cc, tzCc: detectCountryByTz(), lang: getLang(), navCc: detectCountry() });
      gSrc = gt.source; globeTitleEl.textContent = t(gt.mode === 'world' ? 'wel.globeTitleW' : 'wel.globeTitle');
      let o = {};
      if (gt.mode === 'world') {
        // 한반도처럼 내 위치(또는 내 나라의 대표 도시)로 확대되어 핀이 꽂힌다. 해안선 데이터를 못 받거나 바다 한가운데면 도시 순회로 대체
        const { lat, lon } = gt.stop; o = { mode: 'world', stops: buildTour(gt.stop), hereLabel: t('wel.globeHere'), finalLabel: gt.stop.cc ? `${flagOf(gt.stop.cc)} ${countryName(gt.stop.cc, getLang())}`.trim() : t('wel.globeHere') };
        if (zoomable(lat, lon)) {
          const land = await loadLand();
          if (tok !== gTok || !wrap.isConnected) return; // 그 사이 다시 맞춰졌거나 화면을 떠남
          const region = land && buildRegion(land, lat, lon);
          if (region) { const label = gt.stop.here ? t('wel.globeHere') : ''; o.zoom = { lat, lon, region, signal: [lat, lon], pins: pinsFor({ lat, lon, ko: label || gt.stop.ko, en: label || gt.stop.en }) }; }
        }
      }
      if (tok !== gTok || !wrap.isConnected) return;
      if (gt.mode !== 'world') o.finalLabel = `${flagOf('KR')} ${countryName('KR', getLang())}`.trim();
      globe?.destroy();
      globe = createGlobe(globeFig, o);
    };
    const startFx = () => {
      idleH = null; if (!wrap.isConnected) return;
      const pcMq = window.matchMedia?.(wrap.classList.contains('has-nav') ? '(min-width: 1400px)' : '(min-width: 1180px)');
      const orbitOn = () => { if (pcMq?.matches) { stopOrbit?.(); stopOrbit = null; } else if (!stopOrbit && wrap.isConnected) stopOrbit = startOrbit(promo.firstChild, [...ringEl.children]); };
      orbitOn(); pcMq?.addEventListener?.('change', orbitOn); unMq = () => pcMq?.removeEventListener?.('change', orbitOn);
      buildGlobe();
      if (gSrc !== 'gps') unMe = store.subscribe(['me'], () => { if (store.get().me && gSrc !== 'gps') { unMe?.(); unMe = null; buildGlobe(); } });
    };
    idleH = typeof requestIdleCallback === 'function' ? { id: requestIdleCallback(startFx, { timeout: 1500 }), idle: true } : { id: setTimeout(startFx, 400), idle: false };

    const field = (id, label, attrs = {}) => {
      const input = h('input', { class: 'input', id, ...attrs });
      if (attrs.type !== 'password') return { input, row: h('div', { class: 'field' }, h('label', { for: id, text: label }), input) };
      // 비밀번호: 우측 눈 버튼으로 표시/숨김 전환 (누르고 있는 동안이 아니라 토글)
      const eye = h('button', { class: 'pw-eye', type: 'button', 'aria-label': t('auth.showPw'), 'aria-pressed': 'false', title: t('auth.showPw'), text: '👁' });
      eye.addEventListener('click', () => {
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        eye.setAttribute('aria-pressed', String(show));
        eye.setAttribute('aria-label', t(show ? 'auth.hidePw' : 'auth.showPw'));
        eye.title = t(show ? 'auth.hidePw' : 'auth.showPw');
        eye.textContent = show ? '🙈' : '👁';
        input.focus();
      });
      return { input, row: h('div', { class: 'field' }, h('label', { for: id, text: label }), h('div', { class: 'pw-wrap' }, input, eye)) };
    };
    const msg = () => h('p', { class: 'form-msg', role: 'alert', 'aria-live': 'polite' });
    const setMsg = (el, text, kind = 'error') => { el.textContent = text || ''; el.dataset.kind = kind; el.hidden = !text; };
    const backBtn = (go) => h('button', { class: 'link-btn', type: 'button', text: t('auth.back'), onclick: () => go('home') });

    function home() {
      const agree = h('input', { type: 'checkbox', id: 'agree' });
      let guestBusy = false;
      const google = h('button', { class: 'btn btn-primary btn-block', type: 'button', disabled: true, text: t('wel.google'), onclick: () => actions.signInGoogle() }); // 팝업은 사용자 탭 직후에만 열 수 있어 대기열에 넣지 않는다
      const guest = h('button', { class: 'btn btn-soft btn-block', type: 'button', disabled: true, text: t('wel.guest'), onclick: async () => {
        if (guestBusy || !agree.checked) return;
        guestBusy = true; guest.disabled = true; guest.textContent = isEarly() ? t('wel.connecting') : t('auth.working');
        try { await ready(); await actions.signInGuest?.(); } catch (e) { console.warn('[guest]', e); } finally { guestBusy = false; guest.textContent = t('wel.guest'); sync(); } // 성공하면 화면이 교체된다
      } });
      const loginBtn = h('button', { class: 'btn btn-outline', type: 'button', id: 'go-login', text: t('auth.login'), onclick: () => go('login') });
      const signupBtn = h('button', { class: 'btn btn-outline', type: 'button', id: 'go-signup', text: t('auth.signup'), disabled: true, onclick: () => go('signup', { agreed: true }) });
      const note = h('p', { class: 'conn-note muted small', role: 'status', hidden: true, text: t('wel.connecting') });
      function sync() { // 로그인은 기존 계정이므로 동의 없이도 가능. Google 은 서버 연결 후에만(팝업 제약)
        google.disabled = !agree.checked || isEarly(); guest.disabled = !agree.checked || guestBusy; signupBtn.disabled = !agree.checked;
        google.textContent = isEarly() && agree.checked ? t('wel.connecting') : t('wel.google'); note.hidden = !isEarly();
      }
      agree.addEventListener('change', sync);
      unHome = store.subscribe(['early'], sync); sync();
      return [
        h('label', { class: 'check', for: 'agree' }, agree, h('span', { text: t('wel.agree') })),
        google, guest, note,
        h('div', { class: 'or-sep', text: t('auth.or') }),
        h('div', { class: 'auth-pair' }, loginBtn, signupBtn),
        s.backendKind === 'demo' ? h('p', { class: 'note', text: t('wel.demoNote') }) : null,
      ];
    }

    function login() {
      const idf = field('lg-id', t('auth.idOrEmail'), { type: 'text', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', required: true });
      const pwf = field('lg-pw', t('auth.password'), { type: 'password', autocomplete: 'current-password', required: true });
      const m = msg(); setMsg(m, '');
      const btn = h('button', { class: 'btn btn-primary btn-block', type: 'submit', id: 'lg-submit', text: t('auth.submitLogin') });
      const form = h('form', { class: 'form', novalidate: true }, idf.row, pwf.row, m, btn,
        h('div', { class: 'auth-links' },
          h('button', { class: 'link-btn', type: 'button', id: 'go-reset', text: t('auth.forgot'), onclick: () => go('reset') }),
          h('button', { class: 'link-btn', type: 'button', text: t('auth.signup'), onclick: () => go('signup') })),
        h('small', { class: 'muted', text: t('auth.forgotId') }));
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        btn.disabled = true; btn.textContent = t('auth.working'); setMsg(m, '');
        await ready(); const err = await actions.login(idf.input.value, pwf.input.value);
        if (err) { setMsg(m, err); btn.disabled = false; btn.textContent = t('auth.submitLogin'); } // 성공하면 phase 가 바뀌어 화면이 교체된다
      });
      return [h('h2', { text: t('auth.login') }), form, backBtn(go)];
    }

    function signup() {
      const emf = field('su-email', t('auth.email'), { type: 'email', autocomplete: 'email', autocapitalize: 'none', maxlength: 100, required: true });
      const emMsg = msg(); setMsg(emMsg, '');
      const emCheck = h('button', { class: 'btn btn-soft btn-sm', type: 'button', id: 'su-email-check', text: t('auth.checkEmail') });
      const emSug = h('div', { class: 'email-sug', id: 'su-email-sug', role: 'status', hidden: true });
      emf.row.append(h('div', { class: 'inline-row' }, emCheck), emMsg, emSug);
      const idf = field('su-id', t('auth.id'), { type: 'text', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', maxlength: 20, required: true });
      const idMsg = msg(); setMsg(idMsg, '');
      const checkBtn = h('button', { class: 'btn btn-soft btn-sm', type: 'button', id: 'su-check', text: t('auth.checkId') });
      const idLive = h('small', { class: 'muted id-live', id: 'su-idhint', role: 'status', 'aria-live': 'polite', text: t('auth.idRule') });
      idf.row.append(h('div', { class: 'inline-row' }, checkBtn, idLive), idMsg);
      const pwf = field('su-pw', t('auth.password'), { type: 'password', autocomplete: 'new-password', required: true });
      const rules = ['len', 'letter', 'mix'].map((k) => h('li', { dataset: { rule: k }, text: t(`auth.pw.${k}`) }));
      const rulesEl = h('ul', { class: 'pw-rules', 'aria-label': t('auth.password') }, rules);
      pwf.row.append(rulesEl, h('p', { class: 'muted small pw-tip', text: t('auth.pwTip') }));
      const pw2 = field('su-pw2', t('auth.password2'), { type: 'password', autocomplete: 'new-password', required: true });
      const pw2Msg = msg(); setMsg(pw2Msg, ''); pw2.row.append(pw2Msg);
      const agree = h('input', { type: 'checkbox', id: 'su-agree', checked: Boolean(opts.agreed) });
      const news = h('input', { type: 'checkbox', id: 'su-news' });
      const all = h('input', { type: 'checkbox', id: 'su-all' }); // 전체 동의는 필수+선택이 모두 켜졌을 때만 켜짐(홈에서 필수만 체크하고 온 경우 꺼져 있음)
      const syncAll = () => { all.checked = agree.checked && news.checked; };
      all.addEventListener('change', () => { agree.checked = all.checked; news.checked = all.checked; paintBtn(); });
      agree.addEventListener('change', syncAll); news.addEventListener('change', syncAll);
      const consent = h('fieldset', { class: 'consent' },
        h('label', { class: 'check consent-all', for: 'su-all' }, all, h('b', { text: t('wel.consentAll') })),
        h('label', { class: 'check', for: 'su-agree' }, agree, h('span', { text: t('wel.consentReq') })),
        h('p', { class: 'consent-links small' }, ['terms', 'privacy', 'location-terms'].map((k) => h('a', { href: `#/${k}`, target: '_blank', rel: 'noopener', text: `${t(k === 'terms' ? 'footer.terms' : k === 'privacy' ? 'footer.privacy' : 'footer.location')} ↗` }))),
        h('label', { class: 'check', for: 'su-news' }, news, h('span', { text: t('wel.consentNews') })));
      const m = msg(); setMsg(m, '');
      const btn = h('button', { class: 'btn btn-primary btn-block', type: 'submit', id: 'su-submit', text: t('auth.submitSignup') });
      let idState = ''; // '' | ok | taken
      let emState = ''; // '' | ok | error(확인 못 함: 가입 시 서버가 최종 판단)
      const paintPw = () => {
        const c = passwordChecks(pwf.input.value);
        for (const li of rules) li.dataset.ok = String(c[li.dataset.rule]);
        const mismatch = pw2.input.value && pw2.input.value !== pwf.input.value;
        setMsg(pw2Msg, mismatch ? t('auth.pwMismatch') : '');
        return c.ok && !mismatch && Boolean(pw2.input.value);
      };
      const paintBtn = () => { btn.disabled = !(paintPw() && validEmail(emf.input.value) && validId(idf.input.value) && agree.checked); };
      async function runCheck() {
        const v = idf.input.value;
        if (!validId(v)) { idState = ''; setMsg(idMsg, t('auth.idBad')); return false; }
        setMsg(idMsg, t('auth.checking'), 'info');
        await ready(); const r = await actions.checkId(v);
        idState = r === 'ok' ? 'ok' : '';
        setMsg(idMsg, { ok: t('auth.idOk'), taken: t('auth.idTaken'), bad: t('auth.idBad'), error: t('auth.idCheckFail') }[r], r === 'ok' ? 'ok' : 'error');
        return r === 'ok';
      }
      async function runEmailCheck() {
        await ready(); const r = await actions.checkEmail(emf.input.value);
        emState = r === 'ok' || r === 'error' ? r : '';
        setMsg(emMsg, { ok: t('auth.emailOk'), taken: t('auth.emailTaken'), bad: t('auth.emailBad'), error: t('auth.emailCheckFail') }[r], r === 'ok' ? 'ok' : 'error');
        return r === 'ok' || r === 'error';
      }
      emCheck.addEventListener('click', runEmailCheck);
      const paintSug = () => {
        const sg = suggestEmail(emf.input.value);
        emSug.hidden = !sg; emSug.replaceChildren();
        if (sg) emSug.append(h('span', { text: t('auth.emailDid', { s: sg }) }), h('button', { class: 'btn btn-soft btn-sm', type: 'button', id: 'su-email-use', text: t('auth.emailDidUse'), onclick: () => { emf.input.value = sg; emState = ''; setMsg(emMsg, ''); paintSug(); saveDraft(); paintBtn(); } }));
      };
      const saveDraft = () => { const e = emf.input.value.trim(); const i = idf.input.value.trim(); if (e || i) save('signupDraft', { e, i, t: Date.now() }); else remove('signupDraft'); };
      emf.input.addEventListener('input', () => { emState = ''; setMsg(emMsg, ''); paintSug(); saveDraft(); paintBtn(); });
      checkBtn.addEventListener('click', runCheck);
      const paintIdLive = () => {
        const r = idHint(idf.input.value);
        idLive.dataset.state = r.state;
        idLive.textContent = r.state === 'short' ? t('auth.idRuleShort', { n: r.need }) : r.state === 'char' ? t('auth.idRuleChar') : r.state === 'long' ? t('auth.idRuleLong') : r.state === 'ok' ? t('auth.idRuleOk') : t('auth.idRule');
      };
      idf.input.addEventListener('input', () => { idState = ''; setMsg(idMsg, ''); paintIdLive(); saveDraft(); paintBtn(); });
      for (const el of [emf.input, pwf.input, pw2.input, agree]) el.addEventListener('input', paintBtn);
      agree.addEventListener('change', paintBtn);
      // v6.12.0: 가입 도중 나갔다 돌아온 사람을 위해 이메일·아이디(비밀번호 제외)를 임시 보관했다가 되돌려 준다
      const draft = load('signupDraft', null); let draftNote = null;
      if (draft && Date.now() - (draft.t || 0) < 7 * 86400000 && (draft.e || draft.i)) {
        emf.input.value = draft.e || ''; idf.input.value = draft.i || '';
        draftNote = h('p', { class: 'draft-note small', id: 'su-draft', role: 'status' }, h('span', { text: t('auth.draft') }), ' ',
          h('button', { class: 'link-btn', type: 'button', id: 'su-draft-clear', text: t('auth.draftClear'), onclick: () => { emf.input.value = ''; idf.input.value = ''; remove('signupDraft'); draftNote.remove(); emState = ''; idState = ''; paintSug(); paintIdLive(); paintBtn(); } }));
        paintSug(); paintIdLive();
      }
      paintBtn();
      const form = h('form', { class: 'form', novalidate: true }, draftNote, emf.row, idf.row, pwf.row, pw2.row, consent, m, btn);
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (btn.disabled) return;
        btn.disabled = true; btn.textContent = t('auth.working'); setMsg(m, '');
        if (!emState && !(await runEmailCheck())) { btn.textContent = t('auth.submitSignup'); paintBtn(); return; } // 이메일도 가입 직전에 자동 확인
        if (idState !== 'ok' && !(await runCheck())) { btn.textContent = t('auth.submitSignup'); paintBtn(); return; } // 가입 직전에 중복 확인을 자동 수행
        await ready(); const err = await actions.signUp({ email: emf.input.value, id: idf.input.value, password: pwf.input.value, agree: agree.checked, news: news.checked });
        if (err) { setMsg(m, err); btn.textContent = t('auth.submitSignup'); paintBtn(); return; }
        remove('signupDraft'); openSignupDone(emf.input.value.trim());
      });
      return [h('h2', { text: t('auth.signup') }), form,
        h('div', { class: 'auth-links' }, h('span', { class: 'muted', text: t('auth.haveAccount') }), h('button', { class: 'link-btn', type: 'button', text: t('auth.login'), onclick: () => go('login') })),
        backBtn(go)];
    }

    function reset() {
      const f = field('rs-id', t('auth.idOrEmail'), { type: 'text', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', required: true });
      const m = msg(); setMsg(m, '');
      const btn = h('button', { class: 'btn btn-primary btn-block', type: 'submit', id: 'rs-submit', text: t('auth.resetBtn') });
      const form = h('form', { class: 'form', novalidate: true }, h('p', { class: 'muted', text: t('auth.resetHint') }), f.row, m, btn);
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        btn.disabled = true; btn.textContent = t('auth.working'); setMsg(m, '');
        await ready(); const r = await actions.resetPassword(f.input.value);
        btn.textContent = t('auth.resetBtn'); btn.disabled = false;
        if (r.error) setMsg(m, r.error);
        else setMsg(m, t('auth.resetSent') + (r.demo ? ` ${t('auth.resetDemo')}` : ''), 'ok');
      });
      return [h('h2', { text: t('auth.resetTitle') }), form, h('button', { class: 'link-btn', type: 'button', text: t('auth.login'), onclick: () => go('login') })];
    }

    let opts = {};
    function go(mode, o = {}) {
      unHome?.(); unHome = null; opts = o;
      const body = { home, login, signup, reset }[mode]();
      panel.dataset.mode = mode;
      panel.replaceChildren(...body.filter(Boolean));
      if (mode !== 'home') panel.querySelector('input')?.focus({ preventScroll: true });
    }
    if (s.phase === 'needProfile') {
      // 로그인은 되었지만 프로필이 없는 경우: 메인 화면(지구본 등)은 그대로 두고 패널만 프로필 만들기로 바꾼다.
      panel.dataset.mode = 'profile';
      panel.replaceChildren(
        h('h2', { text: t('wel.createProfile') }),
        h('p', { class: 'muted', text: t('wel.profileHint') }),
        createProfileForm({ initial: { n: s.user?.name || '' }, submitLabel: t('wel.start'), onSubmit: (p) => actions.saveProfile(p) }),
        h('button', { class: 'link-btn', type: 'button', text: t('prof.signOut'), onclick: () => actions.signOut() }),
      );
    } else if (s.phase === 'ready' && s.user && !s.user.anonymous) {
      // v5.9.4: 정식 회원이 로고를 눌러 연 메인 화면 — 로그인 패널 대신 '접속자 요약' + 5개 화면 바로가기. (게스트는 아래 else 로 로그인 패널을 그대로 본다)
      panel.dataset.mode = 'member'; pgStats.hidden = false;
      wrap.classList.add('is-member');
      const cnt = h('strong', { class: 'live-n', text: '…' });
      const near = h('span', { class: 'live-near muted small' });
      const chips = h('div', { class: 'live-chips' });
      const rows = h('ul', { class: 'live-rows' });
      const note = h('p', { class: 'muted small live-note', hidden: true });
      const nearTxt = () => { const c = store.get(); near.textContent = c.me ? t('wel.liveNear', { n: c.nearby.length }) : t('wel.liveNearOff'); };
      nearTxt(); const unNear = store.subscribe(['nearby', 'me'], nearTxt); unHome = () => unNear();
      actions.loadOnlineAll().then((all) => {
        if (!wrap.isConnected) return;
        cnt.textContent = t('wel.liveCount', { n: all.length });
        pgStats.hidden = false; stOn.textContent = t('wel.stUnit', { n: all.length }); paintPg();
        const by = new Map(); for (const r of all) by.set(r.cc, (by.get(r.cc) || 0) + 1);
        chips.replaceChildren(...[...by].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([cc, n]) => h('span', { class: 'live-chip', text: `${flagOf(cc)} ${t(`cty.${cc}`)} ${n}` })));
        rows.replaceChildren(...all.slice(0, 5).map((r) => h('li', null, avatarEl(r.e, 'avatar sm', r.uid), h('span', { class: 'live-name', text: r.n }), h('span', { class: 'live-cc muted small', text: `${flagOf(r.cc)} ${t(`cty.${r.cc}`)}` }))));
        note.hidden = all.length > 0; note.textContent = t('wel.liveEmpty');
      }).catch(() => { if (!wrap.isConnected) return; cnt.textContent = '–'; note.hidden = false; note.textContent = t('wel.liveErr'); });
      const HUB = [['dashboard', '📊', '/dashboard', 'tab.dashboard'], ['map', '🗺️', '/map', 'tab.map'], ['nearby', '🧭', '/nearby', 'tab.discover'], ['events', '🗓️', '/events', 'tab.events'], ['inbox', '💬', '/inbox', 'tab.messages'], ['profile', '🙂', '/profile', 'tab.profile']];
      panel.replaceChildren(
        h('h2', { text: t('wel.hubTitle', { name: s.profile?.n || '' }) }),
        h('div', { class: 'live-box', 'aria-live': 'polite' }, h('span', { class: 'live-t', text: '🟢 ' + t('wel.liveTitle') }), cnt, near, chips, rows, note),
        h('a', { class: 'btn btn-primary btn-block', href: '#/nearby', text: t('wel.liveMore') }),
        h('nav', { class: 'hub-mini', 'aria-label': t('wel.hubSub') }, HUB.map(([id, ic, to, key]) => h('a', { class: 'hub-card', href: `#${to}`, dataset: { hub: id }, 'aria-label': t(key) },
          h('span', { class: 'hub-ic', 'aria-hidden': 'true', text: ic }), h('small', { text: t(key) })))),
        h('button', { class: 'link-btn', type: 'button', text: t('prof.signOut'), onclick: () => actions.signOut() }),
      );
    } else go('home');
  }
  root.append(wrap);
  if (isInviteVisit() && s.phase !== 'ready') { try { if (!sessionStorage.getItem('ppippi.invSeen')) { sessionStorage.setItem('ppippi.invSeen', '1'); setTimeout(() => toast(t('inv.welcome'), 'ok', 6000), 800); } } catch { /* 무시 */ } } // v6.1.0: 초대 링크로 온 사람에게 환영 안내
  const bgm = createBgm(s.phase === 'ready' && s.user && s.profile?.e ? { avatar: s.profile.e, uid: s.user.uid } : {}); root.append(bgm.el); // v6.0.11: 배경음악(음원이 있을 때만 버튼 표시)
  return { unmount() { unWx(); bgm.destroy(); try { unPgAll?.(); } catch { /* 무시 */ } clearTimeout(slowTimer); unHome?.(); unMe?.(); unMe = null; unMq?.(); unMq = null; if (idleH) { idleH.idle ? cancelIdleCallback(idleH.id) : clearTimeout(idleH.id); idleH = null; } globe?.destroy(); globe = null; stopOrbit?.(); stopOrbit = null; } };
}
