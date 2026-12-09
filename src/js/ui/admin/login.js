// 관리자 로그인 · 비밀번호 복구 · 최초 로그인 시 비밀번호 변경(강제). 계정 존재 여부를 구분하는 문구를 쓰지 않는다.
import { siteFooter } from '../footer.js';
import { h, T, toast, errText } from './ui.js';
import { LANG_LIST, curLang, switchLang } from './strings.js';
import { VERSION } from '../../config/version.js';

const policy = (p, loginId = '') => ({ len: p.length >= 12, lower: /[a-z]/.test(p), upper: /[A-Z]/.test(p), digit: /\d/.test(p), sym: /[^A-Za-z0-9]/.test(p), common: !/admin|ppippi|password|1234/i.test(p) && !(loginId && p.toLowerCase().includes(loginId)) });

export function mountLogin(root, api, { step = 'login', denied = false, onDenied } = {}) {
  let panel = step; // login | recover | change
  const box = h('div', { class: 'ax-login-card' });
  const lang = h('select', { class: 'ax-input ax-lang', 'aria-label': 'Language', onchange: (e) => switchLang(e.target.value) }, LANG_LIST.map(([c, l]) => h('option', { value: c, selected: c === curLang(), text: l })));
  const wrap = h('main', { class: 'ax-login' }, h('div', { class: 'ax-login-bg', 'aria-hidden': 'true' }), box, siteFooter({ admin: true }), h('div', { class: 'ax-login-foot' }, lang, h('span', { text: `PPIPPI ADMIN v${VERSION}` })));
  root.replaceChildren(wrap);
  const brand = () => h('div', { class: 'ax-brand' }, h('div', { class: 'ax-logo', 'aria-hidden': 'true', text: 'P' }), h('div', null, h('h1', { text: 'PPIPPI ADMIN' }), h('p', { class: 'ax-muted', text: T('login.sub') })), api.mode === 'demo' && h('span', { class: 'ax-badge warn', text: 'DEMO' }));
  let busy = false;
  const direct = api.transport === 'browser'; // 서버 없는 브라우저 직접 모드: ID 대신 관리자 이메일로 로그인
  const idLabel = () => T(direct ? 'login.email' : 'login.id');
  const idAttrs = () => (direct ? { type: 'email', maxlength: 120, inputmode: 'email' } : { maxlength: 20 });

  function login() {
    const id = h('input', { class: 'ax-input', name: 'username', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', required: true, 'aria-label': idLabel(), ...idAttrs() });
    const pw = h('input', { class: 'ax-input', name: 'password', type: 'password', autocomplete: 'current-password', required: true, 'aria-label': T('login.pw'), maxlength: 200 });
    const eye = h('button', { type: 'button', class: 'ax-eye', 'aria-label': T('login.show'), 'aria-pressed': 'false', onclick: () => { const on = pw.type === 'password'; pw.type = on ? 'text' : 'password'; eye.setAttribute('aria-pressed', String(on)); eye.textContent = on ? '🙈' : '👁'; }, text: '👁' });
    const err = h('p', { class: 'ax-form-err', role: 'alert', hidden: !denied, text: denied ? T('login.denied') : '' });
    const go = h('button', { type: 'submit', class: 'ax-btn primary block', text: T('login.submit') });
    const form = h('form', { class: 'ax-form', novalidate: true, onsubmit: async (e) => {
      e.preventDefault(); if (busy) return; if (!id.value.trim() || !pw.value) { err.hidden = false; err.textContent = T('login.need'); return; }
      busy = true; go.disabled = true; go.textContent = T('common.loading'); err.hidden = true;
      try { await api.signIn(id.value.trim().toLowerCase(), pw.value); pw.value = ''; }
      catch (ex) { err.hidden = false; err.textContent = errText(ex); pw.value = ''; pw.focus(); }
      finally { busy = false; go.disabled = false; go.textContent = T('login.submit'); }
    } }, h('label', { class: 'ax-label' }, idLabel(), id), h('label', { class: 'ax-label' }, T('login.pw'), h('span', { class: 'ax-pwrow' }, pw, eye)), err, go,
    h('button', { type: 'button', class: 'ax-link', onclick: () => { panel = 'recover'; paint(); }, text: T('login.forgot') }));
    box.replaceChildren(...[brand(), form, api.mode === 'demo' && h('p', { class: 'ax-hint', text: `DEMO — ${api._demoHint}` }), h('p', { class: 'ax-fine', text: T('login.fine') })].filter(Boolean));
    if (denied) onDenied?.();
    id.focus();
  }
  function recover() {
    const id = h('input', { class: 'ax-input', autocomplete: 'username', autocapitalize: 'none', 'aria-label': idLabel(), ...idAttrs() });
    const msg = h('p', { class: 'ax-ok', role: 'status', hidden: true, text: T('login.recoverDone') });
    box.replaceChildren(brand(), h('h2', { class: 'ax-h2', text: T('login.forgot') }), h('p', { class: 'ax-muted', text: T('login.recoverNote') }),
      h('form', { class: 'ax-form', onsubmit: async (e) => { e.preventDefault(); if (!id.value.trim()) return; await api.recover(id.value.trim().toLowerCase()); msg.hidden = false; } },
        h('label', { class: 'ax-label' }, idLabel(), id), msg, h('button', { type: 'submit', class: 'ax-btn primary block', text: T('login.recoverSend') })),
      h('button', { type: 'button', class: 'ax-link', onclick: () => { panel = 'login'; paint(); }, text: `← ${T('login.back')}` }));
    id.focus();
  }
  function change() {
    if (direct) { // 브라우저 모드: mustChange 클레임은 Admin SDK 로만 해제할 수 있다 → PC 스크립트 안내
      box.replaceChildren(brand(), h('h2', { class: 'ax-h2', text: T('chpw.title') }), h('p', { class: 'ax-muted', text: T('chpw.pcNote') }), h('pre', { class: 'ax-code', text: 'cd functions\nnpm run set-admin-password' }),
        h('button', { type: 'button', class: 'ax-btn block', onclick: () => api.signOut(), text: T('shell.logout') })); return;
    }
    const a = h('input', { class: 'ax-input', type: 'password', autocomplete: 'new-password', maxlength: 200, 'aria-label': T('chpw.new') });
    const b = h('input', { class: 'ax-input', type: 'password', autocomplete: 'new-password', maxlength: 200, 'aria-label': T('chpw.confirm') });
    const list = h('ul', { class: 'ax-rules' }); const err = h('p', { class: 'ax-form-err', role: 'alert', hidden: true });
    const items = [['len', T('chpw.len')], ['lower', T('chpw.lower')], ['upper', T('chpw.upper')], ['digit', T('chpw.digit')], ['sym', T('chpw.sym')], ['common', T('chpw.common')]];
    const go = h('button', { type: 'submit', class: 'ax-btn primary block', disabled: true, text: T('chpw.submit') });
    const sync = () => { const p = policy(a.value); list.replaceChildren(...items.map(([k, l]) => h('li', { class: p[k] ? 'ok' : '', text: `${p[k] ? '✓' : '○'} ${l}` }))); go.disabled = !(Object.values(p).every(Boolean) && a.value === b.value); };
    a.addEventListener('input', sync); b.addEventListener('input', sync); sync();
    box.replaceChildren(brand(), h('h2', { class: 'ax-h2', text: T('chpw.title') }), h('p', { class: 'ax-muted', text: T('chpw.note') }),
      h('form', { class: 'ax-form', onsubmit: async (e) => { e.preventDefault(); if (busy || go.disabled) return; busy = true; go.disabled = true; err.hidden = true;
        try { await api.changePassword(a.value); toast(T('chpw.done'), 'ok'); } catch (ex) { err.hidden = false; err.textContent = errText(ex); } finally { busy = false; sync(); } } },
        h('label', { class: 'ax-label' }, T('chpw.new'), a), h('label', { class: 'ax-label' }, T('chpw.confirm'), b), list, err, go),
      h('button', { type: 'button', class: 'ax-link', onclick: () => api.signOut(), text: T('shell.logout') }));
    a.focus();
  }
  const paint = () => ({ login, recover, change }[panel] || login)();
  paint();
  return () => {};
}
