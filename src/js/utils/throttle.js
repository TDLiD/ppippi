export function debounce(fn, ms) {
  let t = null;
  const wrapped = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  wrapped.cancel = () => clearTimeout(t);
  return wrapped;
}

export function throttle(fn, ms) {
  let last = 0, t = null, pending = null;
  return (...a) => {
    const now = Date.now();
    pending = a;
    if (now - last >= ms) { last = now; fn(...a); pending = null; }
    else if (!t) {
      t = setTimeout(() => { t = null; last = Date.now(); if (pending) fn(...pending); pending = null; }, ms - (now - last));
    }
  };
}

/** 한 프레임에 여러 번 호출돼도 렌더는 1번만. (상태 변경 폭주 → 리플로우 방지) */
export function rafOnce(fn) {
  let queued = false;
  const wrapped = (...a) => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; fn(...a); });
  };
  return wrapped;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
