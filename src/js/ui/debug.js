// ?debug 로 접속하면 우하단에 성능 지표를 표시한다. (프로덕션 번들에 영향 없음: 지연 로딩)
import { h } from '../utils/dom.js';
import { store } from '../core/state.js';
import { actions } from '../core/actions.js';
import { VERSION } from '../config/version.js';

export function mountDebug() {
  const el = h('div', { class: 'debug', 'aria-hidden': 'true' });
  document.body.append(el);
  const tick = () => {
    const m = actions.getMetrics?.() ?? {};
    const heap = performance.memory ? `${(performance.memory.usedJSHeapSize / 1048576).toFixed(1)}MB` : 'n/a';
    const s = store.get();
    el.textContent = `v${VERSION} · heap ${heap} · dom ${document.getElementsByTagName('*').length} · nearby ${s.nearby.length} · query ${m.lastQueryMs ?? '-'}ms/${m.lastRows ?? '-'}rows (#${m.queries ?? 0})`;
  };
  tick();
  setInterval(tick, 2000);
}
