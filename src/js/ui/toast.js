import { h } from '../utils/dom.js';

/** type: info | ok | error */
export function toast(message, type = 'info', ms = 2800) {
  const host = document.getElementById('toasts');
  if (!host) return;
  const el = h('div', { class: `toast toast-${type}`, role: 'status', text: message });
  host.append(el);
  while (host.children.length > 3) host.firstElementChild.remove(); // 메모리/화면 폭주 방지
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 250);
  }, ms);
}
