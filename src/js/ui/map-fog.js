// v6.24.0 안개 속에서 나타나는 지도: 짙은 안개로 시작해 지도 그림이 준비되면 가운데부터 걷히고, 가장자리에 옅은 안개가 남는다.
//  · 누르기를 막지 않는다(pointer-events: none) — 걷히는 중에도 지도를 바로 쓸 수 있다
//  · 지도 그림이 늦어도 MAX_WAIT_MS 뒤에는 걷는다
//  · 모션 줄이기·간단 모드·저사양(lite)에서는 만들지 않는다
import { h } from '../utils/dom.js';

export const MIN_SHOW_MS = 450; export const MAX_WAIT_MS = 1800; const FULL_MS = 3500; const AGAIN_MS = 2100;
const GLOWS = [[22, 64, 0], [36, 40, .35], [48, 58, .15], [57, 34, .6], [66, 62, .4], [78, 46, .1], [30, 78, .7]]; // [왼쪽 %, 위 %, 지연 초]

export const fogAllowed = () => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches && !document.documentElement.dataset.simple && !document.documentElement.classList.contains('lite');
/** 언제 걷을지: 지도 그림이 준비됐어도 최소 시간은 보여 주고, 준비가 늦으면 최대 시간에서 끊는다 */
export const openDelay = (elapsed, ready) => (ready ? Math.max(0, MIN_SHOW_MS - elapsed) : Math.max(0, MAX_WAIT_MS - elapsed));

export function createMapFog(mapEl) {
  if (!fogAllowed()) return { ready() {}, replay() {}, destroy() {} };
  const el = h('div', { class: 'map-fog', 'aria-hidden': 'true' }, h('i', { class: 'mf-veil' }), ...Array.from({ length: 5 }, () => h('i', { class: 'mf-puff' })), h('i', { class: 'mf-rim' }),
    ...GLOWS.map(([x, y, d]) => h('i', { class: 'mf-glow', style: `left:${x}%;top:${y}%;--d:${d}s` })));
  mapEl.append(el); // 지도 안쪽: 지도 그림·핀 위, 확대 단추·저작권 글씨 아래
  let born = Date.now(); let timer = 0; let opened = false;
  const open = () => { opened = true; el.classList.add('open'); clearTimeout(timer); timer = setTimeout(() => { el.classList.remove('open', 'again'); el.classList.add('done'); }, el.classList.contains('again') ? AGAIN_MS : FULL_MS); };
  const wait = (ready) => { clearTimeout(timer); timer = setTimeout(open, openDelay(Date.now() - born, ready)); };
  wait(false);
  return {
    /** 지도 그림이 다 떴다 */
    ready() { if (!opened) wait(true); },
    /** 지도 종류를 바꿀 때: 짧은 안개로 새 지도를 드러낸다 */
    replay() { clearTimeout(timer); opened = false; born = Date.now(); el.classList.remove('open', 'done'); el.classList.add('again'); wait(false); },
    destroy() { clearTimeout(timer); el.remove(); },
  };
}
