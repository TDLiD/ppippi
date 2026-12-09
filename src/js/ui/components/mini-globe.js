// 지도 화면 우하단 미니 지구본: 육지 점 + 국가별 접속자 핀(인원 비례 크기). 드래그로 회전, 핀을 누르면 그 나라 접속자 목록.
// 외부 라이브러리 없음. 화면 밖·탭 숨김일 때는 그리지 않고, 모션 줄이기/lite 모드면 자동 회전을 끈다.
import { landPoints } from './globe.js';
import { COUNTRY_GEO } from '../../config/country-geo.js';
const D2R = Math.PI / 180;
const vec = (lat, lon) => { const p = lat * D2R, l = lon * D2R; return [Math.cos(p) * Math.sin(l), Math.sin(p), Math.cos(p) * Math.cos(l)]; };

/** counts: [[cc, n], ...] — 핀을 그릴 국가와 인원. 반환 update(counts) / focus(lat, lng) / setMe(lat, lng) / destroy() */
export function createMiniGlobe(container, { onPick, label } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'mg-canvas';
  canvas.setAttribute('role', 'img');
  container.append(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return { update() {}, focus() {}, setMe() {}, destroy() { canvas.remove(); } };
  const land = landPoints();
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('lite');
  let pins = []; // {cc, n, v}
  let me = null;
  let theta = 110 * D2R, tilt = 12 * D2R, targetTheta = null, targetTilt = null;
  let W = 0, H = 0, R = 0, cx = 0, cy = 0, dpr = 1;
  let raf = 0, dead = false, dragging = false, lastX = 0, lastY = 0, moved = 0, idleAt = 0, hit = [];
  let canvasLabel = '';

  const resize = () => {
    const r = container.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    R = Math.min(W, H) * 0.44; cx = W / 2; cy = H / 2;
  };
  const project = (v) => {
    const c = Math.cos(theta), s = Math.sin(theta), ct = Math.cos(tilt), st = Math.sin(tilt);
    const x = v[0] * c - v[2] * s, z = v[0] * s + v[2] * c;
    return [x, v[1] * ct - z * st, v[1] * st + z * ct];
  };
  function draw() {
    if (dead) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const g = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R);
    g.addColorStop(0, '#2b2a66'); g.addColorStop(1, '#0d0c24');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = 'rgb(233 185 73 / 55%)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = 'rgb(160 170 255 / 70%)';
    for (const p of land) { const q = project(p); if (q[2] > 0.02) ctx.fillRect(cx + R * q[0] - 0.6, cy - R * q[1] - 0.6, 1.3, 1.3); }
    hit = [];
    const now = performance.now();
    const drawPin = (v, n, cc, mine) => {
      const q = project(v); if (q[2] <= 0.05) return;
      const x = cx + R * q[0], y = cy - R * q[1];
      const rad = mine ? 3.2 : 3.6 + Math.min(5, Math.log2(n + 1) * 1.7);
      const pulse = reduce ? 0 : (Math.sin(now / 420 + x) + 1) / 2;
      ctx.beginPath(); ctx.arc(x, y, rad + 2 + pulse * 3, 0, 6.2832); ctx.fillStyle = mine ? 'rgb(37 99 235 / 28%)' : 'rgb(255 90 79 / 30%)'; ctx.fill();
      ctx.beginPath(); ctx.arc(x, y, rad, 0, 6.2832); ctx.fillStyle = mine ? '#2563eb' : '#ff5a4f'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.4; ctx.stroke();
      if (!mine && n > 1) { ctx.fillStyle = '#fff'; ctx.font = '700 9px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(n > 99 ? '99+' : String(n), x, y + 0.5); }
      if (!mine) hit.push({ x, y, r: rad + 5, cc, n });
    };
    for (const p of pins) drawPin(p.v, p.n, p.cc, false);
    if (me) drawPin(me, 1, '', true);
  }
  function tick() {
    raf = 0; if (dead) return;
    if (targetTheta != null) { // 부드럽게 목표 방향으로
      let d = targetTheta - theta; d = Math.atan2(Math.sin(d), Math.cos(d)); theta += d * 0.14; tilt += (targetTilt - tilt) * 0.14;
      if (Math.abs(d) < 0.002 && Math.abs(targetTilt - tilt) < 0.002) targetTheta = null;
    } else if (!reduce && !dragging && performance.now() - idleAt > 2500) theta += 0.0035;
    draw();
    if (!document.hidden && (!reduce || targetTheta != null || dragging)) raf = requestAnimationFrame(tick);
  }
  const kick = () => { if (!raf && !dead) raf = requestAnimationFrame(tick); };
  const pos = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  canvas.__hit = () => hit; // 테스트용: 지금 화면에 보이는 핀의 위치
  canvas.addEventListener('pointerdown', (e) => { dragging = true; moved = 0; [lastX, lastY] = pos(e); canvas.setPointerCapture?.(e.pointerId); targetTheta = null; kick(); });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return; const [x, y] = pos(e);
    theta -= (x - lastX) * 0.012; tilt = Math.max(-1.2, Math.min(1.2, tilt + (y - lastY) * 0.008)); moved += Math.abs(x - lastX) + Math.abs(y - lastY); lastX = x; lastY = y; idleAt = performance.now(); kick();
  });
  const up = (e) => {
    if (!dragging) return; dragging = false; idleAt = performance.now();
    if (moved < 6) { const [x, y] = pos(e); const h = hit.find((k) => Math.hypot(k.x - x, k.y - y) <= k.r); if (h) onPick?.(h.cc); }
    kick();
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', () => { dragging = false; });
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { resize(); kick(); }) : null; ro?.observe(container);
  const onVis = () => { if (!document.hidden) kick(); }; document.addEventListener('visibilitychange', onVis);
  resize(); draw(); kick();

  return {
    update(counts) {
      pins = (counts || []).filter(([cc, n]) => COUNTRY_GEO[cc] && n > 0).map(([cc, n]) => ({ cc, n, v: vec(COUNTRY_GEO[cc][0], COUNTRY_GEO[cc][1]) }));
      canvasLabel = typeof label === 'function' ? label(pins) : ''; canvas.setAttribute('aria-label', canvasLabel); canvas.title = canvasLabel; kick();
    },
    setMe(lat, lng) { me = Number.isFinite(lat) && Number.isFinite(lng) ? vec(lat, lng) : null; kick(); },
    focus(lat, lng) { targetTheta = lng * D2R; targetTilt = Math.max(-1.0, Math.min(1.0, lat * D2R * 0.55)); idleAt = performance.now(); kick(); },
    destroy() { dead = true; cancelAnimationFrame(raf); ro?.disconnect(); document.removeEventListener('visibilitychange', onVis); canvas.remove(); },
  };
}
