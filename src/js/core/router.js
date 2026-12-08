import { t } from '../i18n/index.js';
// 해시 라우터 + 뷰 지연 로딩(code splitting). 뷰는 { mount(root, params) → { unmount() } } 계약을 따른다.

function compile(path) {
  const keys = [];
  const src = path.replace(/:[a-zA-Z]+/g, (m) => { keys.push(m.slice(1)); return '([^/]+)'; });
  return { re: new RegExp(`^${src}$`), keys };
}

export function createRouter({ outlet, routes, guard, onChange, defaultPath = '/nearby', beforeMount, skeleton }) {
  const table = routes.map((r) => ({ ...r, ...compile(r.path) }));
  let current = null;
  let token = 0;

  async function resolve() {
    const tk = ++token;
    const path = (location.hash.replace(/^#/, '') || defaultPath).split('?')[0];
    let route = null;
    let params = {};
    for (const r of table) {
      const m = r.re.exec(path);
      if (m) {
        route = r;
        params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
        break;
      }
    }
    if (!route) { location.replace(`#${defaultPath}`); return; }

    const redirect = guard?.(route);
    if (redirect && redirect !== path) { location.replace(`#${redirect}`); return; }

    current?.unmount?.();
    current = null;
    outlet.replaceChildren();
    outlet.setAttribute('aria-busy', 'true');

    let mod;
    try {
      mod = await route.load();
    } catch (e) {
      console.error('[router] view load failed', e);
      if (tk === token) outlet.textContent = t('router.fail');
      return;
    }
    if (tk !== token) return; // 로딩 중 다른 화면으로 이동함
    const wait = beforeMount?.(route); // v5.2.3: 뷰가 의존하는 동작이 아직 없으면(캐시 기반 즉시 부팅) 준비될 때까지 뼈대 화면을 보여 준다
    if (wait) { if (skeleton) outlet.replaceChildren(skeleton()); await wait; if (tk !== token) return; outlet.replaceChildren(); }
    const view = await mod.mount(outlet, params);
    if (tk !== token) { view?.unmount?.(); return; }
    current = view;
    outlet.removeAttribute('aria-busy');
    outlet.scrollTop = 0;
    onChange?.(route, params);
  }

  addEventListener('hashchange', resolve);
  return {
    start: resolve,
    refresh: resolve,
    go: (path) => { location.hash = `#${path}`; },
  };
}
