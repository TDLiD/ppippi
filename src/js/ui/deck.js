// v6.23.0 자동 회전 화면(덱): 긴 페이지를 기능별 화면으로 나눠 4초마다 다음 화면이 아래에서 올라온다. 끝나면 처음으로 돌아가 계속 돈다.
//  · effect 'neon'(첫 화면): 네온 수평선이 아래에서 위로 지나가며 새 화면을 드러낸다(v6.24.0, 이전 'stack' 대체)
//  · effect 'mist'(대시보드): 앞 화면이 안개 속으로 흐려지고 새 화면이 안개가 걷히듯 나타난다(v6.23.1, 이전 'cube' 대체)
//  · v6.24.1 원칙: 사용자가 움직이면(손가락·휠·키보드·점) 이어진 '보통 페이지'처럼 스크롤되고, 전환 효과는 자동으로 넘어갈 때만 쓴다
//  · 멈춤: 마우스가 브라우저 안에 있을 때 / 손가락이 닿아 있는 동안 + 터치·관성 스크롤·휠·키보드 조작 뒤 5초 / 글 입력 중 / 창이 열린 때 / 숨은 탭 / 일시정지 단추
//  · 화면 높이에 다 들어가지 않는 묶음은 자동으로 여러 화면으로 나눈다(기기마다 화면 수가 다르다)
//  · 모션 줄이기·간단 모드에서는 만들지 않는다(예전처럼 이어진 페이지)
import { h } from '../utils/dom.js';
import { load, save } from '../utils/storage.js';
import { t } from '../i18n/index.js';

export const DWELL_MS = 4000; export const TOUCH_HOLD_MS = 5000; const ANIM_MS = { neon: 1300, mist: 1500 }; const TICK_MS = 200;

export const deckAllowed = () => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches && !document.documentElement.dataset.simple;
/** 다음 자동 전환 시각: 화면이 뜬 뒤 4초, 그리고 마지막 조작 뒤 5초가 모두 지나야 한다 */
export const nextAutoAt = (shownAt, actAt) => Math.max(shownAt + DWELL_MS, actAt + TOUCH_HOLD_MS);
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
  let mouseIn = false; let actAt = 0; let fingers = 0; let shownAt = Date.now(); let off = load('deckOff', false) === true; let lastW = 0; const born = Date.now(); let seen = new WeakMap();
  el.classList.add('deck', `deck-${effect}`); view.classList.add('has-deck');
  const box = h('div', { class: 'deck-scroll' }); el.append(box);
  const flow = (on) => el.classList.toggle('flow', on);
  const dots = h('div', { class: 'deck-dots' });
  const pauseBtn = h('button', { class: 'deck-pause', type: 'button', onclick: () => { off = !off; save('deckOff', off); shownAt = Date.now(); paintBar(); } });
  const bar = h('nav', { class: 'deck-bar', 'aria-label': t('deck.nav') }, pauseBtn, dots);
  el.append(h('div', { class: effect === 'mist' ? 'deck-veil deck-fog' : 'deck-veil deck-neonline', 'aria-hidden': 'true' }));
  el.append(bar);

  const typing = () => { const a = document.activeElement; return !!a && el.contains(a) && (/^(TEXTAREA|SELECT)$/.test(a.tagName) || (a.tagName === 'INPUT' && a.type !== 'checkbox')); };
  const touching = () => (fingers > 0 && Date.now() - actAt < 20000) || Date.now() - actAt < TOUCH_HOLD_MS;
  const paused = () => off || mouseIn || document.hidden || (fingers > 0 && touching()) || typing() || hold() || !!document.querySelector('dialog[open], [aria-modal="true"]:not([hidden])');
  const usable = () => slides.map((s) => [...s.children].some((c) => c.offsetHeight > 0));

  function paintBar() {
    const u = usable(); const count = u.filter(Boolean).length; bar.hidden = count < 2; slides.forEach((x, i) => x.classList.toggle('is-empty', !u[i]));
    pauseBtn.textContent = off ? '▶' : '❚❚'; pauseBtn.setAttribute('aria-label', t(off ? 'deck.play' : 'deck.pause')); pauseBtn.title = t(off ? 'deck.play' : 'deck.pause');
    let k = 0;
    dots.replaceChildren(...slides.map((_, i) => { if (!u[i]) return null; k += 1; return h('button', { class: `deck-dot${i === cur ? ' on' : ''}`, type: 'button', 'aria-label': t('deck.go', { n: k }), 'aria-current': i === cur ? 'true' : null, onclick: () => { actAt = Date.now(); if (!busy) glide(i); } }); }).filter(Boolean));
  }
  const mkSlide = (g) => { const s = h('div', { class: `deck-slide ${slideClass} ${g.cls || ''}` }); s.append(...g.items); box.append(s); return s; };
  const needOf = (s) => { s.style.removeProperty('--fit'); return s.scrollHeight; };

  /** 묶음 → 화면. 넘치는 묶음은 뒤쪽 항목부터 새 화면으로 넘긴다 */
  function layout() {
    if (dead || busy || !el.clientHeight) return;
    const keepItem = slides[cur]?.firstElementChild; const act = document.activeElement; const tops = slides.map((s) => s.scrollTop); const rel = slides[cur] ? box.scrollTop - slides[cur].offsetTop : 0; flow(false);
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
    flow(true); paintBar(); box.scrollTop = slides[cur] ? slides[cur].offsetTop + rel : 0;
  }

  /** 다음 화면의 사진을 미리 받아 둔다 — 넘어온 뒤에 사진이 뒤늦게 뜨며 깜빡이지 않게 */
  const warm = (i) => { const s = slides[i]; if (!s || s.dataset.warm) return; s.dataset.warm = '1'; s.querySelectorAll('img[loading="lazy"]').forEach((m) => { m.loading = 'eager'; }); };

  /** 지금 보이는 곳이 한 화면 안인가 — 두 화면에 걸쳐 있으면 효과 대신 부드럽게 스크롤해 맞춘다 */
  const inside = () => { const s = slides[cur]; const at = box.scrollTop - s.offsetTop; return at >= -4 && at <= Math.max(0, s.offsetHeight - box.clientHeight) + 4; };
  const glide = (i) => { shownAt = Date.now(); warm(i); box.scrollTo({ top: slides[i].offsetTop, behavior: 'smooth' }); return true; };

  let hurry = null;
  function go(i, dir = 1) {
    if (dead || busy || i < 0 || !slides[i]) return false;
    if (!inside()) return glide(i);
    if (i === cur) return false;
    const a = slides[cur]; const b = slides[i]; busy = true; cur = i; warm(i);
    const at = box.scrollTop - a.offsetTop; flow(false); a.scrollTop = at; box.scrollTop = 0;
    b.scrollTop = 0;
    const d = dir > 0 ? 'up' : 'down'; a.classList.add(`out-${d}`); b.classList.add('is-on', `in-${d}`); el.classList.add('moving', `mv-${d}`); paintBar();
    // 새 화면의 애니메이션이 실제로 끝난 뒤 정리한다(느린 기기에서 중간에 끊겨 튀지 않게). 신호가 안 오면 시간으로 마무리
    let ft = 0;
    const end = (e) => {
      if (e && e.target !== b) return; clearTimeout(ft); hurry = null; b.removeEventListener('animationend', end); if (dead) return;
      a.classList.remove('is-on', `out-${d}`); b.classList.remove(`in-${d}`); el.classList.remove('moving', `mv-${d}`); busy = false; shownAt = Date.now();
      flow(true); box.scrollTop = b.offsetTop;
    };
    b.addEventListener('animationend', end); ft = setTimeout(end, ANIM_MS[effect] + 700);
    hurry = () => { hurry = null; el.getAnimations?.({ subtree: true }).forEach((x) => { if (/^dk/.test(x.animationName || '')) x.updatePlaybackRate(4); }); };
    return true;
  }
  const step = (dir) => {
    if (slides[cur] && !busy && !inside()) { // 두 화면 사이에 멈춰 있으면 가까운 다음(이전) 화면 시작으로 맞춘다
      const u = usable(); const y = box.scrollTop; const idx = slides.map((_, k) => k).filter((k) => u[k] && (dir > 0 ? slides[k].offsetTop > y + 4 : slides[k].offsetTop < y - 4));
      if (idx.length) return glide(dir > 0 ? idx[0] : idx[idx.length - 1]);
    }
    return go(nextIndex(cur, dir, usable()), dir);
  };

  const timer = setInterval(() => {
    const now = Date.now();
    if (paused()) { shownAt = now; return; } // 멈췄다가 풀리면 다시 4초를 채운다
    if (busy) return; const left = nextAutoAt(shownAt, actAt) - now;
    if (left < 3000) warm(nextIndex(cur, 1, usable()));
    if (left <= 0) step(1);
  }, TICK_MS);

  // ── 조작 ── 마우스가 브라우저 안에 있으면 멈추고, 밖으로 나가면 다시 돈다
  const root = document.documentElement;
  const onMove = (e) => { if (e.pointerType === 'mouse') mouseIn = true; };
  const onLeave = () => { mouseIn = false; };
  const onWheel = () => { actAt = Date.now(); hurry?.(); };
  // 손가락: 화면 어디를 만지든(위 막대·아래 탭 포함) 닿아 있는 동안과 뗀 뒤 5초는 자동으로 넘기지 않는다. 넘기기는 브라우저의 보통 스크롤에 맡긴다
  const onTouch = (e) => { actAt = Date.now(); fingers = e.touches.length; if (e.type === 'touchstart') hurry?.(); };
  let st = 0;
  const onScroll = () => { // 손을 뗀 뒤의 관성 스크롤도 조작으로 본다
    if (busy) return; const now = Date.now(); if (now - actAt < 1500) actAt = now;
    if (!st) st = requestAnimationFrame(() => { st = 0; if (dead || busy || !el.classList.contains('flow')) return; const mid = box.scrollTop + box.clientHeight / 2; let k = cur; slides.forEach((x, i) => { if (x.offsetHeight && x.offsetTop <= mid) k = i; }); if (k !== cur) { slides[cur]?.classList.remove('is-on'); cur = k; slides[k].classList.add('is-on'); warm(k + 1); paintBar(); } });
  };
  const TOUCH = ['touchstart', 'touchmove', 'touchend', 'touchcancel']; const capt = { passive: true, capture: true };
  TOUCH.forEach((n) => document.addEventListener(n, onTouch, capt)); box.addEventListener('scroll', onScroll, { passive: true });
  const onKey = (e) => {
    if (typing() || e.altKey || e.ctrlKey || e.metaKey) return; if (el.contains(document.activeElement)) actAt = Date.now();
    const y = { PageDown: 0.9, PageUp: -0.9, ArrowDown: 0.12, ArrowUp: -0.12 }[e.key]; if (!y || busy || e.defaultPrevented) return;
    if (y === 0.12 || y === -0.12) { if (document.activeElement !== document.body) return; }
    e.preventDefault(); actAt = Date.now(); box.scrollBy({ top: y * box.clientHeight, behavior: 'smooth' });
  };
  document.addEventListener('pointermove', onMove, { passive: true }); root.addEventListener('mouseleave', onLeave);
  el.addEventListener('wheel', onWheel, { passive: true }); document.addEventListener('keydown', onKey);

  // ── 크기 변화 ── 내용이 늦게 도착하거나(날씨·추천) 화면을 돌리면 다시 나눈다. 사용자가 만지는 중에는 건드리지 않는다
  let lt = 0;
  const later = (ms) => { clearTimeout(lt); lt = setTimeout(() => { const wide = el.clientWidth !== lastW; if (busy || ((typing() || touching() || (mouseIn && Date.now() - born > 6000)) && !wide)) { later(1000); return; } layout(); }, ms); };
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver((es) => { let ch = false; for (const e of es) { const v = Math.round(e.target.getBoundingClientRect().height); if (seen.has(e.target) && Math.abs(seen.get(e.target) - v) > 3) ch = true; seen.set(e.target, v); } if (ch) later(300); }) : null;
  const onResize = () => later(200); addEventListener('resize', onResize);
  layout();
  return { layout, step, go, get index() { return cur; }, get count() { return slides.length; },
    destroy() { dead = true; clearInterval(timer); clearTimeout(lt); cancelAnimationFrame(st); TOUCH.forEach((n) => document.removeEventListener(n, onTouch, capt)); ro?.disconnect(); seen = new WeakMap(); view.classList.remove('has-deck'); document.removeEventListener('pointermove', onMove); root.removeEventListener('mouseleave', onLeave); document.removeEventListener('keydown', onKey); removeEventListener('resize', onResize); } };
}
