// v6.22.0 고개 내미는 아바타: 탭 창과 메인 화면의 경계선 뒤에서 아바타가 고개를 내밀고 흔들다가 숨는다(장식).
//  · 세로 탭(PC·태블릿): 지금 화면의 탭 단추 오른쪽 경계선에서 옆으로 / 가로 탭(휴대폰): 탭 단추 위쪽 경계선에서 위로
//  · 지도 화면: 지도 오른쪽 끝과 탭 경계선에서 번갈아
//  · 누르기를 막지 않고(pointer-events: none), 글을 쓰는 중·창이 열린 때·통화·간단 모드·숨은 탭에서는 나오지 않는다
export const PEEKS = ['p01', 'p02', 'p03', 'p04', 'p05', 'p06']; // assets/img/peek/*.webp (배경 투명)
export const MOVES = ['nod', 'tilt', 'look', 'hop'];
const FIRST_MS = 900; const STAY_MS = 5600; const LEAVE_MS = 650; const GAP_MS = [8000, 14000]; const RETRY_MS = 5000;

/** 바로 앞에 나온 것은 빼고 무작위로 고른다 */
export function pickNext(n, last, rnd = Math.random) {
  if (n <= 1) return 0;
  const has = last >= 0 && last < n;
  const i = Math.min(n - 1 - (has ? 1 : 0), Math.floor(rnd() * (has ? n - 1 : n)));
  return has && i >= last ? i + 1 : i;
}
/** 탭 창이 가로로 누워 있으면 'up'(위로), 세로로 서 있으면 'side'(옆으로) */
export const peekMode = (bar) => (bar.width > bar.height ? 'up' : 'side');
export const peekSize = (vw, vh, mode) => Math.round(Math.min(mode === 'up' ? 92 : vw >= 1000 ? 132 : 108, vh * 0.2));
/** 아바타 칸의 위치(화면 좌표). bar=탭 창, tab=탭 단추, view=메인 화면 */
export function peekBox(from, size, bar, tab, view) {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  if (from === 'up') return { left: clamp(tab.left + tab.width / 2 - size / 2, view.left + 4, view.right - size - 4), top: bar.top - size };
  if (from === 'right') return { left: view.right - size, top: clamp(view.top + view.height * 0.5 - size / 2, view.top + 6, view.bottom - size - 6) };
  return { left: bar.right, top: clamp(tab.top + tab.height / 2 - size / 2, view.top + 6, view.bottom - size - 6) };
}

export function startPeek({ app = document.getElementById('app'), bar = document.getElementById('tabbar'), view = document.getElementById('view') } = {}) {
  if (!app || !bar || !view) return { route() {}, stop() {} };
  const reduce = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let last = -1; let lastMove = -1; let timer = 0; let box = null; let mapTurn = 0; let run = 0;
  const later = (fn, ms) => { clearTimeout(timer); timer = setTimeout(fn, ms); };
  const gap = () => GAP_MS[0] + Math.random() * (GAP_MS[1] - GAP_MS[0]);
  const remove = () => { box?.remove(); box = null; };
  function blocked() {
    if (document.hidden || bar.hidden || app.classList.contains('is-fullscreen') || document.documentElement.dataset.simple) return true;
    if (document.querySelector('dialog[open], [aria-modal="true"]:not([hidden])')) return true;
    const a = document.activeElement; return !!a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable);
  }
  function anchor() {
    const tabs = [...bar.querySelectorAll('a[data-tab]')].filter((a) => a.offsetWidth);
    return tabs.find((a) => a.getAttribute('aria-current') === 'page') || tabs[Math.floor(Math.random() * tabs.length)] || null;
  }
  async function show() {
    const id = ++run; remove();
    const tab = blocked() ? null : anchor();
    if (!tab) { later(show, RETRY_MS); return; }
    const n = pickNext(PEEKS.length, last);
    const img = new Image(); img.alt = ''; img.draggable = false; img.className = 'peek-head'; img.src = `assets/img/peek/${PEEKS[n]}.webp`;
    try { await img.decode(); } catch { if (id === run) later(show, gap()); return; } // 망이 끊겨 그림을 못 받으면 이번에는 건너뛴다
    if (id !== run) return; // 기다리는 사이 다른 화면으로 이동
    if (blocked()) { later(show, RETRY_MS); return; }
    last = n; lastMove = pickNext(MOVES.length, lastMove);
    const b = bar.getBoundingClientRect(); const mode = peekMode(b);
    let from = mode;
    if (tab.dataset.tab === 'map' && tab.getAttribute('aria-current') === 'page') { if ((mapTurn + (mode === 'up' ? 1 : 0)) % 2 === 0) from = 'right'; mapTurn += 1; }
    const size = peekSize(innerWidth, innerHeight, mode); const p = peekBox(from, size, b, tab.getBoundingClientRect(), view.getBoundingClientRect());
    box = document.createElement('div'); box.className = `peek peek-${from}`; box.setAttribute('aria-hidden', 'true');
    box.style.cssText = `left:${Math.round(p.left)}px;top:${Math.round(p.top)}px;width:${size}px;height:${size}px`;
    const body = document.createElement('div'); body.className = 'peek-body'; if (!reduce) img.dataset.move = MOVES[lastMove];
    body.append(img); box.append(body); app.append(box);
    void box.offsetWidth; box.classList.add('on'); // 숨은 자리에서 시작해 부드럽게 나온다
    later(hide, STAY_MS);
  }
  function hide() { box?.classList.remove('on'); later(() => { remove(); later(show, gap()); }, LEAVE_MS); }
  /** 화면이 바뀌면 바로 치우고 새 탭 단추 옆에서 다시 나온다 */
  function route() { run += 1; mapTurn = 0; remove(); later(show, FIRST_MS); }
  const onResize = () => { run += 1; remove(); later(show, 1200); }; // 화면을 돌리거나 키보드가 뜨면 위치를 다시 잡는다
  const onFocus = () => { if (box && blocked()) hide(); };
  const onVis = () => { if (document.hidden) { run += 1; clearTimeout(timer); remove(); } else later(show, FIRST_MS); };
  addEventListener('resize', onResize); document.addEventListener('focusin', onFocus); document.addEventListener('visibilitychange', onVis);
  route();
  return { route, stop() { run += 1; clearTimeout(timer); remove(); removeEventListener('resize', onResize); document.removeEventListener('focusin', onFocus); document.removeEventListener('visibilitychange', onVis); } };
}
