// 성별 표시(♂/♀) — 닉네임 우측에 작게. 값이 없으면 아무것도 표시하지 않는다.
import { h } from '../utils/dom.js';
import { t } from '../i18n/index.js';

export function genderEl(gd) {
  const el = h('span', { class: 'gender', 'aria-hidden': 'true' });
  setGender(el, gd);
  return el;
}
export function setGender(el, gd) {
  const ok = gd === 'm' || gd === 'f';
  el.hidden = !ok;
  el.className = `gender${ok ? ` gender-${gd}` : ''}`;
  el.textContent = ok ? (gd === 'm' ? '♂' : '♀') : '';
  el.title = ok ? t(`gender.${gd}`) : '';
  el.setAttribute('aria-label', ok ? t(`gender.${gd}`) : '');
  el.removeAttribute('aria-hidden');
}
