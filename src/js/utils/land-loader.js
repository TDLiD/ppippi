// 세계 해안선(assets/data/land-50m.txt, 약 250KB·gzip 약 90KB)을 처음 필요할 때 한 번만 받아 온다. 실패·시간 초과면 null(호출자가 도시 순회로 대체).
import { parseLand } from './region-map.js';

let cache = null;
export function loadLand(timeoutMs = 6000) {
  cache ||= (async () => {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const tm = setTimeout(() => ctl?.abort(), timeoutMs);
    try {
      const r = await fetch('assets/data/land-50m.txt', ctl ? { signal: ctl.signal } : undefined);
      if (!r.ok) throw new Error(`land ${r.status}`);
      const rings = parseLand(await r.text());
      return rings.length ? rings : null;
    } finally { clearTimeout(tm); }
  })().catch((e) => { console.warn('[globe] land load failed', e); cache = null; return null; });
  return cache;
}
