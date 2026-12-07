// v3.9.0 탭 화면 상단 히어로 배너: 화면 성격에 맞는 애니메이션 아트(SVG/CSS) + 제목/설명.
// 장식은 모두 aria-hidden. 애니메이션은 CSS 에서만 돌며 prefers-reduced-motion 이면 멈춘다.
import { h } from '../../utils/dom.js';
import { t } from '../../i18n/index.js';

const NS = 'http://www.w3.org/2000/svg';
const svg = (inner, vb = '0 0 120 120') => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', vb); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false'); s.innerHTML = inner; return s; };

const ART = {
  nearby: () => svg('<circle class="r r1" cx="60" cy="60" r="16"/><circle class="r r2" cx="60" cy="60" r="31"/><circle class="r r3" cx="60" cy="60" r="46"/><path class="sweep" d="M60 60 L60 14 A46 46 0 0 1 100 37 Z"/><circle class="dot d1" cx="84" cy="38" r="4"/><circle class="dot d2" cx="38" cy="78" r="3.5"/><circle class="dot d3" cx="76" cy="84" r="3"/><circle cx="60" cy="60" r="4.5" class="me"/>'),
  map: () => svg('<path class="grid" d="M10 40 L110 30 M10 70 L110 62 M30 8 L38 112 M72 6 L80 114"/><path class="route" d="M22 92 C40 60 60 80 78 44 S98 30 100 26"/><g class="pin"><path d="M60 14c-12 0-21 9-21 21 0 16 21 38 21 38s21-22 21-38c0-12-9-21-21-21z"/><circle cx="60" cy="35" r="8"/></g><ellipse class="shadow" cx="60" cy="78" rx="14" ry="4"/>'),
  friends: () => svg('<circle class="orbit" cx="60" cy="60" r="38"/><circle class="orbit o2" cx="60" cy="60" r="24"/><g class="spin"><circle class="sat s1" cx="60" cy="22" r="7"/><circle class="sat s2" cx="93" cy="79" r="6"/><circle class="sat s3" cx="27" cy="79" r="6"/></g><path class="heart" d="M60 74s-16-9.5-16-21a9 9 0 0 1 16-5.5A9 9 0 0 1 76 53c0 11.5-16 21-16 21z"/>'),
  inbox: () => svg('<g class="env"><rect x="22" y="38" width="76" height="52" rx="9"/><path d="M24 42l36 27 36-27"/></g><g class="bub b1"><rect x="68" y="12" width="34" height="22" rx="9"/><circle cx="78" cy="23" r="2"/><circle cx="85" cy="23" r="2"/><circle cx="92" cy="23" r="2"/></g><g class="bub b2"><rect x="12" y="14" width="26" height="18" rx="8"/></g>'),
  profile: () => svg('<circle class="ring" cx="60" cy="60" r="44"/><circle class="ring2" cx="60" cy="60" r="36"/><circle class="face" cx="60" cy="48" r="14"/><path class="face" d="M32 94c4-18 16-26 28-26s24 8 28 26z"/><path class="star" d="M96 20l2.6 6.4 6.4 2.6-6.4 2.6L96 38l-2.6-6.4L87 29l6.4-2.6z"/>'),
};

export function pageHero(kind) {
  const art = h('div', { class: 'ph-art', 'aria-hidden': 'true' }); art.append(ART[kind]());
  return h('header', { class: `page-hero tone-${kind}`, 'data-tilt': '' },
    h('div', { class: 'ph-text' }, h('h1', { class: 'ph-title', text: t(`hero.${kind}.t`) }), h('p', { class: 'ph-sub', text: t(`hero.${kind}.s`) })),
    art, h('span', { class: 'ph-shine', 'aria-hidden': 'true' }));
}
