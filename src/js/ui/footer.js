// 모든 화면 하단 푸터: 회사 소개 + 저작권 표기. 회원 앱(스크롤 영역 맨 아래)과 관리자 센터가 함께 쓴다.
import { h } from '../utils/dom.js';
import { t } from '../i18n/index.js';
import { COMPANY } from '../config/company.js';
import { VERSION } from '../config/version.js';

export function siteFooter({ admin = false } = {}) {
  const y = new Date().getFullYear();
  return h('footer', { class: `site-footer${admin ? ' site-footer-admin' : ''}`, role: 'contentinfo' },
    h('div', { class: 'sf-in' },
      h('strong', { class: 'sf-name', text: COMPANY.name }),
      h('p', { class: 'sf-about', text: t('footer.about', { name: COMPANY.name, service: COMPANY.service }) }),
      !admin && h('nav', { class: 'sf-links', 'aria-label': t('footer.links') }, h('a', { href: '#/safety', text: t('footer.safety') })),
      h('p', { class: 'sf-copy' }, h('span', { text: `© ${y} ${COMPANY.name}. All rights reserved.` }), h('span', { class: 'sf-ver', text: ` · v${VERSION}` }))));
}
