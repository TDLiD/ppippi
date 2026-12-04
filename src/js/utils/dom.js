// 아주 작은 DOM 헬퍼. 사용자 입력 문자열은 항상 textContent / TextNode 로만 들어간다 (XSS 방지).

export const $ = (sel, root = document) => root.querySelector(sel);

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, String(v));
    }
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function setText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

/**
 * 키 기반 리스트 갱신: 기존 DOM 노드를 재사용하고 필요한 만큼만 이동/삽입/삭제한다.
 * container 는 keyed 요소만 자식으로 가져야 한다. cache 는 Map(key → element).
 */
export function reconcile(container, items, { key, create, update }, cache) {
  const seen = new Set();
  let ref = container.firstElementChild;
  for (const item of items) {
    const k = key(item);
    seen.add(k);
    let el = cache.get(k);
    if (!el) { el = create(item); cache.set(k, el); }
    else update(el, item);
    if (el === ref) ref = ref.nextElementSibling;
    else container.insertBefore(el, ref);
  }
  for (const [k, el] of cache) {
    if (!seen.has(k)) { el.remove(); cache.delete(k); }
  }
}
