// 게스트 → 회원가입 유도 (v4.0.0): 게스트(익명)는 탭을 둘러볼 수 있지만 메시지·대화·인사·친구요청·통화는 가입 후 가능.
// 제한된 기능을 누르면(store.guestGate) 이 시트가 열리고, 같은 계정(uid)에 이메일을 연결해 프로필·친구가 그대로 이어진다.
import { h } from '../utils/dom.js';
import { store } from '../core/state.js';
import { actions } from '../core/actions.js';
import { t } from '../i18n/index.js';
import { toast } from './toast.js';

let dlg = null;
export function initGuestGate() {
  store.subscribe(['guestGate'], () => { const g = store.get().guestGate; if (g && !dlg) open(g.why); });
}
function open(why) {
  const msg = h('p', { class: 'form-msg muted', role: 'alert' });
  const mk = (id, label, attrs) => { const input = h('input', { class: 'input', id, ...attrs }); return { input, row: h('div', { class: 'field' }, h('label', { for: id, text: label }), input) }; };
  const em = mk('gg-email', t('auth.email'), { type: 'email', autocomplete: 'email', autocapitalize: 'none' });
  const id = mk('gg-id', t('auth.id'), { type: 'text', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false' });
  const pw = mk('gg-pw', t('auth.password'), { type: 'password', autocomplete: 'new-password' });
  const agree = h('input', { type: 'checkbox', id: 'gg-agree' });
  const submit = h('button', { class: 'btn btn-primary btn-block', type: 'submit', dataset: { act: 'gg-submit' }, text: t('gg.submit') });
  const later = h('button', { class: 'btn btn-plain btn-block', type: 'button', dataset: { act: 'gg-later' }, text: t('gg.later') });
  const form = h('form', { class: 'form', novalidate: true }, em.row, id.row, pw.row,
    h('label', { class: 'check', for: 'gg-agree' }, agree, h('span', { text: t('wel.agree') })), msg, submit, later);
  dlg = h('dialog', { class: 'sheet', id: 'guest-gate' }, h('div', { class: 'sheet-body' },
    h('h3', { class: 'sheet-title', text: `🔒 ${t('gg.title')}` }),
    h('p', { class: 'sheet-msg', text: t(`gg.why.${['chat', 'wave', 'call', 'friend'].includes(why) ? why : 'chat'}`) }),
    h('p', { class: 'muted small', text: t('gg.keep') }), form));
  const close = () => { dlg?.close(); };
  later.addEventListener('click', close);
  dlg.addEventListener('close', () => { dlg.remove(); dlg = null; store.set({ guestGate: null }); });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); if (submit.disabled) return;
    submit.disabled = true; submit.textContent = t('auth.working'); msg.textContent = '';
    const er = await actions.checkEmail(em.input.value);
    if (er === 'taken' || er === 'bad') { msg.textContent = t(er === 'taken' ? 'auth.emailTaken' : 'auth.emailBad'); submit.disabled = false; submit.textContent = t('gg.submit'); return; }
    const r = await actions.checkId(id.input.value);
    const err = r === 'ok' ? await actions.signUp({ email: em.input.value, id: id.input.value, password: pw.input.value, agree: agree.checked })
      : t({ taken: 'auth.idTaken', bad: 'auth.idBad' }[r] || 'auth.idCheckFail');
    if (err) { msg.textContent = err; submit.disabled = false; submit.textContent = t('gg.submit'); return; }
    close(); toast(t('gg.go'), 'ok');
  });
  document.body.append(dlg); dlg.showModal(); em.input.focus();
}
