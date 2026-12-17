// v6.14.0: 화면 밖·숨겨진 탭·저사양에서 '끝없이 반복되는 CSS 애니메이션'을 멈춰 CPU·배터리를 아낀다.
//  · 반복(iterations=Infinity)하는 애니메이션만 대상 — 한 번 재생되는 등장 효과는 건드리지 않는다.
//  · 요소가 뷰포트와 만나지 않으면(IntersectionObserver) pause(), 다시 보이면 play().
//  · 화면 전체 고정 레이어(날씨 효과)처럼 늘 보이는 것은 그대로 둔다. 저사양('lite')은 날씨 효과를 아예 만들지 않는다(weather-fx.js).
// 다른 코드와 충돌하지 않도록 CSS 는 바꾸지 않고 Web Animations API 의 pause/play 만 쓴다.
const SCAN_MS = 700;

/** 일시정지 대상인가(순수 함수 — 테스트용) */
export function isLooping(anim) {
  try { const t = anim.effect && anim.effect.getComputedTiming(); return !!t && t.iterations === Infinity && anim.playState !== 'finished'; } catch { return false; }
}

export function startAnimGuard({ root = typeof document !== 'undefined' ? document : null, getAnimations = () => document.getAnimations(), IO = typeof IntersectionObserver !== 'undefined' ? IntersectionObserver : null } = {}) {
  if (!root) return { stop() {}, scan() {} };
  if (!IO || typeof getAnimations !== 'function') return { stop() {}, scan() {} };
  const state = new Map(); // element → { visible, anims:Set }
  const io = new IO((entries) => {
    for (const en of entries) {
      const st = state.get(en.target); if (!st) continue;
      st.visible = en.isIntersecting;
      for (const a of st.anims) { try { if (st.visible) { if (a.playState === 'paused' && a.__guardPaused) { a.__guardPaused = false; a.play(); } } else if (a.playState === 'running') { a.__guardPaused = true; a.pause(); } } catch { /* 무시 */ } }
    }
  }, { rootMargin: '80px' });
  let timer = 0; let stopped = false;
  const scan = () => {
    if (stopped) return;
    let list = []; try { list = getAnimations(); } catch { return; }
    const alive = new Set();
    for (const a of list) {
      if (!isLooping(a)) continue;
      const el = a.effect && a.effect.target; if (!el || !(el instanceof Element)) continue;
      if (el.closest('.wx-layer')) continue; // 화면 고정 날씨 배경은 늘 보인다
      alive.add(el);
      let st = state.get(el); if (!st) { st = { visible: true, anims: new Set() }; state.set(el, st); io.observe(el); }
      st.anims.add(a);
    }
    for (const [el, st] of state) { // 사라진 요소 정리
      if (!el.isConnected || !alive.has(el)) { io.unobserve(el); state.delete(el); }
      else for (const a of [...st.anims]) if (!isLooping(a) && a.playState !== 'paused') st.anims.delete(a);
    }
  };
  const later = () => { clearTimeout(timer); timer = setTimeout(scan, SCAN_MS); };
  const mo = new MutationObserver(later);
  try { mo.observe(root.body || root, { childList: true, subtree: true }); } catch { /* 무시 */ }
  window.addEventListener('hashchange', later); later();
  return { scan, stop() { stopped = true; clearTimeout(timer); mo.disconnect(); io.disconnect(); window.removeEventListener('hashchange', later); for (const st of state.values()) for (const a of st.anims) { try { if (a.__guardPaused) a.play(); } catch { /* 무시 */ } } state.clear(); } };
}
