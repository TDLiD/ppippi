// 이메일 인증 안내 띠(v6.12.0): 이메일로 가입했지만 아직 인증하지 않은 회원에게만 보인다. [메일 다시 보내기] [인증했어요]
// 인증 전에도 앱은 그대로 쓸 수 있다(기능 제한 없음). 인증 상태는 서버(Firebase Auth)가 정하고, 여기서는 읽기만 한다.
import { h } from '../../utils/dom.js';
import { store } from '../../core/state.js';
import { actions } from '../../core/actions.js';
import { t } from '../../i18n/index.js';
import { toast } from '../toast.js';

export function createVerifyBanner() {
  const el = h('section', { class: 'panel verify-banner', id: 'verify-banner', role: 'status', hidden: true });
  let wait = 0; let timer = 0; let busy = false; let noteText = '';
  const need = (s) => Boolean(s.user && !s.user.anonymous && s.user.email && s.user.emailVerified === false);
  function paint(s) {
    el.hidden = !need(s);
    if (el.hidden) return;
    const msg = h('p', { class: 'vb-msg', text: t('ver.banner', { email: s.user.email }) });
    const note = h('p', { class: 'vb-note small muted', id: 'vb-note', role: 'status', 'aria-live': 'polite', text: noteText });
    const resend = h('button', { class: 'btn btn-soft btn-sm', type: 'button', id: 'vb-resend', text: wait > 0 ? t('ver.wait', { s: wait }) : t('ver.resend'), disabled: wait > 0 || busy });
    const check = h('button', { class: 'btn btn-primary btn-sm', type: 'button', id: 'vb-check', text: t('ver.check'), disabled: busy });
    resend.addEventListener('click', async () => {
      if (wait > 0 || busy) return; busy = true; paint(store.get());
      noteText = ''; const ok = await actions.resendVerification(); busy = false;
      if (ok) { wait = 60; clearInterval(timer); timer = setInterval(() => { wait -= 1; if (wait <= 0) { wait = 0; clearInterval(timer); } paint(store.get()); }, 1000); }
      paint(store.get());
    });
    check.addEventListener('click', async () => {
      if (busy) return; busy = true; paint(store.get());
      const ok = await actions.refreshVerified(); busy = false;
      if (ok) { toast(t('ver.done'), 'ok'); paint(store.get()); return; }
      noteText = t('ver.notYet'); paint(store.get());
    });
    el.replaceChildren(h('span', { class: 'vb-ico', 'aria-hidden': 'true', text: '✉️' }), h('div', { class: 'vb-body' }, msg, h('div', { class: 'vb-actions' }, resend, check), note));
  }
  paint(store.get());
  const un = store.subscribe(['user'], () => { if (!busy) paint(store.get()); });
  return { el, destroy() { un(); clearInterval(timer); } };
}
