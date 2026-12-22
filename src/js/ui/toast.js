import { h } from '../utils/dom.js';
import { t } from '../i18n/index.js';

/** type: info | ok | error. ms = 0 이면 사용자가 닫을 때까지 남는다(✕ 버튼, 메시지를 누르거나 Esc 로도 닫힘).
 *  v6.18.2: 길게 읽어야 하는 안내(소셜 로그인 안내 등)용. 일반 토스트는 예전처럼 잠깐 보였다가 사라진다. */
export function toast(message, type = 'info', ms = 2800) {
  const host = document.getElementById('toasts');
  if (!host) return;
  const sticky = !(ms > 0);
  let timer = 0;
  const close = () => { clearTimeout(timer); document.removeEventListener('keydown', onKey); el.classList.add('out'); setTimeout(() => el.remove(), 250); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const el = h('div', { class: `toast toast-${type}${sticky ? ' toast-sticky' : ''}`, role: sticky ? 'alert' : 'status' },
    h('span', { class: 'toast-msg', text: message }),
    sticky ? h('button', { class: 'toast-x', type: 'button', 'aria-label': t('common.close'), text: '✕', onclick: (e) => { e.stopPropagation(); close(); } }) : null);
  if (sticky) { el.addEventListener('click', close); document.addEventListener('keydown', onKey); }
  host.append(el);
  while (host.children.length > 3) host.firstElementChild.remove(); // 메모리/화면 폭주 방지
  if (!sticky) timer = setTimeout(close, ms);
}
