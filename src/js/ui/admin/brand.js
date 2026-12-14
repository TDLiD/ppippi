// 관리자 화면 로고: 앱과 같은 ppippi 로고 이미지. 이미지를 못 불러오거나 사이드바를 접으면 'P' 타일로 대신한다.
import { h } from '../../utils/dom.js';

export function brandMark() {
  const tile = h('div', { class: 'ax-logo', 'aria-hidden': 'true', text: 'P' });
  const img = h('img', { src: 'assets/img/logo-kr-48.webp', srcset: 'assets/img/logo-kr-48.webp 1x, assets/img/logo-kr-96.webp 2x, assets/img/logo-kr-144.webp 3x', width: '88', height: '26', alt: 'ppippi', decoding: 'async' });
  const el = h('span', { class: 'ax-brandmark' }, img, tile);
  img.addEventListener('error', () => el.classList.add('noimg'));
  return el;
}
