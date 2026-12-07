// 전화 인증 배지(✔). 인증한 사람의 이름 옆에 작게 표시한다.
import { h } from '../utils/dom.js';
import { t } from '../i18n/index.js';

export function verifiedEl(on) {
  const el = h('span', { class: 'vbadge', role: 'img', hidden: !on, title: t('phone.badge'), 'aria-label': t('phone.badge'), text: '✔' });
  return el;
}
export function setVerified(el, on) { el.hidden = !on; }
