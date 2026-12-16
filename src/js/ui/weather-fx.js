// 대화방 날씨 배경 효과(v6.12.7): 내 대략적 위치의 현재 날씨(Open-Meteo, 좌표는 소수점 반올림)에 따라 비·눈·구름·안개·천둥 효과를 깐다.
// 가벼운 CSS 애니메이션만 사용. '동작 줄이기' 설정이나 저사양(lite) 모드에서는 켜지 않는다. 위치를 모르면(위치 숨김/권한 없음) 아무것도 하지 않는다.
import { h } from '../utils/dom.js';

/** WMO 날씨 코드 → 효과 종류 */
export function wxKind(code) {
  const c = Number(code);
  if (!Number.isFinite(c)) return '';
  if (c >= 95) return 'storm';
  if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82)) return 'rain';
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return 'snow';
  if (c === 45 || c === 48) return 'fog';
  if (c === 2 || c === 3) return 'cloud';
  return '';
}
const COUNT = { rain: 46, storm: 60, snow: 34, cloud: 5, fog: 3 };
// 결정적 의사난수(테스트·재현용): 같은 i 면 같은 값
const rnd = (i, k) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };

export function buildLayer(kind) {
  const n = COUNT[kind] || 0; const root = h('div', { class: `wx-layer wx-${kind}`, 'aria-hidden': 'true', dataset: { wx: kind } });
  for (let i = 0; i < n; i += 1) {
    const p = h('i', { class: 'wx-p' });
    p.style.setProperty('--x', `${(rnd(i, 1) * 100).toFixed(1)}%`);
    p.style.setProperty('--d', `${(rnd(i, 2) * 3).toFixed(2)}s`);
    p.style.setProperty('--s', `${(0.55 + rnd(i, 3) * 0.9).toFixed(2)}`);
    p.style.setProperty('--y', `${(rnd(i, 4) * 70).toFixed(0)}%`);
    root.append(p);
  }
  if (kind === 'storm') root.append(h('i', { class: 'wx-flash' }));
  return root;
}

/** host 안에 효과 레이어를 붙인다. 반환: 해제 함수. getMe() = {lat,lng}|null, fetchW(lat,lng) → {code} */
export function mountWeatherFx(host, { getMe, fetchW }) {
  try {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('lite')) return () => {};
  } catch { return () => {}; }
  let layer = null; let dead = false;
  (async () => {
    const me = getMe(); if (!me || !Number.isFinite(me.lat) || !Number.isFinite(me.lng)) return;
    const w = await fetchW(me.lat, me.lng).catch(() => null); if (dead || !w) return;
    const kind = wxKind(w.code); if (!kind) return;
    layer = buildLayer(kind); host.append(layer);
  })();
  return () => { dead = true; layer?.remove(); };
}
