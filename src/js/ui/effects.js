// 3D 틸트(마우스 위치에 따라 카드가 입체적으로 기울고 빛이 반사됨) + 배경 스포트라이트.
// - 마우스 등 정밀 포인터에서만 동작(터치 기기·모션 줄이기 설정에서는 꺼짐).
// - 이벤트 위임 1세트로 처리해 뷰마다 코드를 넣을 필요가 없다. 대상: FX_SELECTOR.
// - 자동화 브라우저(navigator.webdriver)에서는 클릭 테스트를 방해하지 않도록 꺼진다(window.__ppippiFx = true 로 강제 켜기).
export const FX_SELECTOR = '.hero-img, .globe-fig, .street-img, .card.person, [data-tilt]';
const MAX_DEG = { big: 5, card: 3.2 };

export function initEffects() {
  const fine = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!fine || reduce) return () => {};
  if (navigator.webdriver && !window.__ppippiFx) return () => {};

  const root = document.documentElement;
  let cur = null, raf = 0, ev = null, spot = 0, sx = 0, sy = 0;

  const paint = () => {
    raf = 0;
    if (!cur || !ev) return;
    const r = cur.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const px = (ev.clientX - r.left) / r.width, py = (ev.clientY - r.top) / r.height;
    const max = cur.matches('.hero-img, .globe-fig, .street-img, .page-hero') ? MAX_DEG.big : MAX_DEG.card;
    cur.style.setProperty('--ry', `${((px - 0.5) * 2 * max).toFixed(2)}deg`);
    cur.style.setProperty('--rx', `${((0.5 - py) * 2 * max).toFixed(2)}deg`);
    cur.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
    cur.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
    cur.style.setProperty('--glare', '1');
  };
  const leave = (el) => {
    if (!el) return;
    el.dataset.fx = 'out';
    el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); el.style.setProperty('--glare', '0');
    setTimeout(() => { if (el.dataset.fx === 'out') { delete el.dataset.fx; el.style.removeProperty('--rx'); el.style.removeProperty('--ry'); } }, 550);
  };
  const onMove = (e) => {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    const el = e.target.closest?.(FX_SELECTOR) || null;
    if (el !== cur) { leave(cur); cur = el; if (cur) cur.dataset.fx = 'in'; }
    ev = e;
    if (cur && !raf) raf = requestAnimationFrame(paint);
    // 배경 스포트라이트(전체 화면 비율)
    sx = (e.clientX / innerWidth) * 100; sy = (e.clientY / innerHeight) * 100;
    if (!spot) spot = requestAnimationFrame(() => { spot = 0; root.style.setProperty('--px', `${sx.toFixed(1)}%`); root.style.setProperty('--py', `${sy.toFixed(1)}%`); });
  };
  const onLeaveDoc = () => { leave(cur); cur = null; };
  document.addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('pointerleave', onLeaveDoc);
  window.addEventListener('blur', onLeaveDoc);
  return () => { document.removeEventListener('pointermove', onMove); document.removeEventListener('pointerleave', onLeaveDoc); window.removeEventListener('blur', onLeaveDoc); };
}
