// 3D 지구본(캔버스, 외부 라이브러리 없음): 금빛 점으로 그린 대륙 + 전 세계 도시 핀(깜빡임·레이더 링·국가 코드) + 금빛 궤도 링과 위성 + 도시 사이를 잇는 연결선.
// - 육지 점: 피보나치 구(7000점) 중 육지에 해당하는 인덱스만 비트마스크로 저장(약 1.2KB). 런타임에 같은 식으로 좌표를 복원한다.
// - 드래그(가로)로 회전, 자동 회전, 화면 밖/탭 숨김 시 정지, 모션 줄이기 설정이면 정지 화면 1장만 그린다.
const N = 7000;
const MASK = 'AAAABJCQEBICAkLICYk6AAdgZEDMHJEhMfNsZp3Ft732tv/+yt9ffzv/f+XtvL21tf/3Vt7Oylv5Oytj5+Wk3J2VnTNzWmZOyMu5OSE7Z+7kzJyQm3Nzem7Oy825OT03p+b23Jyak3Nzcm5Ozc2pOT0np+bm3Iyek1MzOm5Ozcm4GTUnp2ZEnIye03Mzak5GzagYGTGnJ+ZUnJyYUzNiYk5MyKkYMTGjpuREjJiYUzMyakZOyMgZMTWjJmTUjJiS0RNiakZPyKgJMSWjpuTUnJqSUxNiSk5NyakpMSWnoOTUlJKSU1JiSk5JySgpJSWnpMSUnJKSU1BKSkpJiSgpJQWnpNQUlJICU1JKCkpJoagpJQWmpNRUkJoCQ0JKKkhJoSAoJRWGhFQQkJqKQ0JqCghJoSAgNQWEoFQUEJJCQkBqCAhFISEgNIWEoBQQEIrCQkAKCghFISEgBISEoBQQEIrCQkBKKAgBJaEgJBSFgpRQFALKQkFKKAgFJaEgBBSEgJJQEAJKQkEJKggAJamoABSEgIJQEAAKQlEBKggABamgABQEogJUEAAKQlEBKApEBaggABSEogJUEIgKQEEBKAhERaCoABSAogJUUAgKQEERKCAEBaCoGBSQgiJUQAwKSEERKCAGBeCgGBWQggJQQIwKSEERKCAEBaCgEBSQogJQQAgKQEEBOCAEBaCgEBSBggJQQAiKQEERKCIFBaCAEBSFggJQQAgKQEERKAoFBaDIABSBgiJQVAKKQJERKAoFRaCIABSBIiJQFAKKQBERKAJFRKAoABWBIiJQFIqKQBERKgJFRKAoCBWBIiBQBIqIQBEQKgJFQKAIGBGBIiBUBIqAQBEQIgJFQKAIGAGBIiBUBIqAQBEwIgJFQKAIEAGBAiBEBAqAAAEgAgIEQIAAEAABAkAAAAiAAAAgAAIEQAAAEAgBAkAAAAgAAAAgAAAAgAAAEAABAEAgAACAAAAgAAAAgEAAAAAAAEAAAAAAgQAAAAAAgAAAAAAAAEAAAAAAAQAAAAAAgAAAAAACAAAAAAAAAQAAAAAAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEAAgIAQEFICSkhIiSgpIaWntPSWltbTe35ez+/5eT/v5+f1/P7f//8=';
const GA = Math.PI * (3 - Math.sqrt(5));
const D2R = Math.PI / 180;

// [위도, 경도, 크기(1=기본, 1.3=강조), 국가 코드, 라벨 표시]
const CITIES = [
  [37.57, 126.98, 1.3, 'KR', 1], [-6.2, 106.85, 1.3, 'ID', 1], [35.68, 139.69, 1, 'JP', 1], [1.35, 103.82, 1, 'SG', 1],
  [13.75, 100.5, 1, 'TH', 1], [21.03, 105.85, 1, 'VN', 0], [14.6, 120.98, 1, 'PH', 0], [31.23, 121.47, 1, 'CN', 0],
  [28.61, 77.21, 1, 'IN', 1], [-33.87, 151.21, 1, 'AU', 1], [-36.85, 174.76, 1, 'NZ', 0], [25.2, 55.27, 1, 'AE', 1],
  [41.01, 28.98, 1, 'TR', 0], [55.75, 37.62, 1, 'RU', 0], [51.51, -0.13, 1, 'GB', 1], [48.86, 2.35, 1, 'FR', 1],
  [52.52, 13.4, 1, 'DE', 0], [41.9, 12.5, 1, 'IT', 0], [40.42, -3.7, 1, 'ES', 0], [30.04, 31.24, 1, 'EG', 0],
  [-33.92, 18.42, 1, 'ZA', 1], [6.52, 3.38, 1, 'NG', 0], [40.71, -74.0, 1, 'US', 1], [34.05, -118.24, 1, 'US', 0],
  [43.65, -79.38, 1, 'CA', 1], [19.43, -99.13, 1, 'MX', 0], [-23.55, -46.63, 1, 'BR', 1], [-34.6, -58.38, 1, 'AR', 0],
];
const ARCS = [[0, 1], [0, 2], [1, 3], [3, 9], [0, 11], [11, 14], [14, 22], [22, 23], [23, 0], [1, 11], [22, 26], [8, 11], [15, 20], [14, 15], [2, 23]];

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

// 금빛 궤도 링(화면 기준 고정): 단위 원을 X 축으로 기울이고 Z 축으로 돌린다
const RING_R = 1.36, RING_TILT = 24 * D2R, RING_ROLL = -18 * D2R;
const ringPoint = (a) => {
  const x = Math.cos(a) * RING_R, z = Math.sin(a) * RING_R;
  const y1 = -z * Math.sin(RING_TILT), z1 = z * Math.cos(RING_TILT);
  return [x * Math.cos(RING_ROLL) - y1 * Math.sin(RING_ROLL), x * Math.sin(RING_ROLL) + y1 * Math.cos(RING_ROLL), z1];
};

/** 지구본을 container 에 그린다. 반환: { destroy } */
export function createGlobe(container, { lon = 118, lat = 14 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'globe-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  container.prepend(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return { destroy() { canvas.remove(); } };

  const land = landPoints();
  const cities = CITIES.map(([la, lo, sz, code, lab]) => ({ v: vec(la, lo), sz, code, lab }));
  const arcs = ARCS.map(([a, b]) => arcPoints(cities[a].v, cities[b].v));
  const ring = Array.from({ length: 121 }, (_, i) => ringPoint((i / 120) * 6.2832));
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const stars = Array.from({ length: 110 }, () => ({ x: rnd(), y: rnd(), r: 0.35 + rnd() * 1.2, p: rnd() * 6.28, s: 0.8 + rnd() * 2 }));

  let W = 0, H = 0, dpr = 1, R = 0, cx = 0, cy = 0;
  let theta = lon * D2R, tilt = lat * D2R;
  let velocity = 0, dragging = false, lastX = 0, lastMove = 0;
  let raf = 0, running = false, visible = true, t0 = performance.now(), last = t0;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const resize = () => {
    const r = container.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    R = Math.min(W * 0.33, H * 0.35); cx = W / 2; cy = H * 0.47;
    draw(performance.now());
  };

  function rot(v, c, s, ct, st) {
    const x = v[0] * c - v[2] * s, z = v[0] * s + v[2] * c;
    return [x, v[1] * ct - z * st, v[1] * st + z * ct];
  }
  const visibleAt = (p) => p[2] > 0 || p[0] * p[0] + p[1] * p[1] > 1;
  const scr = (p, k = 1) => [cx + R * p[0] * k, cy - R * p[1] * k];
  const strokePath = (pts, test, style, width) => {
    ctx.lineWidth = width; ctx.strokeStyle = style; ctx.beginPath(); let pen = false;
    for (const p of pts) { if (!test(p)) { pen = false; continue; } const [x, y] = scr(p); if (pen) ctx.lineTo(x, y); else { ctx.moveTo(x, y); pen = true; } }
    ctx.stroke();
  };

  function draw(now) {
    const time = (now - t0) / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const c = Math.cos(theta), s = Math.sin(theta), ct = Math.cos(tilt), st = Math.sin(tilt);

    // 별(반짝임)
    for (const q of stars) {
      const tw = 0.5 + 0.5 * Math.sin(time * q.s + q.p);
      ctx.globalAlpha = 0.15 + 0.7 * tw; ctx.fillStyle = q.r > 1.1 ? '#ffe9b0' : '#cdd6ff';
      ctx.beginPath(); ctx.arc(q.x * W, q.y * H, q.r * (0.7 + 0.5 * tw), 0, 6.2832); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 바닥 후광(금빛 + 마젠타)
    let g = ctx.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.75);
    g.addColorStop(0, 'rgba(255,190,90,0.34)'); g.addColorStop(0.3, 'rgba(255,70,140,0.18)'); g.addColorStop(0.65, 'rgba(110,70,255,0.1)'); g.addColorStop(1, 'rgba(60,40,160,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * 1.75, 0, 6.2832); ctx.fill();

    // 궤도 링(뒤쪽 절반은 구에 가려짐)
    strokePath(ring, visibleAt, 'rgba(255,214,140,0.5)', 1.3);

    // 구 본체
    g = ctx.createRadialGradient(cx - R * 0.38, cy - R * 0.42, R * 0.1, cx, cy, R * 1.02);
    g.addColorStop(0, '#2b2468'); g.addColorStop(0.55, '#130e45'); g.addColorStop(1, '#060319');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.2832); ctx.fill();
    g = ctx.createRadialGradient(cx, cy, R * 0.78, cx, cy, R);
    g.addColorStop(0, 'rgba(255,200,120,0)'); g.addColorStop(1, 'rgba(255,200,120,0.42)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.2832); ctx.fill();

    // 위·경선
    ctx.lineWidth = 0.7; ctx.strokeStyle = 'rgba(255,214,150,0.13)';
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

    // 육지: 앞면은 샴페인 골드, 뒷면은 아주 흐리게
    for (const p0 of land) {
      const p = rot(p0, c, s, ct, st);
      if (p[2] < -0.02) { ctx.fillStyle = 'rgba(255,214,150,0.07)'; const [x, y] = scr(p); ctx.fillRect(x - 0.7, y - 0.7, 1.4, 1.4); continue; }
      const lit = Math.max(0, Math.min(1, 0.5 + 0.5 * (-0.45 * p[0] + 0.4 * p[1] + 0.8 * p[2])));
      const r = R * 0.0072 * (0.55 + 0.7 * p[2]);
      const [x, y] = scr(p);
      ctx.fillStyle = `rgba(${235 + 20 * lit | 0},${170 + 55 * lit | 0},${90 + 60 * lit | 0},${0.32 + 0.68 * lit * (0.4 + 0.6 * p[2])})`;
      ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
    }

    // 연결선 + 흐르는 빛
    ctx.lineCap = 'round';
    arcs.forEach((pts, ai) => {
      const rp = pts.map((p) => rot(p, c, s, ct, st));
      strokePath(rp, visibleAt, 'rgba(255,170,200,0.3)', 1.1);
      const head = ((time * 0.2 + ai * 0.13) % 1) * (rp.length - 1);
      for (let i = 1; i < rp.length; i++) {
        const d = head - i; if (d < -0.5 || d > 9) continue;
        if (!visibleAt(rp[i]) || !visibleAt(rp[i - 1])) continue;
        const a = 1 - Math.max(0, d) / 9, [x1, y1] = scr(rp[i - 1]), [x2, y2] = scr(rp[i]);
        ctx.lineWidth = 2.2; ctx.strokeStyle = `rgba(255,226,170,${0.15 + 0.85 * a})`;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      }
    });

    // 핀: 깊이 정렬(뒤 → 앞). 각 핀은 서로 다른 박자로 깜빡이며 레이더 링이 퍼진다.
    const pins = cities.map((ci, i) => ({ i, ci, b: rot(ci.v, c, s, ct, st) })).filter((p) => p.b[2] > -0.08).sort((a, b) => a.b[2] - b.b[2]);
    for (const { i, ci, b } of pins) {
      const sz = ci.sz, lift = 1 + 0.16 * sz, tip = [b[0] * lift, b[1] * lift, b[2] * lift];
      const [bx, by] = scr(b), [tx, ty] = scr(tip);
      const vis = Math.max(0, Math.min(1, (b[2] + 0.08) / 0.2));
      const blink = 0.5 + 0.5 * Math.sin(time * 3.4 + i * 2.1);       // 0~1 로 깜빡
      const flash = Math.max(0, Math.sin(time * 3.4 + i * 2.1) - 0.78) / 0.22; // 정점에서 번쩍
      ctx.globalAlpha = vis;
      const ph = (time * 0.7 + i * 0.37) % 1;
      let t1 = norm(cross(b, [0, 1, 0])); if (Math.hypot(...cross(b, [0, 1, 0])) < 1e-3) t1 = [1, 0, 0];
      const t2 = cross(b, t1), ang = (0.018 + 0.11 * ph) * sz;
      ctx.beginPath();
      for (let k = 0; k <= 28; k++) {
        const f = (k / 28) * 6.2832, ca = Math.cos(ang), sa = Math.sin(ang);
        const p = [0, 1, 2].map((j) => b[j] * ca + sa * (t1[j] * Math.cos(f) + t2[j] * Math.sin(f)));
        const [x, y] = scr(p); if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.lineWidth = 1.6; ctx.strokeStyle = `rgba(255,120,170,${(1 - ph) * 0.9})`; ctx.stroke();
      ctx.fillStyle = 'rgba(255,215,160,0.95)'; ctx.beginPath(); ctx.arc(bx, by, 1.8 * sz, 0, 6.2832); ctx.fill();
      ctx.lineWidth = 1.4 * sz; ctx.strokeStyle = 'rgba(255,240,215,0.85)'; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty); ctx.stroke();
      // 머리(구슬): 깜빡이는 후광 → 본체 → 하이라이트
      const hr = R * 0.045 * sz, haloR = hr * (1.45 + 1.0 * blink + 0.7 * flash);
      let gg = ctx.createRadialGradient(tx, ty, hr * 0.3, tx, ty, haloR);
      gg.addColorStop(0, `rgba(255,90,140,${0.3 + 0.45 * blink})`); gg.addColorStop(1, 'rgba(255,90,140,0)');
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(tx, ty, haloR, 0, 6.2832); ctx.fill();
      gg = ctx.createRadialGradient(tx - hr * 0.35, ty - hr * 0.4, hr * 0.1, tx, ty, hr);
      gg.addColorStop(0, '#fff0f4'); gg.addColorStop(0.4, blink > 0.45 ? '#ff6a9a' : '#ff3d7f'); gg.addColorStop(1, '#a3103f');
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(tx, ty, hr, 0, 6.2832); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.arc(tx - hr * 0.32, ty - hr * 0.36, hr * 0.22, 0, 6.2832); ctx.fill();
      if (flash > 0.05) { // 4갈래 반짝임
        const L = hr * (1.5 + 1.4 * flash); ctx.lineWidth = 1.2; ctx.strokeStyle = `rgba(255,245,220,${0.85 * flash})`;
        ctx.beginPath(); ctx.moveTo(tx - L, ty); ctx.lineTo(tx + L, ty); ctx.moveTo(tx, ty - L); ctx.lineTo(tx, ty + L); ctx.stroke();
      }
      // 국가 코드 라벨(앞면 + 라벨 대상 핀만)
      if (ci.lab && b[2] > 0.3) {
        const label = ci.code, fs = Math.max(9, R * 0.062); ctx.font = `800 ${fs}px system-ui, sans-serif`;
        const w = ctx.measureText(label).width + fs * 1.0, h2 = fs * 1.5, lx = tx - w / 2, ly = ty - hr - h2 - 5;
        ctx.globalAlpha = vis * Math.min(1, (b[2] - 0.3) / 0.25);
        ctx.fillStyle = 'rgba(14,10,38,0.82)'; ctx.strokeStyle = 'rgba(255,214,140,0.85)'; ctx.lineWidth = 1;
        ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(lx, ly, w, h2, h2 / 2); else ctx.rect(lx, ly, w, h2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffe3a8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, tx, ly + h2 / 2 + 0.5);
      }
      ctx.globalAlpha = 1;
    }

    // 궤도 링의 앞쪽 절반(구 위로 지나감) + 위성
    strokePath(ring, (p) => p[2] > 0, 'rgba(255,226,170,0.92)', 1.8);
    const sa = time * 0.55, sp = ringPoint(sa);
    if (visibleAt(sp)) {
      const [x, y] = scr(sp);
      const sg = ctx.createRadialGradient(x, y, 0, x, y, R * 0.09);
      sg.addColorStop(0, 'rgba(255,245,210,1)'); sg.addColorStop(0.3, 'rgba(255,200,110,0.7)'); sg.addColorStop(1, 'rgba(255,170,60,0)');
      ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(x, y, R * 0.09, 0, 6.2832); ctx.fill();
    }
  }

  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!dragging) {
      if (Math.abs(velocity) > 0.0004) { theta += velocity; velocity *= 0.94; }
      else if (now - lastMove > 1800 && !reduce) theta -= 0.13 * dt;
    }
    draw(now);
    if (running) raf = requestAnimationFrame(frame);
  }
  const start = () => { if (reduce || running || !visible || document.hidden) return; running = true; last = performance.now(); raf = requestAnimationFrame(frame); };
  const stop = () => { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; };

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
    _set(lo, la) { theta = lo * D2R; tilt = la * D2R; draw(performance.now()); },
  };
}
