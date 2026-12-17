import { t } from '../i18n/index.js';
// 해시 라우터 + 뷰 지연 로딩(code splitting). 뷰는 { mount(root, params) → { unmount() } } 계약을 따른다.

function compile(path) {
  const keys = [];
  const src = path.replace(/:[a-zA-Z]+/g, (m) => { keys.push(m.slice(1)); return '([^/]+)'; });
  return { re: new RegExp(`^${src}$`), keys };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** v6.14.6: 배포로 파일 이름이 바뀐 뒤 옛 화면이 새 조각을 못 찾는 경우(404) 한 번만 새로 고쳐 새 버전을 받는다(1분에 1번까지 — 무한 반복 방지) */
function reloadOnce() {
  try {
    const k = 'ppippi.chunkReload'; const last = Number(sessionStorage.getItem(k) || 0);
    if (navigator.onLine === false || Date.now() - last < 60000) return false;
    sessionStorage.setItem(k, String(Date.now())); location.reload(); return true;
  } catch { return false; }
}

export function createRouter({ outlet, routes, guard, onChange, defaultPath = '/nearby', beforeMount, skeleton }) {
  const table = routes.map((r) => ({ ...r, ...compile(r.path) }));
  let current = null;
  let token = 0;
  let failed = false;
  /** 실패 화면: 안내 + 새로고침 단추. 인터넷이 돌아오면 저절로 다시 시도한다 */
  function showFail(tk) {
    if (tk !== token) return;
    failed = true;
    const box = document.createElement('div'); box.className = 'router-fail'; box.setAttribute('role', 'alert');
    const msg = document.createElement('p'); msg.textContent = t('router.fail');
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'btn btn-primary'; btn.id = 'router-reload'; btn.textContent = t('upd.reload'); btn.onclick = () => location.reload();
    box.append(msg, btn); outlet.replaceChildren(box); outlet.removeAttribute('aria-busy');
  }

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

    failed = false;
    let mod;
    try {
      try { mod = await route.load(); } catch (e1) { await sleep(500); if (tk !== token) return; mod = await route.load(); } // 불안정한 망: 한 번 더
    } catch (e) {
      console.error('[router] view load failed', e);
      if (tk !== token) return;
      if (reloadOnce()) return; // 새 배포로 파일 이름이 바뀐 경우가 가장 흔함 → 새 버전을 받아 온다
      showFail(tk);
      return;
    }
    if (tk !== token) return; // 로딩 중 다른 화면으로 이동함
    const wait = beforeMount?.(route); // v5.2.3: 뷰가 의존하는 동작이 아직 없으면(캐시 기반 즉시 부팅) 준비될 때까지 뼈대 화면을 보여 준다
    if (wait) { // v6.14.8: 준비를 20초 넘게 못 하면(망·인증 지연) 뼈대 화면에서 영원히 기다리지 않고 안내 + 새로고침 단추
      if (skeleton) outlet.replaceChildren(skeleton());
      const ok = await Promise.race([wait.then(() => true), sleep(20000).then(() => false)]);
      if (tk !== token) return;
      if (!ok) { showFail(tk); return; }
      outlet.replaceChildren();
    }
    let view;
    try { view = await mod.mount(outlet, params); } catch (e) { // v6.14.6: 화면을 그리다 오류가 나도 빈 화면으로 멈추지 않고 안내
      console.error('[router] view mount failed', e);
      if (tk === token) { outlet.replaceChildren(); showFail(tk); }
      return;
    }
    if (tk !== token) { view?.unmount?.(); return; }
    current = view;
    outlet.removeAttribute('aria-busy');
    outlet.scrollTop = 0;
    onChange?.(route, params);
  }

  addEventListener('hashchange', resolve);
  addEventListener('online', () => { if (failed) resolve(); }); // 인터넷이 돌아오면 실패 화면을 저절로 다시 불러온다
  return {
    start: resolve,
    refresh: resolve,
    go: (path) => { location.hash = `#${path}`; },
  };
}
