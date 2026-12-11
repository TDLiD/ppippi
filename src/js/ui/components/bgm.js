// v6.0.11: 메인(로그인) 페이지 배경음악. 음원 파일 assets/audio/bgm.mp3 가 있을 때만 버튼이 나타나고,
// 브라우저 자동재생 제한 때문에 첫 터치/클릭/키 입력에서 재생을 시작한다. 선택(켜기/끄기)은 기억한다. 페이지를 떠나면 서서히 줄이며 멈춘다.
import { h } from '../../utils/dom.js';
import { t } from '../../i18n/index.js';
import { load, save } from '../../utils/storage.js';

export const BGM_SRC = 'assets/audio/bgm.mp3';
const VOL = 0.4;

export function createBgm() {
  let want = load('bgm', 'on') !== 'off'; // 사용자가 끈 적이 없으면 켜짐
  let gone = false; let fadeT = null; let armed = false;
  const audio = h('audio', { loop: true, preload: 'none', hidden: true });
  const btn = h('button', { class: 'bgm-btn', type: 'button', hidden: true });
  const el = h('div', { class: 'bgm-wrap' }, audio, btn);

  const paint = () => {
    const on = want && !audio.paused;
    btn.classList.toggle('on', on); btn.textContent = on ? '🎵' : '🔇';
    btn.setAttribute('aria-pressed', String(on)); const lb = t(on ? 'bgm.mute' : 'bgm.play'); btn.title = lb; btn.setAttribute('aria-label', lb);
  };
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
    audio.src = BGM_SRC; audio.preload = 'auto'; btn.hidden = false; paint();
    if (want) play();
  }).catch(() => { /* 오프라인 등: 조용히 포기 */ });

  return {
    el,
    destroy() { gone = true; disarm(); document.removeEventListener('visibilitychange', onVis); clearInterval(fadeT); const a = audio; if (!a.paused) { fade(0, 500, () => { a.pause(); a.removeAttribute('src'); a.load(); }); setTimeout(() => { try { a.pause(); } catch { /* */ } }, 700); } el.remove(); },
  };
}
