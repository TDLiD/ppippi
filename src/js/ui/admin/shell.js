// 관리자 셸: 접이식 사이드바 · 상단바(경로/전역 검색/알림/테마/언어/프로필) · 섹션 라우팅. 권한 표시는 편의일 뿐, 실제 차단은 서버가 한다.
import { brandMark, adminAvatar } from './brand.js';
import { siteFooter } from '../footer.js';
import { h, T, toast, errText, skeleton, errorBox, num, safeAppend } from './ui.js';
import { LANG_LIST, curLang, switchLang } from './strings.js';
import { VERSION } from '../../config/version.js';

const ROLE = { moderator: 1, admin: 2, super: 3 };
// [id, icon, 최소 역할, 로더]
export const SECTIONS = [
  ['dashboard', '▦', 'moderator', () => import('./sections/dashboard.js')],
  ['members', '👥', 'moderator', () => import('./sections/members.js')],
  ['accounts', '🔑', 'admin', () => import('./sections/accounts.js')],
  ['locations', '📍', 'admin', () => import('./sections/locations.js')],
  ['social', '🤝', 'admin', () => import('./sections/social.js')],
  ['chats', '💬', 'admin', () => import('./sections/chats.js')],
  ['events', '🎉', 'moderator', () => import('./sections/events.js')],
  ['reports', '🚩', 'moderator', () => import('./sections/reports.js')],
  ['photos', '🖼', 'moderator', () => import('./sections/photos.js')],
  ['trust', '🏅', 'moderator', () => import('./sections/trust.js')],
  ['safety', '🛡', 'moderator', () => import('./sections/safety.js')],
  ['notifications', '🔔', 'admin', () => import('./sections/notifications.js')],
  ['analytics', '📈', 'admin', () => import('./sections/analytics.js')],
  ['visitors', '🌐', 'admin', () => import('./sections/visitors.js')],
  ['settings', '⚙', 'super', () => import('./sections/settings.js')],
  ['system', '🩺', 'admin', () => import('./sections/system.js')],
  ['news', '📰', 'admin', () => import('./sections/news.js')],
  ['audit', '📜', 'admin', () => import('./sections/audit.js')],
  ['admins', '👑', 'super', () => import('./sections/admins.js')],
];
export const parseHash = () => {
  const raw = location.hash.replace(/^#\/admin\/?/, ''); const [p, q = ''] = raw.split('?'); const [section = 'dashboard', ...rest] = p.split('/').filter(Boolean).map(decodeURIComponent);
  return { section, sub: rest[0] || '', query: Object.fromEntries(new URLSearchParams(q)) };
};
export const go = (path) => { location.hash = `#/admin/${path}`; };

export function mountShell(root, api, sess) {
  const role = sess.role; let who = { id: '', role };
  const allowed = SECTIONS.filter((s) => ROLE[role] >= ROLE[s[2]]);
  const side = h('nav', { class: 'ax-side', 'aria-label': T('shell.nav') });
  const main = safeAppend(h('main', { class: 'ax-main', id: 'ax-main', tabindex: '-1' })); // 섹션의 `조건 && 요소` 가 'false' 글자로 나오지 않게
  const crumbs = h('nav', { class: 'ax-crumbs', 'aria-label': 'breadcrumb' });
  const bell = h('button', { type: 'button', class: 'ax-icon-btn', 'aria-label': T('shell.notif'), 'aria-haspopup': 'true', text: '🔔' });
  const bellN = h('b', { class: 'ax-dot-n', hidden: true }); bell.append(bellN);
  const pop = h('div', { class: 'ax-pop', hidden: true, role: 'menu' });
  const search = h('input', { class: 'ax-input ax-gsearch', type: 'search', placeholder: T('shell.search'), 'aria-label': T('shell.search'), maxlength: 60, onkeydown: (e) => { if (e.key === 'Enter' && e.target.value.trim()) { go(`members?q=${encodeURIComponent(e.target.value.trim())}`); e.target.blur(); } } });
  const theme = h('button', { type: 'button', class: 'ax-icon-btn ax-hide-m', 'aria-label': T('shell.theme'), onclick: () => { const t = root.dataset.theme === 'light' ? 'dark' : 'light'; root.dataset.theme = t; try { localStorage.setItem('ppippi-admin-theme', t); } catch { /* 무시 */ } }, text: '☾' });
  const prof = h('button', { type: 'button', class: 'ax-profile', 'aria-haspopup': 'true' }, adminAvatar(), h('span', { class: 'ax-pn' }, h('strong', { text: sess.id || 'admin' }), h('small', { text: T(`role.${role}`) })));
  const pmenu = h('div', { class: 'ax-pop right', hidden: true, role: 'menu' },
    h('button', { type: 'button', role: 'menuitem', class: 'ax-m-only', onclick: () => { theme.click(); }, text: `☾ ${T('shell.theme')}` }),
    h('select', { class: 'ax-input ax-lang ax-m-only', 'aria-label': 'Language', onchange: (e) => switchLang(e.target.value) }, LANG_LIST.map(([c, l]) => h('option', { value: c, selected: c === curLang(), text: l }))),
    h('button', { type: 'button', role: 'menuitem', onclick: () => { api.signOut(); }, text: T('shell.logout') }));
  const lang = h('select', { class: 'ax-input ax-lang ax-hide-m', 'aria-label': 'Language', onchange: (e) => switchLang(e.target.value) }, LANG_LIST.map(([c, l]) => h('option', { value: c, selected: c === curLang(), text: l })));
  const burger = h('button', { type: 'button', class: 'ax-icon-btn ax-burger', 'aria-label': T('shell.menu'), 'aria-expanded': 'false', text: '☰', onclick: () => { const open = !shell.classList.contains('nav-open'); shell.classList.toggle('nav-open', open); burger.setAttribute('aria-expanded', String(open)); } });
  const collapse = h('button', { type: 'button', class: 'ax-icon-btn ax-collapse', 'aria-label': T('shell.collapse'), text: '«', onclick: () => { const c = shell.classList.toggle('collapsed'); try { localStorage.setItem('ppippi-admin-collapsed', c ? '1' : '0'); } catch { /* 무시 */ } } });
  const top = h('header', { class: 'ax-top' }, burger, crumbs, h('span', { class: 'sp' }), h('span', { class: 'ax-ver', title: `ppippi v${VERSION}`, text: `v${VERSION}` }), h('a', { class: 'ax-btn ax-toapp', href: '#/dashboard', title: T('shell.toApp'), 'aria-label': T('shell.toApp') }, h('span', { 'aria-hidden': 'true', text: '↩' }), h('span', { class: 'ax-toapp-t', text: ` ${T('shell.toApp')}` })), search, api.mode === 'demo' && h('span', { class: 'ax-badge warn', title: 'DEMO', text: 'DEMO' }), bell, theme, lang, prof, h('button', { type: 'button', class: 'ax-btn ax-logout', title: T('shell.logout'), 'aria-label': T('shell.logout'), onclick: () => { api.signOut(); } }, h('span', { 'aria-hidden': 'true', text: '⏻' }), h('span', { class: 'ax-logout-t', text: ` ${T('shell.logout')}` })));
  const shell = h('div', { class: 'ax-shell' }, h('div', { class: 'ax-scrim', onclick: () => shell.classList.remove('nav-open') }),
    h('aside', { class: 'ax-sidewrap' }, h('div', { class: 'ax-side-head' }, brandMark(), h('strong', { text: 'ADMIN' }), collapse), side, h('div', { class: 'ax-side-foot', text: `v${VERSION}` })),
    h('div', { class: 'ax-content' }, top, api.transport === 'browser' && h('p', { class: 'ax-direct', role: 'note', text: T('shell.direct') }), h('div', { class: 'ax-popbox' }, pop, pmenu), main, siteFooter({ admin: true })));
  try { root.dataset.theme = localStorage.getItem('ppippi-admin-theme') || 'dark'; if (localStorage.getItem('ppippi-admin-collapsed') === '1') shell.classList.add('collapsed'); } catch { root.dataset.theme = 'dark'; }
  root.replaceChildren(shell);
  // 팝오버 열기/닫기
  const toggle = (el, other) => { other.hidden = true; el.hidden = !el.hidden; };
  bell.addEventListener('click', (e) => { e.stopPropagation(); toggle(pop, pmenu); if (!pop.hidden) loadNotif(); });
  prof.addEventListener('click', (e) => { e.stopPropagation(); toggle(pmenu, pop); });
  const closeAll = () => { pop.hidden = true; pmenu.hidden = true; }; document.addEventListener('click', closeAll);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeAll(); });

  // 알림 센터: 처리할 일(실제 집계 값만)
  async function loadNotif() {
    pop.replaceChildren(skeleton(3));
    try {
      const d = await api.call('dashboard', { lite: true }); // 캐시된 집계만(재집계·추가 읽기 없음) const s = d.summary || {}; const sf = s.safety || {}; const m = s.members || {};
      const items = [['reports', T('notif.reports', { n: num(sf.reportsOpen) }), sf.reportsOpen], ['photos', T('notif.photos', { n: num(sf.photosPending) }), sf.photosPending], ['safety', T('notif.review', { n: num(m.review) }), m.review]].filter((x) => x[2] > 0);
      bellN.hidden = !items.length; bellN.textContent = String(items.reduce((a, x) => a + x[2], 0));
      pop.replaceChildren(h('div', { class: 'ax-pop-h', text: T('shell.notif') }), ...(items.length ? items.map(([to, label]) => h('button', { type: 'button', role: 'menuitem', onclick: () => { closeAll(); go(to); }, text: label })) : [h('p', { class: 'ax-muted pad', text: T('notif.none') })]));
    } catch (e) { pop.replaceChildren(errorBox(e)); }
  }

  function paintNav(cur) {
    side.replaceChildren(...allowed.map(([id, icon]) => h('a', { href: `#/admin/${id}`, class: id === cur ? 'on' : '', 'aria-current': id === cur ? 'page' : null, title: T(`nav.${id}`), onclick: () => shell.classList.remove('nav-open') }, h('span', { class: 'ic', 'aria-hidden': 'true', text: icon }), h('span', { class: 'lb', text: T(`nav.${id}`) }))));
  }
  let cleanup = null; let token = 0;
  async function render() {
    const { section, sub, query } = parseHash(); const tk = ++token;
    const def = SECTIONS.find((s) => s[0] === section);
    cleanup?.(); cleanup = null; main.replaceChildren(skeleton(6));
    if (!def) { go('dashboard'); return; }
    if (!allowed.includes(def)) { main.replaceChildren(errorBox(Object.assign(new Error('INSUFFICIENT_ROLE'), { code: 'permission-denied' }))); paintNav(section); return; }
    paintNav(section);
    crumbs.replaceChildren(...[h('a', { href: '#/admin/dashboard', text: 'PPIPPI' }), h('span', { text: '›' }), h('a', { href: `#/admin/${section}`, text: T(`nav.${section}`) }), sub && h('span', { text: '›' }), sub && h('span', { class: 'cur', text: sub.length > 14 ? `${sub.slice(0, 8)}…` : T(`sub.${sub}`) === `sub.${sub}` ? sub : T(`sub.${sub}`) })].filter(Boolean));
    document.title = `${T(`nav.${section}`)} · PPIPPI ADMIN`;
    try {
      const mod = await def[3](); if (tk !== token) return;
      main.replaceChildren(); cleanup = (await mod.mount({ api, role, who, go, T }, main, { sub, query })) || null;
      main.scrollTop = 0; main.focus({ preventScroll: true });
    } catch (e) { if (tk === token) { console.error('[admin]', e); main.replaceChildren(errorBox(e, render)); } }
  }
  addEventListener('hashchange', render);
  api.call('whoami', {}).then((w) => { who = w; prof.querySelector('strong').textContent = w.id || 'admin'; }).catch((e) => { toast(errText(e), 'error'); });
  render(); loadNotif();
  const iv = setInterval(loadNotif, 180000);
  // 무활동 30분이면 자동 로그아웃(자리를 비운 채 열려 있는 관리자 세션 방지). 2분 전에 안내한다.
  const IDLE = 30 * 60 * 1000; let last = Date.now(); let warned = false; const bump = () => { last = Date.now(); warned = false; }; const EVS = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
  EVS.forEach((ev) => addEventListener(ev, bump, { passive: true }));
  const idleIv = setInterval(() => { const d = Date.now() - last; if (d > IDLE) { toast(T('idle.out'), 'error'); api.signOut(); } else if (d > IDLE - 120000 && !warned) { warned = true; toast(T('idle.warn', { m: 2 }), 'info'); } }, 15000);
  return () => { clearInterval(iv); clearInterval(idleIv); EVS.forEach((ev) => removeEventListener(ev, bump)); removeEventListener('hashchange', render); document.removeEventListener('click', closeAll); cleanup?.(); };
}
