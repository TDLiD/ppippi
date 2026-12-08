// 로그인 전 / 프로필 생성 / 로딩 / 오류 화면 (phase 에 따라 분기). phase 가 바뀌면 라우터가 다시 마운트한다.
import { h } from '../../utils/dom.js';
import { store } from '../../core/state.js';
import { actions } from '../../core/actions.js';
import { createProfileForm } from '../components/profile-form.js';
import { t } from '../../i18n/index.js';
import { createGlobe } from '../components/globe.js';
import { PROMO_ART } from '../promo-art.js';
import { startOrbit } from '../components/promo-orbit.js';
import { validId, validEmail, passwordChecks } from '../../utils/validate.js';

export function mount(root) {
  const s = store.get();
  let globe = null;
  let stopOrbit = null;
  let slowTimer = 0;
  const wrap = h('section', { class: 'page welcome' });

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
    const globeFig = h('figure', { class: 'globe-fig', role: 'img', 'aria-label': t('wel.globeAlt') },
      h('div', { class: 'neon', 'aria-hidden': 'true' }, h('span', { text: "'70s" }), h('i', { text: '♥' }), h('span', { text: "'80s" })),
      h('figcaption', null, h('strong', { text: t('wel.globeTitle') }), h('small', { text: t('wel.globeSub') })));
    // 열 래퍼(.wl): 모바일/태블릿에서는 display: contents 로 사라지고 grid-area 로 배치, PC 에서는 3열(소개 | 지구본 | 로그인)
    wrap.append(h('div', { class: 'wl wl-a' }, heroBlock, features), panel, h('div', { class: 'wl wl-b' }, globeFig), promo);
    globe = createGlobe(globeFig);
    stopOrbit = startOrbit(promo.firstChild, [...ringEl.children]);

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
      const emMsg = msg(); setMsg(emMsg, '');
      const emCheck = h('button', { class: 'btn btn-soft btn-sm', type: 'button', id: 'su-email-check', text: t('auth.checkEmail') });
      emf.row.append(h('div', { class: 'inline-row' }, emCheck), emMsg);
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
        const r = await actions.checkId(v);
        idState = r === 'ok' ? 'ok' : '';
        setMsg(idMsg, { ok: t('auth.idOk'), taken: t('auth.idTaken'), bad: t('auth.idBad'), error: t('auth.idCheckFail') }[r], r === 'ok' ? 'ok' : 'error');
        return r === 'ok';
      }
      async function runEmailCheck() {
        const r = await actions.checkEmail(emf.input.value);
        emState = r === 'ok' || r === 'error' ? r : '';
        setMsg(emMsg, { ok: t('auth.emailOk'), taken: t('auth.emailTaken'), bad: t('auth.emailBad'), error: t('auth.emailCheckFail') }[r], r === 'ok' ? 'ok' : 'error');
        return r === 'ok' || r === 'error';
      }
      emCheck.addEventListener('click', runEmailCheck);
      emf.input.addEventListener('input', () => { emState = ''; setMsg(emMsg, ''); paintBtn(); });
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
        if (!emState && !(await runEmailCheck())) { btn.textContent = t('auth.submitSignup'); paintBtn(); return; } // 이메일도 가입 직전에 자동 확인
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
  // v4.1.0: 백엔드(Firebase SDK·로그인 상태) 준비 전에 화면부터 보여 주기 — 준비되는 순간 버튼을 켠다(화면은 다시 그리지 않음)
  const authPanel = wrap.querySelector('.auth-panel');
  let unsubEarly = null;
  if (authPanel && s.early) {
    authPanel.setAttribute('inert', ''); authPanel.dataset.wait = '1';
    unsubEarly = store.subscribe(['early'], () => { if (!store.get().early) { authPanel.removeAttribute('inert'); delete authPanel.dataset.wait; unsubEarly?.(); unsubEarly = null; } });
  }
  return { unmount() { clearTimeout(slowTimer); unsubEarly?.();  globe?.destroy(); globe = null; stopOrbit?.(); stopOrbit = null; } };
}
