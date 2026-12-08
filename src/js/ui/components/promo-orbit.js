// 홍보 카드 궤도 회전 (v3.24.0): 카드들이 타원 궤도를 따라 지구본처럼 천천히 돈다.
// 앞쪽 카드는 크고 선명하게, 뒤쪽 카드는 작고 어둡게(원근). 마우스를 올리면 멈추고, 끌면 직접 돌릴 수 있다.
// 모션 줄이기 설정이면 돌리지 않고 CSS 의 가로 스크롤 목록으로 보여 준다.

/** 순수 계산: 각도 a(라디안) → 카드 배치. 단위 테스트 대상 */
export function orbitPose(a, rx, ry) {
  const depth = Math.cos(a);               // 1 = 정면, -1 = 뒷면
  const k = (depth + 1) / 2;               // 0..1
  return { x: Math.sin(a) * rx, y: depth * ry, scale: 0.6 + 0.4 * k, opacity: 0.38 + 0.62 * k, z: Math.round(k * 100), bright: 0.55 + 0.45 * k };
}

export function startOrbit(stage, cards, { speed = 0.085 } = {}) { // speed: 초당 라디안(≈74초에 한 바퀴)
  const reduce = (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) || document.documentElement.classList.contains('lite'); // lite: 저사양/느린 망
  const n = cards.length; let theta = 0; let last = 0; let raf = 0; let paused = false; let drag = null; let alive = true;
  const paint = () => {
    const w = stage.clientWidth; const rx = Math.max(60, w * 0.4); const ry = Math.max(8, stage.clientHeight * 0.1);
    cards.forEach((c, i) => {
      const p = orbitPose(theta + (i * 2 * Math.PI) / n, rx, ry);
      c.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) scale(${p.scale.toFixed(3)})`;
      c.style.opacity = p.opacity.toFixed(2); c.style.zIndex = String(p.z); c.style.filter = `brightness(${p.bright.toFixed(2)})`;
    });
  };
  const tick = (ts) => {
    if (!alive) return;
    if (last && !paused && !drag) theta -= speed * Math.min(0.05, (ts - last) / 1000); // 지구본과 같은 방향(앞면이 왼쪽으로)
    last = ts; paint(); raf = requestAnimationFrame(tick);
  };
  if (reduce) return () => {};
  const pause = () => { paused = true; }; const resume = () => { paused = false; };
  stage.addEventListener('pointerenter', pause); stage.addEventListener('pointerleave', resume);
  stage.addEventListener('focusin', pause); stage.addEventListener('focusout', resume);
  stage.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, th: theta }; stage.setPointerCapture?.(e.pointerId); stage.classList.add('grab'); });
  stage.addEventListener('pointermove', (e) => { if (drag) theta = drag.th + ((e.clientX - drag.x) / Math.max(1, stage.clientWidth)) * Math.PI * 1.2; });
  const end = () => { drag = null; stage.classList.remove('grab'); };
  stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end);
  const vis = () => { last = 0; }; document.addEventListener('visibilitychange', vis);
  raf = requestAnimationFrame(tick);
  return () => { alive = false; cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', vis); };
}
