// 로그인 전 / 프로필 생성 / 로딩 / 오류 화면 (phase 에 따라 분기). phase 가 바뀌면 라우터가 다시 마운트한다.
import { h } from '../../utils/dom.js';
import { store } from '../../core/state.js';
import { actions } from '../../core/actions.js';
import { createProfileForm } from '../components/profile-form.js';
import { t } from '../../i18n/index.js';
import { createGlobe } from '../components/globe.js';
import { validId, validEmail, passwordChecks } from '../../utils/validate.js';

// 레트로 소품(원본 벡터): LP 판 / 카세트 테이프
const VINYL_SVG = '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="vg" cx="35%" cy="30%"><stop offset="0" stop-color="#3a3556"/><stop offset="1" stop-color="#0b0918"/></radialGradient><linearGradient id="vl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe9a8"/><stop offset="0.5" stop-color="#ff8fb3"/><stop offset="1" stop-color="#ff3d7f"/></linearGradient></defs><circle cx="50" cy="50" r="48" fill="url(#vg)" stroke="#d8b25a" stroke-width="1"/><g fill="none" stroke="#fff" stroke-opacity=".12"><circle cx="50" cy="50" r="42"/><circle cx="50" cy="50" r="36"/><circle cx="50" cy="50" r="30"/><circle cx="50" cy="50" r="24"/></g><path d="M50 2a48 48 0 0 1 34 14L50 50z" fill="#fff" opacity=".07"/><circle cx="50" cy="50" r="15" fill="url(#vl)"/><circle cx="50" cy="50" r="2.4" fill="#0b0918"/></svg>';
const TAPE_SVG = '<svg viewBox="0 0 120 76" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="tg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a2550"/><stop offset="1" stop-color="#120e2b"/></linearGradient><linearGradient id="tl" x1="0" x2="1"><stop offset="0" stop-color="#ffe9a8"/><stop offset="1" stop-color="#ff8fb3"/></linearGradient></defs><rect x="2" y="2" width="116" height="72" rx="8" fill="url(#tg)" stroke="#d8b25a" stroke-width="1.4"/><rect x="12" y="9" width="96" height="30" rx="4" fill="url(#tl)"/><rect x="12" y="9" width="96" height="6" rx="3" fill="#fff" opacity=".35"/><path d="M22 28h40" stroke="#7a2548" stroke-width="2" stroke-linecap="round" opacity=".7"/><rect x="30" y="44" width="60" height="24" rx="12" fill="#0b0918" stroke="#d8b25a" stroke-opacity=".6"/><g class="reel"><circle cx="46" cy="56" r="8" fill="#e9e3ff" opacity=".9"/><circle cx="46" cy="56" r="3" fill="#0b0918"/></g><g class="reel"><circle cx="74" cy="56" r="8" fill="#e9e3ff" opacity=".9"/><circle cx="74" cy="56" r="3" fill="#0b0918"/></g></svg>';

export function mount(root) {
  const s = store.get();
  let globe = null;
  const wrap = h('section', { class: 'page welcome' });

  if (s.phase === 'boot') {
    wrap.append(h('div', { class: 'center' }, h('div', { class: 'spinner', 'aria-hidden': 'true' }), h('p', { class: 'muted', text: t('common.loading') })));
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
    const heroImg = h('figure', { class: 'hero-img' },
      h('img', { src: 'assets/img/ppippi-hero.webp', srcset: 'assets/img/ppippi-hero-720.webp 720w, assets/img/ppippi-hero.webp 1280w', sizes: '(min-width: 900px) 460px, 100vw', width: '1280', height: '853', alt: t('wel.imgAlt'), decoding: 'async', fetchpriority: 'high' }),
      h('span', { class: 'float-chip c1', 'aria-hidden': 'true', text: '📍 ' + t('wel.chip1') }),
      h('span', { class: 'float-chip c2', 'aria-hidden': 'true', text: '💬 ' + t('wel.chip2') }));
    const features = h('ul', { class: 'features' },
      h('li', null, h('span', { 'aria-hidden': 'true', text: '🔒' }), h('div', null, h('strong', { text: t('wel.f1t') }), h('small', { text: t('wel.f1d') }))),
      h('li', null, h('span', { 'aria-hidden': 'true', text: '👻' }), h('div', null, h('strong', { text: t('wel.f2t') }), h('small', { text: t('wel.f2d') }))),
      h('li', null, h('span', { 'aria-hidden': 'true', text: '🤝' }), h('div', null, h('strong', { text: t('wel.f3t') }), h('small', { text: t('wel.f3d') }))));
    const street = h('figure', { class: 'street-img' },
      h('img', { src: 'assets/img/ppippi-street.webp', width: '1200', height: '655', alt: t('wel.streetAlt'), loading: 'lazy', decoding: 'async' }),
      h('figcaption', { text: t('wel.streetCap') }));
    // 중앙: 회전하는 3D 지구본(나라마다 깜빡이는 핀) + 네온 간판 + 레트로 소품(LP 판, 카세트 — 직접 그린 SVG)
    const globeFig = h('figure', { class: 'globe-fig', role: 'img', 'aria-label': t('wel.globeAlt') },
      h('div', { class: 'neon', 'aria-hidden': 'true' }, h('span', { text: "'70s" }), h('i', { text: '♥' }), h('span', { text: "'80s" })),
      h('figcaption', null, h('strong', { text: t('wel.globeTitle') }), h('small', { text: t('wel.globeSub') })));
    for (const [cls, svg] of [['vinyl', VINYL_SVG], ['tape', TAPE_SVG]]) { const e = h('span', { class: 'prop ' + cls, 'aria-hidden': 'true' }); e.innerHTML = svg; globeFig.append(e); }
    // 열 래퍼(.wl): 모바일/태블릿에서는 display: contents 로 사라지고 grid-area 로 배치, PC 에서는 3열(소개 | 지구본 | 로그인)
    wrap.append(h('div', { class: 'wl wl-a' }, heroBlock, features, heroImg), panel, h('div', { class: 'wl wl-b' }, globeFig, street));
    globe = createGlobe(globeFig);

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
      const google = h('button', { class: 'btn btn-primary btn-block', type: 'button', disabled: true, text: t('wel.google'), onclick: () => actions.signInGoogle() });
      const guest = h('button', { class: 'btn btn-soft btn-block', type: 'button', disabled: true, text: t('wel.guest'), onclick: () => actions.signInGuest() });
      const loginBtn = h('button', { class: 'btn btn-outline', type: 'button', id: 'go-login', text: t('auth.login'), onclick: () => go('login') });
      const signupBtn = h('button', { class: 'btn btn-outline', type: 'button', id: 'go-signup', text: t('auth.signup'), disabled: true, onclick: () => go('signup', { agreed: true }) });
      agree.addEventListener('change', () => { google.disabled = guest.disabled = signupBtn.disabled = !agree.checked; }); // 로그인은 기존 계정이므로 동의 없이도 가능
      return [
        h('label', { class: 'check', for: 'agree' }, agree, h('span', { text: t('wel.agree') })),
        google, guest,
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
        const err = await actions.login(idf.input.value, pwf.input.value);
        if (err) { setMsg(m, err); btn.disabled = false; btn.textContent = t('auth.submitLogin'); } // 성공하면 phase 가 바뀌어 화면이 교체된다
      });
      return [h('h2', { text: t('auth.login') }), form, backBtn(go)];
    }

    function signup() {
      const emf = field('su-email', t('auth.email'), { type: 'email', autocomplete: 'email', autocapitalize: 'none', maxlength: 100, required: true });
      const idf = field('su-id', t('auth.id'), { type: 'text', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', maxlength: 20, required: true });
      const idMsg = msg(); setMsg(idMsg, '');
      const checkBtn = h('button', { class: 'btn btn-soft btn-sm', type: 'button', id: 'su-check', text: t('auth.checkId') });
      idf.row.append(h('div', { class: 'inline-row' }, checkBtn, h('small', { class: 'muted', text: t('auth.idRule') })), idMsg);
      const pwf = field('su-pw', t('auth.password'), { type: 'password', autocomplete: 'new-password', required: true });
      const rules = ['len', 'letter', 'upper', 'lower', 'special'].map((k) => h('li', { dataset: { rule: k }, text: t(`auth.pw.${k}`) }));
      const rulesEl = h('ul', { class: 'pw-rules', 'aria-label': t('auth.password') }, rules);
      pwf.row.append(rulesEl);
      const pw2 = field('su-pw2', t('auth.password2'), { type: 'password', autocomplete: 'new-password', required: true });
      const pw2Msg = msg(); setMsg(pw2Msg, ''); pw2.row.append(pw2Msg);
      const agree = h('input', { type: 'checkbox', id: 'su-agree', checked: Boolean(opts.agreed) });
      const m = msg(); setMsg(m, '');
      const btn = h('button', { class: 'btn btn-primary btn-block', type: 'submit', id: 'su-submit', text: t('auth.submitSignup') });
      let idState = ''; // '' | ok | taken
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
        const r = await actions.checkId(v);
        idState = r === 'ok' ? 'ok' : '';
        setMsg(idMsg, { ok: t('auth.idOk'), taken: t('auth.idTaken'), bad: t('auth.idBad'), error: t('auth.idCheckFail') }[r], r === 'ok' ? 'ok' : 'error');
        return r === 'ok';
      }
      checkBtn.addEventListener('click', runCheck);
      idf.input.addEventListener('input', () => { idState = ''; setMsg(idMsg, ''); paintBtn(); });
      for (const el of [emf.input, pwf.input, pw2.input, agree]) el.addEventListener('input', paintBtn);
      agree.addEventListener('change', paintBtn);
      paintBtn();
      const form = h('form', { class: 'form', novalidate: true }, emf.row, idf.row, pwf.row, pw2.row,
        h('label', { class: 'check', for: 'su-agree' }, agree, h('span', { text: t('wel.agree') })), m, btn);
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (btn.disabled) return;
        btn.disabled = true; btn.textContent = t('auth.working'); setMsg(m, '');
        if (idState !== 'ok' && !(await runCheck())) { btn.textContent = t('auth.submitSignup'); paintBtn(); return; } // 가입 직전에 중복 확인을 자동 수행
        const err = await actions.signUp({ email: emf.input.value, id: idf.input.value, password: pwf.input.value, agree: agree.checked });
        if (err) { setMsg(m, err); btn.textContent = t('auth.submitSignup'); paintBtn(); }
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
        const r = await actions.resetPassword(f.input.value);
        btn.textContent = t('auth.resetBtn'); btn.disabled = false;
        if (r.error) setMsg(m, r.error);
        else setMsg(m, t('auth.resetSent') + (r.demo ? ` ${t('auth.resetDemo')}` : ''), 'ok');
      });
      return [h('h2', { text: t('auth.resetTitle') }), form, h('button', { class: 'link-btn', type: 'button', text: t('auth.login'), onclick: () => go('login') })];
    }

    let opts = {};
    function go(mode, o = {}) {
      opts = o;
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
    } else go('home');
  }
  root.append(wrap);
  return { unmount() { globe?.destroy(); globe = null; } };
}
