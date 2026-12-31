// v6.23.0 자동 회전 화면(덱): 긴 페이지를 기능별 화면으로 나눠 4초마다 다음 화면이 아래에서 올라온다. 끝나면 처음으로 돌아가 계속 돈다.
//  · effect 'neon'(첫 화면): 네온 수평선이 아래에서 위로 지나가며 새 화면을 드러낸다(v6.24.0, 이전 'stack' 대체)
//  · effect 'mist'(대시보드): 앞 화면이 안개 속으로 흐려지고 새 화면이 안개가 걷히듯 나타난다(v6.23.1, 이전 'cube' 대체)
//  · 멈춤: 마우스가 브라우저 안에 있을 때 / 터치·휠·키보드 조작 뒤 8초 / 글 입력 중 / 창이 열린 때 / 숨은 탭 / 일시정지 단추
//  · 화면 높이에 다 들어가지 않는 묶음은 자동으로 여러 화면으로 나눈다(기기마다 화면 수가 다르다)
//  · 모션 줄이기·간단 모드에서는 만들지 않는다(예전처럼 이어진 페이지)
import { h } from '../utils/dom.js';
import { load, save } from '../utils/storage.js';
import { t } from '../i18n/index.js';

export const DWELL_MS = 4000; export const TOUCH_HOLD_MS = 8000; const ANIM_MS = { neon: 1300, mist: 1500 }; const TICK_MS = 200;

export const deckAllowed = () => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches && !document.documentElement.dataset.simple;
/** 다음 화면 번호(빈 화면은 건너뛰고 끝에서 처음으로 돈다). 갈 곳이 없으면 -1 */
export function nextIndex(cur, dir, usable) {
  const n = usable.length;
  for (let k = 1; k < n; k += 1) { const i = (((cur + dir * k) % n) + n) % n; if (usable[i]) return i; }
  return -1;
}
/** 화면에 맞추는 배율: 조금(기본 12%까지) 넘치면 줄여서 맞추고, 많이 넘치면 줄이지 않는다(글씨가 작아지지 않게) → 나누거나 화면 안에서 스크롤 */
export const fitZoom = (need, avail, min = 0.88) => (need <= avail || avail <= 0 ? 1 : avail / need >= min ? Math.floor((avail / need) * 100) / 100 : 1);

/**
 * @param el     덱이 될 요소(이미 화면에 붙어 있어야 한다)
 * @param groups () => [{ items: Element[], cls?: string, keep?: boolean }] — 지금 화면 폭에 맞는 기능별 묶음
 * @param hold   () => boolean — 추가 멈춤 조건
 */
export function createDeck(el, { effect = 'neon', slideClass = '', groups, hold = () => false } = {}) {
  const view = el.parentElement; let slides = []; let cur = 0; let busy = false; let dead = false;
  let mouseIn = false; let touchedAt = 0; let waited = 0; let off = load('deckOff', false) === true; let lastW = 0; const born = Date.now(); let seen = new WeakMap();
  el.classList.add('deck', `deck-${effect}`); view.classList.add('has-deck');
  const dots = h('div', { class: 'deck-dots' });
  const pauseBtn = h('button', { class: 'deck-pause', type: 'button', onclick: () => { off = !off; save('deckOff', off); waited = 0; paintBar(); } });
  const bar = h('nav', { class: 'deck-bar', 'aria-label': t('deck.nav') }, pauseBtn, dots);
  el.append(h('div', { class: effect === 'mist' ? 'deck-veil deck-fog' : 'deck-veil deck-neonline', 'aria-hidden': 'true' }));
  el.append(bar);

  const typing = () => { const a = document.activeElement; return !!a && el.contains(a) && (/^(TEXTAREA|SELECT)$/.test(a.tagName) || (a.tagName === 'INPUT' && a.type !== 'checkbox')); };
  const touching = () => Date.now() - touchedAt < TOUCH_HOLD_MS;
  const paused = () => off || mouseIn || document.hidden || touching() || typing() || hold() || !!document.querySelector('dialog[open], [aria-modal="true"]:not([hidden])');
  const usable = () => slides.map((s) => [...s.children].some((c) => c.offsetHeight > 0));

  function paintBar() {
    const u = usable(); const count = u.filter(Boolean).length; bar.hidden = count < 2;
    pauseBtn.textContent = off ? '▶' : '❚❚'; pauseBtn.setAttribute('aria-label', t(off ? 'deck.play' : 'deck.pause')); pauseBtn.title = t(off ? 'deck.play' : 'deck.pause');
    let k = 0;
    dots.replaceChildren(...slides.map((_, i) => { if (!u[i]) return null; k += 1; return h('button', { class: `deck-dot${i === cur ? ' on' : ''}`, type: 'button', 'aria-label': t('deck.go', { n: k }), 'aria-current': i === cur ? 'true' : null, onclick: () => { touchedAt = Date.now(); go(i, i >= cur ? 1 : -1); } }); }).filter(Boolean));
  }
  const mkSlide = (g) => { const s = h('div', { class: `deck-slide ${slideClass} ${g.cls || ''}` }); s.append(...g.items); el.insertBefore(s, el.querySelector(':scope > .deck-veil') || bar); return s; };
  const needOf = (s) => { s.style.removeProperty('--fit'); return s.scrollHeight; };

  /** 묶음 → 화면. 넘치는 묶음은 뒤쪽 항목부터 새 화면으로 넘긴다 */
  function layout() {
    if (dead || busy || !el.clientHeight) return;
    const keepItem = slides[cur]?.firstElementChild; const act = document.activeElement; const tops = slides.map((s) => s.scrollTop);
    const old = slides; slides = []; lastW = el.clientWidth;
    const queue = groups().map((g) => ({ ...g, items: g.items.filter(Boolean) }));
    while (queue.length) {
      const g = queue.shift(); if (!g.items.length) continue;
      const s = mkSlide(g); const rest = [];
      if (!g.keep) while (s.children.length > 1 && fitZoom(needOf(s), s.clientHeight) === 1 && s.scrollHeight > s.clientHeight + 1) { const x = s.lastElementChild; x.remove(); rest.unshift(x); }
      if (rest.length) queue.unshift({ items: rest });
      s.dataset.min = g.keep ? '0.78' : '0.88'; slides.push(s);
    }
    old.forEach((s) => s.remove());
    const at = keepItem ? slides.findIndex((s) => s.contains(keepItem)) : 0; cur = Math.max(0, at);
    if (!usable()[cur]) cur = Math.max(0, nextIndex(cur, 1, usable()));
    slides.forEach((s, i) => { s.classList.toggle('is-on', i === cur); const min = Number(s.dataset.min); let z = fitZoom(needOf(s), s.clientHeight, min); if (z < 1) { do { s.style.setProperty('--fit', z.toFixed(2)); z -= 0.02; } while (s.scrollHeight > s.clientHeight + 1 && z >= min - 0.03); } s.scrollTop = i === cur && tops.length === slides.length ? tops[i] : 0; });
    if (act && act !== document.activeElement && el.contains(act)) act.focus({ preventScroll: true });
    ro?.disconnect(); if (ro) for (const s of slides) for (const c of s.children) { seen.set(c, Math.round(c.getBoundingClientRect().height)); ro.observe(c); }
    paintBar();
  }

  /** 다음 화면의 사진을 미리 받아 둔다 — 넘어온 뒤에 사진이 뒤늦게 뜨며 깜빡이지 않게 */
  const warm = (i) => { const s = slides[i]; if (!s || s.dataset.warm) return; s.dataset.warm = '1'; s.querySelectorAll('img[loading="lazy"]').forEach((m) => { m.loading = 'eager'; }); };

  function go(i, dir = 1) {
    if (dead || busy || i < 0 || i === cur || !slides[i]) return false;
    const a = slides[cur]; const b = slides[i]; busy = true; waited = 0; cur = i; b.scrollTop = 0; warm(i);
    const d = dir > 0 ? 'up' : 'down'; a.classList.add(`out-${d}`); b.classList.add('is-on', `in-${d}`); el.classList.add('moving', `mv-${d}`); paintBar();
    // 새 화면의 애니메이션이 실제로 끝난 뒤 정리한다(느린 기기에서 중간에 끊겨 튀지 않게). 신호가 안 오면 시간으로 마무리
    let ft = 0;
    const end = (e) => { if (e && e.target !== b) return; clearTimeout(ft); b.removeEventListener('animationend', end); a.classList.remove('is-on', `out-${d}`); b.classList.remove(`in-${d}`); el.classList.remove('moving', `mv-${d}`); busy = false; };
    b.addEventListener('animationend', end); ft = setTimeout(end, ANIM_MS[effect] + 700);
    return true;
  }
  const step = (dir) => go(nextIndex(cur, dir, usable()), dir);

  const timer = setInterval(() => {
    if (paused()) { waited = 0; return; } // 멈췄다가 풀리면 다시 4초를 채운다
    if (busy) return; waited += TICK_MS; if (waited === 1000) warm(nextIndex(cur, 1, usable())); if (waited >= DWELL_MS) step(1);
  }, TICK_MS);

  // ── 조작 ── 마우스가 브라우저 안에 있으면 멈추고, 밖으로 나가면 다시 돈다
  const root = document.documentElement;
  const onMove = (e) => { if (e.pointerType === 'mouse') mouseIn = true; };
  const onLeave = () => { mouseIn = false; };
  const room = (dir) => { const s = slides[cur]; return dir > 0 ? s.scrollTop + s.clientHeight < s.scrollHeight - 2 : s.scrollTop > 2; };
  let wheelAt = 0; let wheelLock = 0;
  const onWheel = (e) => {
    if (e.ctrlKey || Math.abs(e.deltaY) < Math.abs(e.deltaX) || !slides[cur]) return;
    const now = Date.now(); const idle = now - wheelAt > 160; wheelAt = now; touchedAt = now; const dir = e.deltaY > 0 ? 1 : -1;
    if (!busy && room(dir)) { wheelLock = now + 250; return; } // 화면 안에 더 볼 내용이 있으면 먼저 스크롤
    e.preventDefault(); if (!busy && now > wheelLock && (idle || now > wheelLock + 900) && Math.abs(e.deltaY) > 4) { wheelLock = now + ANIM_MS[effect]; step(dir); }
  };
  let ts = null;
  const onTs = (e) => { touchedAt = Date.now(); const p = e.touches[0]; ts = e.touches.length === 1 && !e.target.closest('canvas, input, textarea, select') ? { x: p.clientX, y: p.clientY, up: !room(1), down: !room(-1) } : null; };
  const onTe = (e) => { touchedAt = Date.now(); if (!ts) return; const p = e.changedTouches[0]; const dy = p.clientY - ts.y; const dx = p.clientX - ts.x; if (Math.abs(dy) > 56 && Math.abs(dy) > Math.abs(dx) * 1.4) { if (dy < 0 && ts.up) step(1); else if (dy > 0 && ts.down) step(-1); } ts = null; };
  const onKey = (e) => { if (typing() || e.altKey || e.ctrlKey || e.metaKey) return; if (el.contains(document.activeElement)) touchedAt = Date.now(); if (e.key === 'PageDown' || e.key === 'PageUp') { e.preventDefault(); touchedAt = Date.now(); step(e.key === 'PageDown' ? 1 : -1); } };
  document.addEventListener('pointermove', onMove, { passive: true }); root.addEventListener('mouseleave', onLeave);
  el.addEventListener('wheel', onWheel, { passive: false }); el.addEventListener('touchstart', onTs, { passive: true }); el.addEventListener('touchend', onTe, { passive: true }); document.addEventListener('keydown', onKey);

  // ── 크기 변화 ── 내용이 늦게 도착하거나(날씨·추천) 화면을 돌리면 다시 나눈다. 사용자가 만지는 중에는 건드리지 않는다
  let lt = 0;
  const later = (ms) => { clearTimeout(lt); lt = setTimeout(() => { const wide = el.clientWidth !== lastW; if (busy || ((typing() || touching() || (mouseIn && Date.now() - born > 6000)) && !wide)) { later(1000); return; } layout(); }, ms); };
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver((es) => { let ch = false; for (const e of es) { const v = Math.round(e.target.getBoundingClientRect().height); if (seen.has(e.target) && Math.abs(seen.get(e.target) - v) > 3) ch = true; seen.set(e.target, v); } if (ch) later(300); }) : null;
  const onResize = () => later(200); addEventListener('resize', onResize);
  layout();
  return { layout, step, go, get index() { return cur; }, get count() { return slides.length; },
    destroy() { dead = true; clearInterval(timer); clearTimeout(lt); ro?.disconnect(); seen = new WeakMap(); view.classList.remove('has-deck'); document.removeEventListener('pointermove', onMove); root.removeEventListener('mouseleave', onLeave); document.removeEventListener('keydown', onKey); removeEventListener('resize', onResize); } };
}
