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
// v6.13.6: 메인·대시보드(fixed)는 '확실히 보이게' 입자를 훨씬 많이, 구름은 실제 구름 모양으로
const COUNT_STRONG = { rain: 55, storm: 70, snow: 45, cloud: 0, fog: 0, night: 40 }; // v6.13.8: 정보가 가려지지 않게 입자는 가늘고 적게
const CLOUDS_STRONG = {}; // v6.13.8: 돌아다니는 구름 모양 제거 → 상단 사진 배경으로 대체
/** v6.13.8: 메인·대시보드 상단 사진 배경(작고 반투명, 아래로 갈수록 사라짐) */
const PH_FAMILY = { sun: 'sunny', hot: 'sunny', night: 'sunny', cloud: 'cloudy', fog: 'cloudy', rain: 'rain', storm: 'storm', snow: 'snow' };
export const WX_TODS = ['morning', 'noon', 'evening', 'night'];
/** 시간대: 해가 떠 있으면(day=1) 아침(~10시)·점심(11~14시)·오후(15시~) / 해가 졌으면 저녁·밤(night). hour 는 기기 현지 시각 */
export function wxTod(w, hour = new Date().getHours()) {
  if (w && w.day === 0) return 'night';
  if (hour >= 5 && hour < 11) return 'morning';
  if (hour >= 11 && hour < 15) return 'noon';
  if (hour >= 15 && hour < 19) return 'evening';
  return w && w.day === 1 ? 'evening' : 'night';
}
/** 날씨(종류)+시간대 → 상단 사진 파일 이름(assets/wx/<이름>.webp). 사진이 없는 조합은 가장 가까운 사진으로 */
export function wxPhoto(kind, tod) {
  const f = PH_FAMILY[kind]; if (!f) return '';
  let t = WX_TODS.includes(tod) ? tod : 'noon';
  if (kind === 'night') t = 'night';
  if (f === 'storm' && t === 'morning') t = 'noon';
  if (f === 'rain' && t === 'noon') t = 'morning';
  return `${f}-${t}`;
}
export const WX_KINDS = ['sun', 'hot', 'night', 'cloud', 'rain', 'storm', 'snow', 'fog'];
/** 주소창 ?wx=rain 처럼 효과를 미리 보기·점검용으로 강제할 수 있다(날씨 조회 없이) */
export function wxForced() { try { const v = new URLSearchParams(location.search).get('wx'); return WX_KINDS.includes(v) ? v : ''; } catch { return ''; } }
const rnd = (i, k) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); }; // 결정적 의사난수
const BOLT = 'M52 0 L38 46 L52 46 L30 104 L66 44 L50 44 L68 0 Z';

/** 효과 레이어. soft=true(저사양)면 입자 수를 절반으로, fixed=true 면 화면 전체에 고정 */
export function buildLayer(kind, { soft = false, fixed = false, tod = '' } = {}) {
  const root = h('div', { class: `wx-layer wx-${kind}${fixed ? ' wx-fixed' : ''}`, 'aria-hidden': 'true', dataset: { wx: kind } });
  const strong = fixed;
  const photo = strong ? wxPhoto(kind, tod) : '';
  if (photo) { const ph = h('i', { class: 'wx-photo' }); ph.style.backgroundImage = `url(assets/wx/${photo}.webp)`; ph.dataset.photo = photo; root.append(ph); } // 상단 사진 배경(날씨×시간대)
  const n = Math.round(((strong ? COUNT_STRONG : COUNT)[kind] || 0) * (soft ? 0.5 : 1));
  for (let i = 0; i < n; i += 1) {
    const p = h('i', { class: 'wx-p' });
    p.style.setProperty('--x', `${(rnd(i, 1) * 100).toFixed(1)}%`);
    p.style.setProperty('--d', `${(rnd(i, 2) * 3).toFixed(2)}s`);
    p.style.setProperty('--s', `${(0.55 + rnd(i, 3) * 0.9).toFixed(2)}`);
    p.style.setProperty('--y', `${(rnd(i, 4) * 70).toFixed(0)}%`);
    root.append(p);
  }
  if (strong && CLOUDS_STRONG[kind]) { // 하늘을 가로질러 돌아다니는 구름(흐림=회색, 비·천둥=먹구름)
    const k = Math.round(CLOUDS_STRONG[kind] * (soft ? 0.6 : 1)); const dark = kind !== 'cloud';
    for (let i = 0; i < k; i += 1) {
      const c = h('i', { class: `wx-cl ${dark ? 'wx-dark' : 'wx-grey'}` }, h('b'), h('u'));
      c.style.setProperty('--t', `${(1 + ((i * 17) % 38)).toFixed(0)}%`); c.style.setProperty('--s', `${(0.8 + rnd(i, 7) * 0.9).toFixed(2)}`);
      c.style.setProperty('--d', `${(-i * (60 / k) - rnd(i, 8) * 8).toFixed(1)}s`); c.style.setProperty('--r', i % 2 ? 'wx-roam-l' : 'wx-roam-r');
      root.append(c);
    }
  }
  if (false) for (let i = 0; i < (soft ? 8 : 16); i += 1) { // 바닥에 튀는 빗방울
    const sp = h('i', { class: 'wx-splash' }); sp.style.setProperty('--x', `${(rnd(i, 9) * 96 + 2).toFixed(1)}%`); sp.style.setProperty('--d', `${(rnd(i, 10) * 1.2).toFixed(2)}s`); root.append(sp);
  }
  if (!strong && (kind === 'rain' || kind === 'storm')) for (let i = 0; i < 3; i += 1) { // 위쪽을 흘러가는 먹구름
    const c = h('i', { class: 'wx-c' }); c.style.setProperty('--x', `${i * 38 - 20}%`); c.style.setProperty('--d', `${-i * 17}s`); c.style.setProperty('--s', `${(0.9 + i * 0.25).toFixed(2)}`); root.append(c);
  }
  if (kind === 'storm') {
    root.append(h('i', { class: 'wx-flash' }));
    const ns = 'http://www.w3.org/2000/svg';
    for (let i = 0; i < (strong ? 0 : 2); i += 1) { // 강한 모드는 사진 속 번개 + 상단 번쩍임
      const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 100 104'); svg.setAttribute('class', 'wx-bolt'); svg.style.setProperty('--x', `${strong ? 12 + i * 34 : 22 + i * 46}%`); svg.style.setProperty('--d', `${(i * 2.3 + 0.4).toFixed(1)}s`);
      const path = document.createElementNS(ns, 'path'); path.setAttribute('d', BOLT); svg.append(path); root.append(svg);
    }
  }
  if ((kind === 'sun' || kind === 'hot') && !strong) { root.append(h('i', { class: 'wx-sun' }, h('b', { class: 'wx-rays' }))); if (kind === 'hot') root.append(h('i', { class: 'wx-heat' })); }
  if (kind === 'hot' && strong) root.append(h('i', { class: 'wx-heat' }));
  if (kind === 'night') root.append(h('i', { class: 'wx-moon' }));
  return root;
}

/** host 안에 효과 레이어를 붙인다. 반환: 해제 함수. getMe() = {lat,lng}|null, fetchW(lat,lng) → {code,day,temp} */
export function mountWeatherFx(host, { getMe, fetchW, fixed = false }) {
  if (!wxAllowed()) return () => {};
  let layer = null; let dead = false; let timer = 0; let tries = 0;
  const soft = document.documentElement.classList.contains('lite');
  const show = (kind, tod) => { if (dead || !kind || layer) return; layer = buildLayer(kind, { soft, fixed, tod }); host.append(layer); };
  const forced = wxForced(); if (forced) { let ft = ''; try { ft = new URLSearchParams(location.search).get('tod') || ''; } catch { /* 무시 */ } show(forced, ft || wxTod(null)); return () => { dead = true; layer?.remove(); }; }
  // v6.13.6: 화면이 먼저 뜨고 위치가 나중에 잡히는 경우가 많아, 위치가 생길 때까지 1.5초마다(최대 약 1분) 다시 본다
  const attempt = async () => {
    if (dead || layer) return;
    const me = getMe();
    if (me && Number.isFinite(me.lat) && Number.isFinite(me.lng)) {
      const w = await fetchW(me.lat, me.lng).catch(() => null); if (dead) return;
      if (w) { const kind = fixed ? wxScene(w) : (wxKind(w.code) || wxScene(w)); show(kind, wxTod(w)); return; }
    }
    tries += 1; if (tries < 40) timer = setTimeout(attempt, tries < 10 ? 1500 : 4000);
  };
  attempt();
  return () => { dead = true; clearTimeout(timer); layer?.remove(); };
}
