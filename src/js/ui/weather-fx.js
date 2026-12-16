// 날씨 배경 효과(v6.12.7~9): 내 대략적 위치의 현재 날씨(Open-Meteo, 좌표는 소수점 반올림)에 따라 대화방·메인·대시보드 배경에 효과를 얹는다.
//  비(+먹구름) · 천둥번개(번개 줄기+번쩍임) · 눈 · 흐림(구름 흐름) · 안개 · 맑은 낮(해가 호를 그리며 이동, 아주 더우면 열기) · 맑은 밤(별·달)
// 가벼운 CSS 애니메이션만 사용하고 터치는 통과한다. 위치를 모르면(위치 숨김/권한 없음) 아무것도 하지 않는다.
// 끄기/켜기: localStorage 'ppippi.wx' = 'off' | 'on'. 기본은 OS 의 '동작 줄이기'를 따르되 'on' 이면 그 설정과 상관없이 보인다(안드로이드 '애니메이션 제거' 대비).
import { h } from '../utils/dom.js';

/** WMO 날씨 코드 → 효과 종류(하늘이 맑으면 '') */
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
/** 맑음까지 포함한 장면: sun(낮)·night(밤)·hot(낮 32℃ 이상) */
export function wxScene(w) {
  if (!w) return '';
  const k = wxKind(w.code); if (k) return k;
  if (!Number.isFinite(Number(w.code))) return '';
  if (w.day === 0) return 'night';
  return Number(w.temp) >= 32 ? 'hot' : 'sun';
}
export const wxPref = () => { try { const v = localStorage.getItem('ppippi.wx'); return v === 'on' || v === 'off' ? v : ''; } catch { return ''; } };
export const setWxPref = (v) => { try { if (v) localStorage.setItem('ppippi.wx', v); else localStorage.removeItem('ppippi.wx'); } catch { /* 무시 */ } };
/** 지금 효과를 보여도 되는가 */
export function wxAllowed() {
  const p = wxPref(); if (p === 'off') return false; if (p === 'on') return true;
  try { return !matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
}

const COUNT = { rain: 46, storm: 60, snow: 34, cloud: 5, fog: 3, night: 22 };
const rnd = (i, k) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); }; // 결정적 의사난수
const BOLT = 'M52 0 L38 46 L52 46 L30 104 L66 44 L50 44 L68 0 Z';

/** 효과 레이어. soft=true(저사양)면 입자 수를 절반으로, fixed=true 면 화면 전체에 고정 */
export function buildLayer(kind, { soft = false, fixed = false } = {}) {
  const root = h('div', { class: `wx-layer wx-${kind}${fixed ? ' wx-fixed' : ''}`, 'aria-hidden': 'true', dataset: { wx: kind } });
  const n = Math.round((COUNT[kind] || 0) * (soft ? 0.5 : 1));
  for (let i = 0; i < n; i += 1) {
    const p = h('i', { class: 'wx-p' });
    p.style.setProperty('--x', `${(rnd(i, 1) * 100).toFixed(1)}%`);
    p.style.setProperty('--d', `${(rnd(i, 2) * 3).toFixed(2)}s`);
    p.style.setProperty('--s', `${(0.55 + rnd(i, 3) * 0.9).toFixed(2)}`);
    p.style.setProperty('--y', `${(rnd(i, 4) * 70).toFixed(0)}%`);
    root.append(p);
  }
  if (kind === 'rain' || kind === 'storm') for (let i = 0; i < 3; i += 1) { // 위쪽을 흘러가는 먹구름
    const c = h('i', { class: 'wx-c' }); c.style.setProperty('--x', `${i * 38 - 20}%`); c.style.setProperty('--d', `${-i * 17}s`); c.style.setProperty('--s', `${(0.9 + i * 0.25).toFixed(2)}`); root.append(c);
  }
  if (kind === 'storm') {
    root.append(h('i', { class: 'wx-flash' }));
    const ns = 'http://www.w3.org/2000/svg';
    for (let i = 0; i < 2; i += 1) {
      const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 100 104'); svg.setAttribute('class', 'wx-bolt'); svg.style.setProperty('--x', `${22 + i * 46}%`); svg.style.setProperty('--d', `${i * 3.4}s`);
      const path = document.createElementNS(ns, 'path'); path.setAttribute('d', BOLT); svg.append(path); root.append(svg);
    }
  }
  if (kind === 'sun' || kind === 'hot') { root.append(h('i', { class: 'wx-sun' }, h('b', { class: 'wx-rays' }))); if (kind === 'hot') root.append(h('i', { class: 'wx-heat' })); }
  if (kind === 'night') root.append(h('i', { class: 'wx-moon' }));
  return root;
}

/** host 안에 효과 레이어를 붙인다. 반환: 해제 함수. getMe() = {lat,lng}|null, fetchW(lat,lng) → {code,day,temp} */
export function mountWeatherFx(host, { getMe, fetchW, fixed = false }) {
  if (!wxAllowed()) return () => {};
  let layer = null; let dead = false;
  const soft = document.documentElement.classList.contains('lite');
  (async () => {
    const me = getMe(); if (!me || !Number.isFinite(me.lat) || !Number.isFinite(me.lng)) return;
    const w = await fetchW(me.lat, me.lng).catch(() => null); if (dead || !w) return;
    const kind = fixed ? wxScene(w) : (wxKind(w.code) || wxScene(w)); if (!kind) return;
    layer = buildLayer(kind, { soft, fixed }); host.append(layer);
  })();
  return () => { dead = true; layer?.remove(); };
}
