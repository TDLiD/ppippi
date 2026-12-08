// 관리자 센터 진입점: 일반 회원 앱과 완전히 분리된 화면. 인증 상태 → 로그인 / 비밀번호 변경 / 셸.
import { VERSION } from '../../config/version.js';
import { createApi } from './api.js';
import { h, T } from './ui.js';
import { mountLogin } from './login.js';
import { mountShell } from './shell.js';

export async function bootAdmin() {
  document.documentElement.dataset.admin = '1';
  document.title = `PPIPPI ADMIN v${VERSION}`;
  for (const [n, c] of [['robots', 'noindex,nofollow'], ['referrer', 'no-referrer']]) { const m = document.createElement('meta'); m.name = n; m.content = c; document.head.append(m); }
  const css = h('link', { rel: 'stylesheet', href: `src/css/admin.css?v=${VERSION}` }); document.head.append(css);
  await new Promise((r) => { css.onload = r; css.onerror = r; setTimeout(r, 2500); });
  document.getElementById('app')?.setAttribute('hidden', ''); document.getElementById('toasts')?.setAttribute('hidden', '');
  const root = h('div', { id: 'ax-root', class: 'ax-root' }, h('div', { class: 'ax-splash' }, h('div', { class: 'ax-spin' }), h('p', { text: 'PPIPPI ADMIN' })));
  document.body.append(root); document.body.classList.add('ax-body');
  // 일반 회원 앱으로 나가는 주소로 바뀌면 전체를 다시 불러온다(상태가 섞이지 않게)
  addEventListener('hashchange', () => { if (!/^#\/admin(-login)?(\/|$|\?)/.test(location.hash)) location.reload(); });

  let api; try { api = await createApi(); } catch (e) { console.error(e); root.replaceChildren(h('div', { class: 'ax-splash' }, h('p', { text: T('boot.fail') }))); return; }
  let cleanup = null; let view = ''; let lastSess;
  const show = (kind, fn) => { if (view === kind) return false; cleanup?.(); cleanup = null; root.replaceChildren(); view = kind; cleanup = fn(); return true; };
  function route(sess) {
    lastSess = sess;
    if (sess === undefined) return;
    const onLogin = /^#\/admin-login/.test(location.hash);
    if (!sess || sess.denied) {
      if (!onLogin) location.replace('#/admin-login');
      show('login', () => mountLogin(root, api, { denied: !!sess?.denied, onDenied: () => api.signOut() })); return;
    }
    if (sess.mustChange) { show('change', () => mountLogin(root, api, { step: 'change' })); return; }
    if (onLogin) location.replace('#/admin');
    show('shell', () => mountShell(root, api, sess));
  }
  api.onSession(route);
  addEventListener('hashchange', () => { if (lastSess !== undefined) { if ((!lastSess || lastSess.denied) && /^#\/admin(?!-login)/.test(location.hash)) location.replace('#/admin-login'); else if (lastSess && !lastSess.mustChange && /^#\/admin-login/.test(location.hash)) location.replace('#/admin'); } });
  if (!/^#\/admin/.test(location.hash)) location.replace('#/admin');
}
