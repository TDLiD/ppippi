// 전화 인증 배지(✔). 인증한 사람의 이름 옆에 표시한다. label=true 이면 '✔ 인증' 글자까지 보여 한눈에 알아보게 한다(v5.8.0).
import { h } from '../utils/dom.js';
import { t } from '../i18n/index.js';

export function verifiedEl(on, { label = false } = {}) {
  const el = h('span', { class: `vbadge${label ? ' vbadge-label' : ''}`, role: 'img', hidden: !on, title: t('phone.badge'), 'aria-label': t('phone.badge'), text: label ? `✔ ${t('phone.badgeShort')}` : '✔' });
  return el;
}
export function setVerified(el, on) { el.hidden = !on; }
