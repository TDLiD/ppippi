// 가입 완료 안내(v6.12.0): 가입 직후 한 번 보여 준다 — 인증 메일을 보냈다는 것과 다음 단계(프로필 만들기)를 알려 준다.
// 가입이 끝나면 화면이 바로 프로필 만들기로 넘어가므로, 안내는 document.body 에 붙는 <dialog> 라서 화면 전환에도 남는다.
import { h } from '../utils/dom.js';
import { t } from '../i18n/index.js';

export function openSignupDone(email) {
  document.querySelector('dialog.signup-done')?.remove();
  const dlg = h('dialog', { class: 'sheet signup-done', id: 'signup-done', 'aria-labelledby': 'sd-title' },
    h('div', { class: 'sheet-body' },
      h('h3', { class: 'sheet-title', id: 'sd-title', text: t('done.title') }),
      h('p', { class: 'sheet-msg', id: 'sd-verify', text: t('done.verify', { email }) }),
      h('p', { class: 'sheet-msg', text: t('done.next') }),
      h('div', { class: 'sheet-actions' }, h('button', { class: 'btn btn-primary btn-block', type: 'button', id: 'sd-go', text: t('done.go'), onclick: () => dlg.close() }))));
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  try { dlg.showModal(); } catch { dlg.setAttribute('open', ''); }
  return dlg;
}
