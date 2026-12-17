// v6.0.11: 메인(로그인) 페이지 배경음악. 음원 파일 assets/audio/bgm.mp3 가 있을 때만 버튼이 나타나고,
// 브라우저 자동재생 제한 때문에 첫 터치/클릭/키 입력에서 재생을 시작한다. 선택(켜기/끄기)은 기억한다. 페이지를 떠나면 서서히 줄이며 멈춘다.
import { h } from '../../utils/dom.js';
import { t } from '../../i18n/index.js';
import { load, save } from '../../utils/storage.js';
import { avatarEl } from '../avatar.js';
import { randomPortraitCode } from '../portraits.js';

export const BGM_SRC = 'assets/audio/bgm.mp3';
const VOL = 0.4;
// 플레이어 카드에 표시되는 곡 정보(필요하면 여기서 고치세요)
export const BGM_TITLE = '꿈꾸던 어른이 되었나요';
export const BGM_SUB = '아이유 AI COVER · 원곡 머무르';
const BARS = 44;
const EQ_SRC = 'assets/audio/bgm-eq.json'; // 음원에서 미리 뽑은 주파수 세기(없으면 물결 모양 가짜 움직임으로 대체)

/** opts.avatar: 로그인한 사용자의 프로필 아바타 코드(없으면 아바타 목록에서 무작위), opts.uid: 사진 아바타용 */
export function createBgm(opts = {}) {
  let want = load('bgm', 'on') !== 'off'; // 사용자가 끈 적이 없으면 켜짐
  let gone = false; let fadeT = null; let armed = false;
  const audio = h('audio', { loop: true, preload: 'none', hidden: true });
  // 카드: [앨범 썸네일(재생/정지)] [제목·부제 / 이퀄라이저 / 진행 바]
  const eq = h('canvas', { class: 'bgm-eq', 'aria-hidden': 'true' });
  const knob = h('i', { class: 'bgm-knob' }); const fillEl = h('i', { class: 'bgm-fill' });
  const prog = h('div', { class: 'bgm-prog', role: 'slider', 'aria-label': BGM_TITLE, 'aria-valuemin': '0', 'aria-valuemax': '100', tabindex: '0' }, fillEl, knob);
  const btn = h('button', { class: 'bgm-art', type: 'button' }, avatarEl(opts.avatar || randomPortraitCode(), 'bgm-av', opts.uid), h('span', { class: 'bgm-ic', 'aria-hidden': 'true' }));
  const mini = h('button', { class: 'bgm-min', type: 'button', text: '–' });
  const card = h('div', { class: 'bgm-card' }, btn,
    h('div', { class: 'bgm-meta' }, h('b', { class: 'bgm-t', text: BGM_TITLE }), h('small', { class: 'bgm-s', text: BGM_SUB }), eq, prog), mini);
  const el = h('div', { class: 'bgm-wrap', hidden: true }, audio, card);
  const pref = load('bgmMin', null); // 저장된 선택이 없으면 폰(좁은 화면)에서는 작게(썸네일만) 시작 — 로그인 버튼을 가리지 않게
  let compact = pref == null ? innerWidth < 640 : pref === 'on';

  // ── 이퀄라이저: 곡 재생 위치에 맞춰 막대가 오르내리고, 꼭대기에 점선 표시(피크)가 천천히 떨어진다 ──
  const ctx2 = eq.getContext('2d'); let env = null; let raf = 0; let W = 0; let H = 0;
  const val = new Float32Array(BARS); const peak = new Float32Array(BARS);
  const rest = (i) => 0.16 + 0.12 * Math.abs(Math.sin(i * 0.55) * Math.cos(i * 0.21));
  for (let i = 0; i < BARS; i++) { val[i] = rest(i); peak[i] = val[i]; }
  fetch(EQ_SRC).then((r) => (r.ok ? r.json() : null)).then((j) => {
    if (!j || !j.data || j.bands !== BARS) return;
    const bin = atob(j.data); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    env = { fps: j.fps, n: j.n, a };
  }).catch(() => {});
  const fit = () => { const dpr = Math.min(2, devicePixelRatio || 1); const w = eq.clientWidth; const hh = eq.clientHeight; if (!w || !hh) return false; if (eq.width !== Math.round(w * dpr)) { eq.width = Math.round(w * dpr); eq.height = Math.round(hh * dpr); } W = eq.width; H = eq.height; return true; };
  const target = (i, tm) => {
    if (env) { const f = tm * env.fps; const k = Math.floor(f) % env.n; const k2 = (k + 1) % env.n; const fr = f - Math.floor(f); return (env.a[k * BARS + i] * (1 - fr) + env.a[k2 * BARS + i] * fr) / 255; }
    return 0.2 + 0.8 * (0.5 + 0.5 * Math.sin(tm * 5.2 - i * 0.55)) * (0.55 + 0.45 * Math.sin(tm * 1.7 + i * 0.23)); // 음원 분석 파일이 없을 때: 물결
  };
  const draw = () => {
    if (!fit()) return;
    ctx2.clearRect(0, 0, W, H);
    const pitch = W / BARS; const bw = Math.max(2, pitch * 0.52); const mid = H / 2; const cap = Math.max(1.5, H * 0.045); const maxH = H - cap * 4;
    for (let i = 0; i < BARS; i++) {
      const v = val[i]; const bh = Math.max(bw, v * maxH); const x = i * pitch + (pitch - bw) / 2;
      // 크면 흰색, 작으면 따뜻한 황금색
      const k = Math.min(1, Math.max(0, (v - 0.35) / 0.4)); const r = 246 + 9 * k; const g = 205 + 50 * k; const bl = 130 + 105 * k;
      ctx2.fillStyle = `rgb(${r | 0},${g | 0},${bl | 0})`;
      ctx2.beginPath(); ctx2.roundRect ? ctx2.roundRect(x, mid - bh / 2, bw, bh, bw / 2) : ctx2.rect(x, mid - bh / 2, bw, bh); ctx2.fill();
      const ph = Math.max(bw, peak[i] * maxH);
      if (ph > bh + cap * 1.5) { ctx2.fillStyle = 'rgba(255,240,210,.75)'; ctx2.fillRect(x, mid - ph / 2 - cap * 1.6, bw, cap); ctx2.fillRect(x, mid + ph / 2 + cap * 0.6, bw, cap); }
    }
  };
  let last = 0;
  const frame = (now) => {
    raf = 0; const dt = Math.min(0.1, (now - last) / 1000 || 0.016); last = now;
    const playing = want && !audio.paused; const tm = audio.currentTime;
    let moving = false;
    for (let i = 0; i < BARS; i++) {
      const tg = playing ? target(i, tm) : rest(i);
      const kk = tg > val[i] ? 1 - Math.exp(-dt * 38) : 1 - Math.exp(-dt * (playing ? 9 : 5)); // 빠르게 올라가고 천천히 내려옴
      val[i] += (tg - val[i]) * kk;
      peak[i] = Math.max(val[i], peak[i] - dt * 0.35);
      if (Math.abs(tg - val[i]) > 0.004 || peak[i] - val[i] > 0.004) moving = true;
    }
    draw();
    if ((playing || moving) && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const kick = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };

  const paint = () => {
    const on = want && !audio.paused;
    el.classList.toggle('playing', on); card.classList.toggle('compact', compact);
    btn.setAttribute('aria-pressed', String(on)); const lb = t(on ? 'bgm.mute' : 'bgm.play'); btn.title = lb; btn.setAttribute('aria-label', lb);
    kick();
    mini.textContent = compact ? '♪' : '–'; mini.setAttribute('aria-label', compact ? 'expand' : 'minimize');
  };
  const tick = () => { const d = audio.duration; const r = d > 0 ? audio.currentTime / d : 0; const pc = (r * 100).toFixed(1) + '%'; fillEl.style.width = pc; knob.style.left = pc; prog.setAttribute('aria-valuenow', String(Math.round(r * 100))); };
  audio.addEventListener('timeupdate', tick);
  const seekTo = (x) => { const b = prog.getBoundingClientRect(); const d = audio.duration; if (d > 0 && b.width) { audio.currentTime = Math.max(0, Math.min(1, (x - b.left) / b.width)) * d; tick(); } };
  prog.addEventListener('pointerdown', (e) => { seekTo(e.clientX); const mv = (ev) => seekTo(ev.clientX); const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); }; addEventListener('pointermove', mv); addEventListener('pointerup', up); });
  prog.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') audio.currentTime += 5; else if (e.key === 'ArrowLeft') audio.currentTime -= 5; });
  mini.addEventListener('click', () => { compact = !compact; save('bgmMin', compact ? 'on' : 'off'); paint(); });
  audio.addEventListener('play', paint); audio.addEventListener('pause', paint);
  new ResizeObserver(() => draw()).observe(eq);
  const fade = (to, ms, done) => {
    clearInterval(fadeT); const from = audio.volume; const t0 = performance.now();
    fadeT = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / ms); audio.volume = Math.max(0, Math.min(1, from + (to - from) * k)); if (k >= 1) { clearInterval(fadeT); done?.(); } }, 50);
  };
  const play = () => {
    if (gone || !want || document.hidden) return;
    audio.volume = 0;
    const r = audio.play();
    if (r && r.then) r.then(() => { fade(VOL, 1400); paint(); }).catch(() => arm()); else { fade(VOL, 1400); paint(); }
  };
  const stop = (ms = 500) => { if (audio.paused) { paint(); return; } fade(0, ms, () => { audio.pause(); paint(); }); };
  // 자동재생이 막힌 경우: 사용자의 첫 동작에서 시작(버튼 자신을 누른 동작은 제외 — 그건 토글이 처리)
  const onGesture = (e) => { if (btn.contains(e.target)) return; disarm(); play(); };
  const arm = () => { if (armed || gone) return; armed = true; for (const ev of ['pointerdown', 'keydown', 'touchstart']) document.addEventListener(ev, onGesture, { capture: true, passive: true }); };
  const disarm = () => { if (!armed) return; armed = false; for (const ev of ['pointerdown', 'keydown', 'touchstart']) document.removeEventListener(ev, onGesture, { capture: true }); };
  const onVis = () => { if (document.hidden) { if (!audio.paused) audio.pause(); } else if (want) play(); };

  btn.addEventListener('click', () => {
    disarm();
    if (want && !audio.paused) { want = false; save('bgm', 'off'); stop(300); }
    else { want = true; save('bgm', 'on'); play(); }
    paint();
  });
  document.addEventListener('visibilitychange', onVis);

  // 음원이 실제로 있을 때만 사용(없으면 버튼도 만들지 않음 — 파일을 넣기 전에도 화면이 깨지지 않게)
  fetch(BGM_SRC, { method: 'HEAD' }).then((r) => {
    if (gone || !r.ok) return;
    audio.src = BGM_SRC; audio.preload = 'metadata'; // v6.14.0: 423KB 를 첫 화면에서 미리 받지 않고, 재생을 누를 때 받는다
    el.hidden = false; paint();
    if (want) play();
  }).catch(() => { /* 오프라인 등: 조용히 포기 */ });

  return {
    el,
    destroy() { gone = true; disarm(); document.removeEventListener('visibilitychange', onVis); clearInterval(fadeT); cancelAnimationFrame(raf); const a = audio; if (!a.paused) { fade(0, 500, () => { a.pause(); a.removeAttribute('src'); a.load(); }); setTimeout(() => { try { a.pause(); } catch { /* */ } }, 700); } el.remove(); },
  };
}
