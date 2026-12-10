// 정책 문서 화면: #/privacy · #/terms · #/location-terms (로그인 없이 열람 가능)
import { h } from '../../utils/dom.js';
import { t, getLang } from '../../i18n/index.js';
import { legalDoc, LEGAL_UPDATED } from '../../config/legal.js';

const KIND = { privacy: 'privacy', terms: 'terms', 'location-terms': 'location' };

export function mount(root, ctx = {}) {
  const hash = location.hash.replace(/^#\//, '').split(/[?/]/)[0];
  const kind = KIND[hash] ?? 'privacy';
  const doc = legalDoc(kind, getLang());
  const nav = h('nav', { class: 'legal-tabs', 'aria-label': t('legal.title') },
    ['privacy', 'terms', 'location-terms'].map((p) => h('a', { class: 'chip', href: `#/${p}`, 'aria-current': p === hash ? 'page' : null, text: t(`footer.${p === 'location-terms' ? 'location' : p}`) })));
  root.append(h('section', { class: 'page page-legal' },
    h('h1', { text: doc.title }),
    h('p', { class: 'muted small', text: t('legal.updated', { d: LEGAL_UPDATED }) }),
    nav,
    ...doc.sections.map(([head, paras]) => h('article', { class: 'legal-sec' }, h('h2', { text: head }), ...paras.map((p) => h('p', { text: p })))),
    h('p', { class: 'muted small legal-note', text: t('legal.note') }),
  ));
  return { unmount() {} };
}
