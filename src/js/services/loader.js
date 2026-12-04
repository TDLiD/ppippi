// 외부 스크립트/CSS 지연 로딩 (지도 라이브러리 등은 해당 화면에 들어갈 때만 받는다)
const pending = new Map();

function once(key, create) {
  if (pending.has(key)) return pending.get(key);
  const p = new Promise((resolve, reject) => {
    const el = create();
    el.onload = () => resolve();
    el.onerror = () => { pending.delete(key); el.remove(); reject(new Error(`load failed: ${key}`)); };
    document.head.append(el);
  });
  pending.set(key, p);
  return p;
}

export function loadScript(src, attrs = {}) {
  return once(src, () => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    for (const [k, v] of Object.entries(attrs)) s.setAttribute(k, v);
    return s;
  });
}

export function loadCss(href, attrs = {}) {
  return once(href, () => {
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = href;
    for (const [k, v] of Object.entries(attrs)) l.setAttribute(k, v);
    return l;
  });
}
