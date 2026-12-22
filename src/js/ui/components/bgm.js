// v6.14.5: 메인(로그인) 페이지 배경음악 = 가사가 들어 있는 영상(assets/audio/bgm2.mp4)을 작은 창으로 바로 재생한다.
// 영상 파일이 있을 때만 나타난다. 브라우저 자동재생 제한: 소리 있는 재생이 막히면 소리 없이 먼저 재생하고, 첫 터치/클릭/키 입력에서 소리를 켠다.
// 영상을 누르면 소리 켜기/끄기, ⤢ 는 전체화면, – 는 작은 썸네일로 줄이기. 선택(켜기/끄기·작게)은 기억한다. 페이지를 떠나면 서서히 줄이며 멈춘다.
import { h } from '../../utils/dom.js';
import { t } from '../../i18n/index.js';
import { load, save } from '../../utils/storage.js';

export const BGM_SRC = 'assets/audio/bgm2.mp4';
export const BGM_POSTER = 'assets/audio/bgm2-poster.webp';
const VOL = 0.5;
export const BGM_TITLE = '삐삐에서 친구를 보아요';

/** opts.loggedIn: 로그인한 사용자(폰에서도 처음부터 보통 크기). 로그인 전 폰은 로그인 버튼을 가리지 않게 작은 썸네일로 시작 */
export function createBgm(opts = {}) {
  let want = load('bgm', 'on') !== 'off'; // 사용자가 끈 적이 없으면 켜짐
  let gone = false; let fadeT = null; let armed = false; let silent = false;
  const media = h('video', { class: 'bgm-video', loop: true, preload: 'none', playsinline: true, poster: BGM_POSTER, 'aria-label': BGM_TITLE, tabindex: '0', role: 'button' });
  media.playsInline = true; media.disablePictureInPicture = true;
  const ic = h('span', { class: 'bgm-ic', 'aria-hidden': 'true' });
  const knob = h('i', { class: 'bgm-knob' }); const fillEl = h('i', { class: 'bgm-fill' });
  const prog = h('div', { class: 'bgm-prog', role: 'slider', 'aria-label': BGM_TITLE, 'aria-valuemin': '0', 'aria-valuemax': '100', tabindex: '0' }, fillEl, knob);
  const full = h('button', { class: 'bgm-fs', type: 'button', text: '⤢' });
  const mini = h('button', { class: 'bgm-min', type: 'button', text: '–' });
  const card = h('div', { class: 'bgm-card' }, media, ic, prog, full, mini);
  const el = h('div', { class: 'bgm-wrap', hidden: true }, card);
  const pref = load('bgmMin', null); // 저장된 선택이 없으면: 로그인 전 폰만 작게, 그 밖에는 보통 크기(– 로 줄임)
  let compact = pref == null ? (!opts.loggedIn && innerWidth < 640) : pref === 'on';

  const paint = () => {
    const sound = want && !media.paused && !silent;
    el.classList.toggle('playing', !media.paused); card.classList.toggle('compact', compact);
    card.classList.toggle('paused', media.paused); card.classList.toggle('silent', !media.paused && silent);
    const lb = t(sound ? 'bgm.mute' : 'bgm.play'); media.title = lb; media.setAttribute('aria-label', `${BGM_TITLE} — ${lb}`);
    const fl = t('bgm.view'); full.title = fl; full.setAttribute('aria-label', fl);
    mini.textContent = compact ? '♪' : '–'; mini.setAttribute('aria-label', compact ? 'expand' : 'minimize');
  };
  const tick = () => { const d = media.duration; const r = d > 0 ? media.currentTime / d : 0; const pc = (r * 100).toFixed(1) + '%'; fillEl.style.width = pc; knob.style.left = pc; prog.setAttribute('aria-valuenow', String(Math.round(r * 100))); };
  media.addEventListener('timeupdate', tick);
  const seekTo = (x) => { const b = prog.getBoundingClientRect(); const d = media.duration; if (d > 0 && b.width) { media.currentTime = Math.max(0, Math.min(1, (x - b.left) / b.width)) * d; tick(); } };
  prog.addEventListener('pointerdown', (e) => { seekTo(e.clientX); const mv = (ev) => seekTo(ev.clientX); const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); }; addEventListener('pointermove', mv); addEventListener('pointerup', up); });
  prog.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') media.currentTime += 5; else if (e.key === 'ArrowLeft') media.currentTime -= 5; });
  mini.addEventListener('click', () => { compact = !compact; save('bgmMin', compact ? 'on' : 'off'); paint(); });
  full.addEventListener('click', () => { try { if (media.requestFullscreen) media.requestFullscreen(); else if (media.webkitEnterFullscreen) media.webkitEnterFullscreen(); } catch { /* 지원 안 함 */ } });
  media.addEventListener('play', paint); media.addEventListener('pause', paint);
  // v6.14.9: 전체 화면을 닫은 뒤 아이패드 사파리가 화면 높이(dvh)·스크롤 위치를 예전 값으로 남겨 상단 헤더가 가려지는 일이 있다 → 닫는 순간부터 몇 차례 맞춰 준다
  const fsOpen = () => Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  const fixView = () => {
    const run = () => { if (gone) return; try { scrollTo(0, 0); document.documentElement.scrollTop = 0; document.body.scrollTop = 0; dispatchEvent(new Event('resize')); } catch { /* 무시 */ } };
    run(); for (const ms of [120, 450, 1000]) setTimeout(run, ms);
  };
  const onFs = () => { if (!fsOpen()) fixView(); };
  document.addEventListener('fullscreenchange', onFs); document.addEventListener('webkitfullscreenchange', onFs);
  media.addEventListener('webkitendfullscreen', fixView);
  const fade = (to, ms, done) => {
    clearInterval(fadeT); const from = media.volume; const t0 = performance.now();
    fadeT = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / ms); media.volume = Math.max(0, Math.min(1, from + (to - from) * k)); if (k >= 1) { clearInterval(fadeT); done?.(); } }, 50);
  };
  const unmute = () => { silent = false; media.muted = false; media.volume = 0; fade(VOL, 900); paint(); };
  // 소리 있는 재생 → 막히면 소리 없는 재생(영상은 바로 움직임) + 첫 동작에서 소리 켜기
  const play = () => {
    if (gone || !want || document.hidden) return;
    silent = false; media.muted = false; media.volume = 0;
    const r = media.play();
    const loud = () => { fade(VOL, 1400); paint(); };
    const quiet = () => { if (gone) return; silent = true; media.muted = true; const r2 = media.play(); arm(); paint(); if (r2 && r2.catch) r2.catch(() => { silent = false; paint(); }); };
    if (r && r.then) r.then(loud).catch(quiet); else loud();
  };
  const stop = (ms = 500) => { silent = false; if (media.paused) { paint(); return; } fade(0, ms, () => { media.pause(); paint(); }); };
  const onGesture = (e) => { if (card.contains(e.target)) return; disarm(); if (silent && !media.paused) unmute(); else play(); };
  const arm = () => { if (armed || gone) return; armed = true; for (const ev of ['pointerdown', 'keydown', 'touchstart']) document.addEventListener(ev, onGesture, { capture: true, passive: true }); };
  const disarm = () => { if (!armed) return; armed = false; for (const ev of ['pointerdown', 'keydown', 'touchstart']) document.removeEventListener(ev, onGesture, { capture: true }); };
  const onVis = () => { if (document.hidden) { if (!media.paused) media.pause(); } else if (want) play(); };

  // 영상(또는 카드)을 누르면: 소리 없이 재생 중 → 소리 켜기 / 소리 나는 중 → 끄기 / 멈춤 → 켜기
  const toggle = () => {
    disarm();
    if (!media.paused && silent) { want = true; save('bgm', 'on'); unmute(); return; }
    if (want && !media.paused) { want = false; save('bgm', 'off'); stop(300); }
    else { want = true; save('bgm', 'on'); play(); }
    paint();
  };
  media.addEventListener('click', toggle);
  ic.addEventListener('click', toggle);
  media.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
  document.addEventListener('visibilitychange', onVis);

  // 영상이 실제로 있을 때만 사용(없으면 아무것도 만들지 않음 — 파일을 넣기 전에도 화면이 깨지지 않게)
  fetch(BGM_SRC, { method: 'HEAD' }).then((r) => {
    if (gone || !r.ok) return;
    media.src = BGM_SRC; media.preload = 'metadata';
    el.hidden = false; paint();
    if (want) play();
  }).catch(() => { /* 오프라인 등: 조용히 포기 */ });

  return {
    el,
    destroy() {
      gone = true; disarm(); document.removeEventListener('fullscreenchange', onFs); document.removeEventListener('webkitfullscreenchange', onFs); document.removeEventListener('visibilitychange', onVis); clearInterval(fadeT);
      const a = media;
      if (!a.paused) { fade(0, 500, () => { a.pause(); a.removeAttribute('src'); a.load(); }); setTimeout(() => { try { a.pause(); } catch { /* */ } }, 700); }
      el.remove();
    },
  };
}
