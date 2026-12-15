// 모든 화면 하단 푸터: 로고 + 회사 소개 + 저작권(왼쪽), WhatsApp 문의 아이콘 + QR(오른쪽). 회원 앱(스크롤 영역 맨 아래)과 관리자 센터가 함께 쓴다.
import { h } from '../utils/dom.js';
import { t } from '../i18n/index.js';
import { COMPANY, WHATSAPP_URL } from '../config/company.js';
import { VERSION, BUILD_DATE } from '../config/version.js';

export function siteFooter({ admin = false } = {}) {
  const y = new Date().getFullYear();
  return h('footer', { class: `site-footer${admin ? ' site-footer-admin' : ''}`, role: 'contentinfo' },
    h('div', { class: 'sf-in' },
      h('div', { class: 'sf-main' },
        h('div', { class: 'sf-brand' },
          h('img', { class: 'sf-pager', src: 'assets/img/hd-pager-40.webp', srcset: 'assets/img/hd-pager-40.webp 1x, assets/img/hd-pager-80.webp 2x', width: '40', height: '28', alt: '', decoding: 'async', loading: 'lazy' }),
          h('img', { class: 'sf-logo', src: 'assets/img/hd-word-44.webp', srcset: 'assets/img/hd-word-44.webp 1x, assets/img/hd-word-88.webp 2x', width: '53', height: '24', alt: '', decoding: 'async', loading: 'lazy' }),
          h('img', { class: 'sf-labs sf-name', src: 'assets/img/hd-labs-28.webp', srcset: 'assets/img/hd-labs-28.webp 1x, assets/img/hd-labs-56.webp 2x', width: '67', height: '14', alt: COMPANY.name, decoding: 'async', loading: 'lazy' })),
        h('p', { class: 'sf-about', text: t('footer.about', { name: COMPANY.name, service: COMPANY.service }) }),
        !admin && h('nav', { class: 'sf-links', 'aria-label': t('footer.links') }, h('a', { href: '#/safety', text: t('footer.safety') }), h('a', { href: '#/privacy', text: t('footer.privacy') }), h('a', { href: '#/terms', text: t('footer.terms') }), h('a', { href: '#/location-terms', text: t('footer.location') })),
        h('p', { class: 'sf-copy' }, h('span', { text: `© ${y} ${COMPANY.name}. All rights reserved.` }), h('span', { class: 'sf-ver', text: ` · v${VERSION}`, title: `v${VERSION} · build ${BUILD_DATE}` }))),
      h('div', { class: 'sf-contact' },
        h('a', { class: 'sf-wa', href: WHATSAPP_URL, target: '_blank', rel: 'noopener noreferrer', 'aria-label': t('footer.wa', { phone: COMPANY.whatsappLabel }), title: COMPANY.whatsappLabel },
          h('img', { src: 'assets/img/whatsapp-64.webp', srcset: 'assets/img/whatsapp-64.webp 1x, assets/img/whatsapp-128.webp 2x', width: '44', height: '44', alt: '', decoding: 'async', loading: 'lazy' })),
        h('img', { class: 'sf-qr', src: 'assets/img/whatsapp-qr.svg', width: '88', height: '88', alt: t('footer.waQr', { phone: COMPANY.whatsappLabel }), decoding: 'async', loading: 'lazy' }))));
}
