// 3D 지구본(캔버스, 외부 라이브러리 없음): 육지는 점으로, 도시에는 핀이 꽂히고 핀 사이를 연결선이 오간다.
// - 육지 점: 피보나치 구(7000점) 중 육지에 해당하는 인덱스만 비트마스크로 저장(약 1.2KB). 런타임에 같은 식으로 좌표를 복원한다.
// - 드래그(가로)로 회전, 자동 회전, 화면 밖/탭 숨김 시 정지, 모션 줄이기 설정이면 정지 화면 1장만 그린다.
const N = 7000;
const MASK = 'AAAABJCQEBICAkLICYk6AAdgZEDMHJEhMfNsZp3Ft732tv/+yt9ffzv/f+XtvL21tf/3Vt7Oylv5Oytj5+Wk3J2VnTNzWmZOyMu5OSE7Z+7kzJyQm3Nzem7Oy825OT03p+b23Jyak3Nzcm5Ozc2pOT0np+bm3Iyek1MzOm5Ozcm4GTUnp2ZEnIye03Mzak5GzagYGTGnJ+ZUnJyYUzNiYk5MyKkYMTGjpuREjJiYUzMyakZOyMgZMTWjJmTUjJiS0RNiakZPyKgJMSWjpuTUnJqSUxNiSk5NyakpMSWnoOTUlJKSU1JiSk5JySgpJSWnpMSUnJKSU1BKSkpJiSgpJQWnpNQUlJICU1JKCkpJoagpJQWmpNRUkJoCQ0JKKkhJoSAoJRWGhFQQkJqKQ0JqCghJoSAgNQWEoFQUEJJCQkBqCAhFISEgNIWEoBQQEIrCQkAKCghFISEgBISEoBQQEIrCQkBKKAgBJaEgJBSFgpRQFALKQkFKKAgFJaEgBBSEgJJQEAJKQkEJKggAJamoABSEgIJQEAAKQlEBKggABamgABQEogJUEAAKQlEBKApEBaggABSEogJUEIgKQEEBKAhERaCoABSAogJUUAgKQEERKCAEBaCoGBSQgiJUQAwKSEERKCAGBeCgGBWQggJQQIwKSEERKCAEBaCgEBSQogJQQAgKQEEBOCAEBaCgEBSBggJQQAiKQEERKCIFBaCAEBSFggJQQAgKQEERKAoFBaDIABSBgiJQVAKKQJERKAoFRaCIABSBIiJQFAKKQBERKAJFRKAoABWBIiJQFIqKQBERKgJFRKAoCBWBIiBQBIqIQBEQKgJFQKAIGBGBIiBUBIqAQBEQIgJFQKAIGAGBIiBUBIqAQBEwIgJFQKAIEAGBAiBEBAqAAAEgAgIEQIAAEAABAkAAAAiAAAAgAAIEQAAAEAgBAkAAAAgAAAAgAAAAgAAAEAABAEAgAACAAAAgAAAAgEAAAAAAAEAAAAAAgQAAAAAAgAAAAAAAAEAAAAAAAQAAAAAAgAAAAAACAAAAAAAAAQAAAAAAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEAAgIAQEFICSkhIiSgpIaWntPSWltbTe35ez+/5eT/v5+f1/P7f//8=';
const GA = Math.PI * (3 - Math.sqrt(5));
const D2R = Math.PI / 180;

// [위도, 경도, 크기(1=기본, 1.35=강조)]
const CITIES = [
  [37.57, 126.98, 1.35], // 서울
  [-6.2, 106.85, 1.35],  // 자카르타
  [35.68, 139.69, 1],    // 도쿄
  [1.35, 103.82, 1],     // 싱가포르
  [13.75, 100.5, 1],     // 방콕
  [-33.87, 151.21, 1],   // 시드니
  [25.2, 55.27, 1],      // 두바이
  [51.51, -0.13, 1],     // 런던
  [48.86, 2.35, 1],      // 파리
  [40.71, -74.0, 1],     // 뉴욕
  [34.05, -118.24, 1],   // LA
  [-23.55, -46.63, 1],   // 상파울루
];
const ARCS = [[0, 1], [0, 2], [1, 3], [3, 5], [0, 6], [6, 7], [7, 9], [9, 10], [10, 0], [1, 6], [9, 11]];

const vec = (lat, lon) => { const p = lat * D2R, l = lon * D2R; return [Math.cos(p) * Math.sin(l), Math.sin(p), Math.cos(p) * Math.cos(l)]; };
const norm = (v) => { const m = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / m, v[1] / m, v[2] / m]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

function landPoints() {
  const bin = atob(MASK), pts = [];
  for (let i = 0; i < N; i++) {
    if (!((bin.charCodeAt(i >> 3) >> (i & 7)) & 1)) continue;
    const y = 1 - (2 * (i + 0.5)) / N, r = Math.sqrt(1 - y * y), l = GA * i;
    pts.push([r * Math.sin(l), y, r * Math.cos(l)]);
  }
  return pts;
}

function arcPoints(a, b, n = 44) {
  const dot = Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])), om = Math.acos(dot), s = Math.sin(om) || 1, out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, k1 = Math.sin((1 - t) * om) / s, k2 = Math.sin(t * om) / s;
    const lift = 1 + Math.min(0.32, 0.1 + om * 0.1) * Math.sin(Math.PI * t);
    out.push([(a[0] * k1 + b[0] * k2) * lift, (a[1] * k1 + b[1] * k2) * lift, (a[2] * k1 + b[2] * k2) * lift]);
  }
  return out;
}

/** 지구본을 container 에 그린다. 반환: { destroy } */
export function createGlobe(container, { lon = 118, lat = 12 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'globe-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  container.prepend(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return { destroy() { canvas.remove(); } };

  const land = landPoints();
  const cities = CITIES.map(([la, lo, sz]) => ({ v: vec(la, lo), sz }));
  const arcs = ARCS.map(([a, b]) => arcPoints(cities[a].v, cities[b].v));
  // 별(고정): 0~1 정규화 좌표
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const stars = Array.from({ length: 70 }, () => ({ x: rnd(), y: rnd(), r: 0.4 + rnd() * 1.1, p: rnd() * 6.28 }));

  let W = 0, H = 0, dpr = 1, R = 0, cx = 0, cy = 0;
  let theta = lon * D2R, tilt = lat * D2R; // 화면 중심 경도/위도
  let velocity = 0, dragging = false, lastX = 0, lastMove = 0;
  let raf = 0, running = false, visible = true, t0 = performance.now(), last = t0;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const resize = () => {
    const r = container.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    R = Math.min(W * 0.4, H * 0.43); cx = W / 2; cy = H * 0.47;
    draw(performance.now());
  };

  // 회전 후 좌표: 경도(yaw) → 위도(tilt)
  const cT = () => Math.cos(theta), sT = () => Math.sin(theta);
  function rot(v, c, s, ct, st) {
    const x = v[0] * c - v[2] * s, z = v[0] * s + v[2] * c;
    return [x, v[1] * ct - z * st, v[1] * st + z * ct];
  }
  const visibleAt = (p) => p[2] > 0 || p[0] * p[0] + p[1] * p[1] > 1;
  const scr = (p, k = 1) => [cx + R * p[0] * k, cy - R * p[1] * k];

  function draw(now) {
    const time = (now - t0) / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const c = Math.cos(theta), s = Math.sin(theta), ct = Math.cos(tilt), st = Math.sin(tilt);

    // 별
    for (const q of stars) {
      ctx.globalAlpha = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(time * 1.3 + q.p));
      ctx.fillStyle = '#cdd6ff';
      ctx.beginPath(); ctx.arc(q.x * W, q.y * H, q.r, 0, 6.2832); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 대기 광채(구 바깥)
    let g = ctx.createRadialGradient(cx, cy, R * 0.92, cx, cy, R * 1.34);
    g.addColorStop(0, 'rgba(255,90,140,0.42)'); g.addColorStop(0.35, 'rgba(140,90,255,0.22)'); g.addColorStop(1, 'rgba(60,40,160,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * 1.34, 0, 6.2832); ctx.fill();

    // 구 본체: 좌상단 광원
    g = ctx.createRadialGradient(cx - R * 0.38, cy - R * 0.42, R * 0.1, cx, cy, R * 1.02);
    g.addColorStop(0, '#3a2a8f'); g.addColorStop(0.55, '#1c1457'); g.addColorStop(1, '#0a0624');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.2832); ctx.fill();
    // 가장자리 림 라이트
    g = ctx.createRadialGradient(cx, cy, R * 0.8, cx, cy, R);
    g.addColorStop(0, 'rgba(120,200,255,0)'); g.addColorStop(1, 'rgba(120,200,255,0.34)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.2832); ctx.fill();

    // 위·경선(뒷면은 그리지 않음)
    ctx.lineWidth = 0.7; ctx.strokeStyle = 'rgba(150,170,255,0.16)';
    const line = (fn, n) => {
      ctx.beginPath(); let pen = false;
      for (let i = 0; i <= n; i++) {
        const p = rot(fn(i / n), c, s, ct, st);
        if (p[2] < 0) { pen = false; continue; }
        const [x, y] = scr(p); if (pen) ctx.lineTo(x, y); else { ctx.moveTo(x, y); pen = true; }
      }
      ctx.stroke();
    };
    for (let la = -60; la <= 60; la += 30) line((u) => vec(la, -180 + 360 * u), 72);
    for (let lo = -180; lo < 180; lo += 30) line((u) => vec(-90 + 180 * u, lo), 48);

    // 육지 점: 앞면은 밝게, 뒷면은 아주 흐리게(투명한 유리구 느낌)
    for (const p0 of land) {
      const p = rot(p0, c, s, ct, st);
      if (p[2] < -0.02) { // 뒷면
        ctx.fillStyle = 'rgba(150,160,255,0.09)';
        const [x, y] = scr(p); ctx.fillRect(x - 0.7, y - 0.7, 1.4, 1.4);
        continue;
      }
      const lit = Math.max(0, Math.min(1, 0.5 + 0.5 * (-0.45 * p[0] + 0.4 * p[1] + 0.8 * p[2])));
      const r = R * 0.0072 * (0.55 + 0.7 * p[2]);
      const [x, y] = scr(p);
      ctx.fillStyle = `rgba(${120 + 90 * lit | 0},${200 + 40 * lit | 0},255,${0.35 + 0.65 * lit * (0.4 + 0.6 * p[2])})`;
      ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
    }

    // 연결선(친구가 이어지는 모습) + 흐르는 빛
    ctx.lineCap = 'round';
    arcs.forEach((pts, ai) => {
      const rp = pts.map((p) => rot(p, c, s, ct, st));
      ctx.lineWidth = 1.1; ctx.strokeStyle = 'rgba(255,150,200,0.32)';
      ctx.beginPath(); let pen = false;
      rp.forEach((p, i) => { if (!visibleAt(p)) { pen = false; return; } const [x, y] = scr(p); if (pen) ctx.lineTo(x, y); else { ctx.moveTo(x, y); pen = true; } });
      ctx.stroke();
      const head = ((time * 0.22 + ai * 0.17) % 1) * (rp.length - 1);
      for (let i = 1; i < rp.length; i++) {
        const d = head - i; if (d < -0.5 || d > 9) continue;
        if (!visibleAt(rp[i]) || !visibleAt(rp[i - 1])) continue;
        const a = 1 - Math.max(0, d) / 9;
        const [x1, y1] = scr(rp[i - 1]), [x2, y2] = scr(rp[i]);
        ctx.lineWidth = 2.2; ctx.strokeStyle = `rgba(255,210,235,${0.15 + 0.85 * a})`;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      }
    });

    // 핀: 뒤쪽 것부터(깊이 정렬)
    const pins = cities.map((ci, i) => ({ i, sz: ci.sz, b: rot(ci.v, c, s, ct, st) })).filter((p) => p.b[2] > -0.08).sort((a, b) => a.b[2] - b.b[2]);
    for (const { i, sz, b } of pins) {
      const lift = 1 + 0.17 * sz, tip = [b[0] * lift, b[1] * lift, b[2] * lift];
      const [bx, by] = scr(b), [tx, ty] = scr(tip);
      const vis = Math.max(0, Math.min(1, (b[2] + 0.08) / 0.2)); // 가장자리에서 서서히 사라짐
      ctx.globalAlpha = vis;
      // 지면에 번지는 펄스 링
      const ph = (time * 0.7 + i * 0.37) % 1;
      let t1 = norm(cross(b, [0, 1, 0])); if (Math.hypot(...cross(b, [0, 1, 0])) < 1e-3) t1 = [1, 0, 0];
      const t2 = cross(b, t1), ang = (0.018 + 0.1 * ph) * sz;
      ctx.beginPath();
      for (let k = 0; k <= 28; k++) {
        const f = (k / 28) * 6.2832, ca = Math.cos(ang), sa = Math.sin(ang);
        const p = [0, 1, 2].map((j) => b[j] * ca + sa * (t1[j] * Math.cos(f) + t2[j] * Math.sin(f)));
        const [x, y] = scr(p); if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.lineWidth = 1.6; ctx.strokeStyle = `rgba(255,120,170,${(1 - ph) * 0.85})`; ctx.stroke();
      // 바닥 점 + 줄기
      ctx.fillStyle = 'rgba(255,200,225,0.9)'; ctx.beginPath(); ctx.arc(bx, by, 1.8 * sz, 0, 6.2832); ctx.fill();
      ctx.lineWidth = 1.5 * sz; ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty); ctx.stroke();
      // 머리(구슬): 후광 → 본체 → 하이라이트
      const hr = R * 0.05 * sz;
      let gg = ctx.createRadialGradient(tx, ty, hr * 0.4, tx, ty, hr * 2.6);
      gg.addColorStop(0, 'rgba(255,80,130,0.55)'); gg.addColorStop(1, 'rgba(255,80,130,0)');
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(tx, ty, hr * 2.6, 0, 6.2832); ctx.fill();
      gg = ctx.createRadialGradient(tx - hr * 0.35, ty - hr * 0.4, hr * 0.1, tx, ty, hr);
      gg.addColorStop(0, '#ffc2d4'); gg.addColorStop(0.45, '#ff4f86'); gg.addColorStop(1, '#a3103f');
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(tx, ty, hr, 0, 6.2832); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(tx - hr * 0.32, ty - hr * 0.36, hr * 0.22, 0, 6.2832); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!dragging) {
      if (Math.abs(velocity) > 0.0004) { theta += velocity; velocity *= 0.94; }
      else if (now - lastMove > 1800 && !reduce) theta -= 0.11 * dt; // 지구 자전 방향(동쪽으로)
    }
    draw(now);
    if (running) raf = requestAnimationFrame(frame);
  }
  const start = () => { if (reduce || running || !visible || document.hidden) return; running = true; last = performance.now(); raf = requestAnimationFrame(frame); };
  const stop = () => { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; };

  // 드래그 회전(가로). 세로 스크롤은 브라우저에 맡긴다(touch-action: pan-y).
  const down = (e) => { dragging = true; lastX = e.clientX; velocity = 0; canvas.setPointerCapture?.(e.pointerId); canvas.classList.add('grab'); };
  const move = (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX; lastX = e.clientX; lastMove = performance.now();
    velocity = -dx / R * 0.9; theta += velocity;
    if (reduce || !running) draw(performance.now());
  };
  const up = () => { dragging = false; lastMove = performance.now(); canvas.classList.remove('grab'); };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);

  const ro = new ResizeObserver(resize); ro.observe(container);
  const io = new IntersectionObserver((es) => { visible = es[0]?.isIntersecting !== false; visible ? start() : stop(); });
  io.observe(container);
  const vis = () => (document.hidden ? stop() : start());
  document.addEventListener('visibilitychange', vis);

  resize();
  start();
  return {
    destroy() { stop(); ro.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', vis); canvas.remove(); },
    // 테스트용: 중심 경도/위도를 지정하고 한 장 그린다
    _set(lo, la) { theta = lo * D2R; tilt = la * D2R; draw(performance.now()); },
  };
}
