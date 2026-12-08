// 의존성 없는 SVG 차트(선/막대/도넛). 색은 CSS 변수(--ax-c1..c6)라 라이트/다크 모두 대응. 값 라벨은 <title> 로 접근성 제공.
const NS = 'http://www.w3.org/2000/svg';
const s = (tag, a = {}, ...kids) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); kids.forEach((c) => e.append(c)); return e; };
const nice = (max) => { if (max <= 0) return 1; const p = 10 ** Math.floor(Math.log10(max)); const f = max / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; };
const W = 640; const H = 220; const P = { l: 40, r: 12, t: 12, b: 28 };

function frame(labels, max, yfmt = (v) => v) {
  const g = s('g'); const top = Math.max(4, nice(max));
  for (let i = 0; i <= 4; i += 1) {
    const y = P.t + (H - P.t - P.b) * (1 - i / 4);
    g.append(s('line', { x1: P.l, x2: W - P.r, y1: y, y2: y, class: 'ax-gl' }));
    const tx = s('text', { x: P.l - 6, y: y + 4, 'text-anchor': 'end', class: 'ax-axis' }); tx.textContent = yfmt(Math.round((top * i) / 4)); g.append(tx);
  }
  const step = Math.max(1, Math.ceil(labels.length / 8));
  labels.forEach((l, i) => { if (i % step) return; const x = P.l + ((W - P.l - P.r) * (labels.length === 1 ? 0.5 : i / (labels.length - 1))); const tx = s('text', { x, y: H - 8, 'text-anchor': 'middle', class: 'ax-axis' }); tx.textContent = String(l).slice(5) || l; g.append(tx); });
  return { g, top };
}
function wrap(svg, legend) {
  const box = document.createElement('figure'); box.className = 'ax-chart'; box.append(svg);
  if (legend?.length) { const l = document.createElement('figcaption'); l.className = 'ax-legend'; legend.forEach(([name, i]) => { const sp = document.createElement('span'); sp.innerHTML = '<i></i>'; sp.firstChild.className = `c${i}`; sp.append(name); l.append(sp); }); box.append(l); }
  return box;
}
/** series: [{name, values:[]}], labels: [] */
export function lineChart(labels, series, { yfmt } = {}) {
  const max = Math.max(1, ...series.flatMap((x) => x.values.map((v) => v || 0)));
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': series.map((x) => x.name).join(', '), preserveAspectRatio: 'xMidYMid meet' });
  const { g, top } = frame(labels, max, yfmt); svg.append(g);
  series.forEach((ser, si) => {
    const pts = ser.values.map((v, i) => [P.l + ((W - P.l - P.r) * (labels.length === 1 ? 0.5 : i / (labels.length - 1))), P.t + (H - P.t - P.b) * (1 - (v || 0) / top)]);
    if (pts.length > 1) svg.append(s('polyline', { points: pts.map((p) => p.join(',')).join(' '), class: `ax-line c${si + 1}`, fill: 'none' }));
    pts.forEach(([x, y], i) => { const c = s('circle', { cx: x, cy: y, r: 3.2, class: `ax-dot c${si + 1}` }); const t = s('title'); t.textContent = `${ser.name} · ${labels[i]}: ${ser.values[i] ?? 0}`; c.append(t); svg.append(c); });
  });
  return wrap(svg, series.length > 1 ? series.map((x, i) => [x.name, i + 1]) : null);
}
export function barChart(labels, series, { yfmt, stacked = false } = {}) {
  const tot = labels.map((_, i) => (stacked ? series.reduce((a, x) => a + (x.values[i] || 0), 0) : Math.max(...series.map((x) => x.values[i] || 0))));
  const max = Math.max(1, ...tot); const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': series.map((x) => x.name).join(', ') });
  const { g, top } = frame(labels, max, yfmt); svg.append(g);
  const bw = (W - P.l - P.r) / Math.max(1, labels.length); const inner = stacked ? bw * 0.62 : (bw * 0.7) / series.length;
  labels.forEach((l, i) => {
    let acc = 0;
    series.forEach((ser, si) => {
      const v = ser.values[i] || 0; const h = ((H - P.t - P.b) * v) / top; const x = P.l + bw * i + (stacked ? (bw - inner) / 2 : bw * 0.15 + inner * si);
      const y = stacked ? P.t + (H - P.t - P.b) - ((H - P.t - P.b) * (acc + v)) / top : P.t + (H - P.t - P.b) - h; acc += v;
      const r = s('rect', { x, y, width: Math.max(1, inner - 1), height: Math.max(0, h), rx: 2, class: `ax-bar c${si + 1}` }); const t = s('title'); t.textContent = `${ser.name} · ${l}: ${v}`; r.append(t); svg.append(r);
    });
  });
  return wrap(svg, series.length > 1 ? series.map((x, i) => [x.name, i + 1]) : null);
}
/** items: [[label, value]] — 도넛(상위 5 + 기타) */
export function donut(items, { total } = {}) {
  const list = items.filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]); const top = list.slice(0, 5); const rest = list.slice(5).reduce((a, x) => a + x[1], 0); if (rest) top.push(['…', rest]);
  const sum = total ?? top.reduce((a, x) => a + x[1], 0) ?? 1; const svg = s('svg', { viewBox: '0 0 160 160', role: 'img', 'aria-label': top.map((x) => `${x[0]} ${x[1]}`).join(', ') });
  let a0 = -Math.PI / 2; const R = 62; const C = 80;
  top.forEach(([l, v], i) => {
    const a1 = a0 + (v / (sum || 1)) * Math.PI * 2; const big = a1 - a0 > Math.PI ? 1 : 0;
    const p = s('path', { d: `M${C + R * Math.cos(a0)},${C + R * Math.sin(a0)} A${R},${R} 0 ${big} 1 ${C + R * Math.cos(a1 - 0.0001)},${C + R * Math.sin(a1 - 0.0001)}`, fill: 'none', 'stroke-width': 22, class: `ax-arc c${i + 1}` });
    const t = s('title'); t.textContent = `${l}: ${v}`; p.append(t); svg.append(p); a0 = a1;
  });
  const box = wrap(svg, top.map((x, i) => [`${x[0]} ${x[1]}`, i + 1])); box.classList.add('donut'); return box;
}
/** 작은 스파크라인(카드용) */
export function spark(values) {
  const max = Math.max(1, ...values); const w = 90; const hh = 26; const svg = s('svg', { viewBox: `0 0 ${w} ${hh}`, class: 'ax-spark', 'aria-hidden': 'true' });
  if (values.length > 1) svg.append(s('polyline', { points: values.map((v, i) => `${(w * i) / (values.length - 1)},${hh - 2 - ((hh - 4) * v) / max}`).join(' '), fill: 'none', class: 'ax-line c1' }));
  return svg;
}
