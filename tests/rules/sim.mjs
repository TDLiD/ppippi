// Firebase RTDB 보안 규칙 '시뮬레이터'(Node 단독 실행). ⚠ 공식 Emulator 가 아니다 — 규칙 표현식을 JS 로 평가하는 근사 구현이며,
// null 비교는 규칙 오류(=거부)처럼 false 로 처리한다. 최종 확인은 `npm run test:rules`(Emulator) 또는 콘솔 '규칙 시뮬레이터'로 한다.
import { readFileSync } from 'node:fs';
String.prototype.matches = function matches(re) { return re.test(String(this)); };
const parts = (p) => String(p || '').split('/').filter(Boolean);
const isObj = (v) => v && typeof v === 'object';
const getAt = (tree, ks) => ks.reduce((o, k) => (isObj(o) ? o[k] : undefined), tree);
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
function setAt(tree, ks, v) {
  if (!ks.length) return v === null || v === undefined ? {} : clone(v);
  const t = clone(tree) || {}; let o = t;
  ks.slice(0, -1).forEach((k) => { if (!isObj(o[k])) o[k] = {}; o = o[k]; });
  if (v === null || v === undefined) delete o[ks.at(-1)]; else o[ks.at(-1)] = clone(v);
  return prune(t);
}
function prune(o) { if (isObj(o)) for (const k of Object.keys(o)) { o[k] = prune(o[k]); if (isObj(o[k]) && !Object.keys(o[k]).length) delete o[k]; } return o; }
const snap = (tree, ks) => { const v = getAt(tree, ks); const s = {
  val: () => (isObj(v) ? clone(v) : v), exists: () => v !== undefined && v !== null, child: (k) => snap(tree, [...ks, ...parts(k)]), parent: () => snap(tree, ks.slice(0, -1)),
  hasChild: (k) => getAt(v, parts(k)) !== undefined, hasChildren: (a) => (a ? a.every((k) => isObj(v) && v[k] !== undefined) : isObj(v) && Object.keys(v).length > 0),
  isString: () => typeof v === 'string', isNumber: () => typeof v === 'number', isBoolean: () => typeof v === 'boolean' }; return s; };
export function makeSim(file = 'firebase/database.rules.json') {
  const RULES = JSON.parse(readFileSync(file, 'utf8')).rules; const cache = new Map();
  const ev = (expr, scope) => {
    const names = Object.keys(scope); let fn = cache.get(expr + '|' + names.join());
    if (!fn) { fn = new Function(...names, `return (${expr});`); cache.set(expr + '|' + names.join(), fn); }
    try { return fn(...names.map((n) => scope[n])) === true; } catch { return false; }
  };
  const rv = (x, scope) => (x === true ? true : x === false ? false : typeof x === 'string' ? ev(x, scope) : undefined); // 규칙 값: 불리언/문자열
  const child = (node, key) => { if (!isObj(node)) return [null, null]; if (key in node && !key.startsWith('.')) return [node[key], null]; const w = Object.keys(node).find((k) => k.startsWith('$')); return w ? [node[w], [w, key]] : [null, null]; };
  let curQuery = {}; // read() 가 넘긴 쿼리 제약(orderByChild·limitToFirst·startAt …) — 규칙의 query.* 변수
const scopeOf = (pre, post, auth, now, vars, ks) => ({ query: curQuery, data: snap(pre, ks), newData: snap(post, ks), root: snap(pre, []), auth: auth ? { uid: auth.uid, token: auth.token || {} } : null, now, ...vars });
  function allowed(kind, pre, post, auth, now, ks) {
    let node = RULES; let vars = {}; const walk = [];
    for (let i = 0; i <= ks.length; i += 1) { walk.push({ node, vars: { ...vars }, i }); if (i === ks.length) break; const [n, w] = child(node, ks[i]); if (!n) { walk.push(null); break; } if (w) vars[w[0]] = w[1]; node = n; }
    return walk.filter(Boolean).some((w) => rv(w.node?.[kind], scopeOf(pre, post, auth, now, w.vars, ks.slice(0, w.i))) === true);
  }
  function validOk(pre, post, auth, now, ks) {
    let node = RULES; const vars = {}; const chain = [];
    for (let i = 0; i <= ks.length; i += 1) { chain.push({ node, vars: { ...vars }, i }); if (i === ks.length) break; const [n, w] = child(node, ks[i]); if (!n) return true; if (w) vars[w[0]] = w[1]; node = n; }
    for (const c of chain) if (c.node['.validate'] !== undefined && getAt(post, ks.slice(0, c.i)) !== undefined && rv(c.node['.validate'], scopeOf(pre, post, auth, now, c.vars, ks.slice(0, c.i))) !== true) return false;
    const down = (n, v, here, vs) => { // 새 데이터의 모든 하위 노드 검증
      if (!isObj(v)) return true;
      for (const k of Object.keys(v)) { const [cn, w] = child(n, k); if (!cn) continue; const v2 = w ? { ...vs, [w[0]]: k } : vs; const at = [...here, k];
        if (cn['.validate'] !== undefined && rv(cn['.validate'], scopeOf(pre, post, auth, now, v2, at)) !== true) return false; if (!down(cn, v[k], at, v2)) return false; }
      return true;
    };
    let n2 = RULES; let vs = {}; for (const k of ks) { const [cn, w] = child(n2, k); n2 = cn; if (w) vs = { ...vs, [w[0]]: k }; }
    return n2 ? down(n2, getAt(post, ks), ks, vs) : true;
  }
  return {
    /** query: 규칙의 query.* 에 대응(예: { orderByChild: 'g', startAt: 'qqg', limitToFirst: 60 }). 생략하면 쿼리 없이 경로를 직접 읽는 것 */
    read: (db, auth, path, now = Date.now(), query = {}) => { curQuery = query; try { return allowed('.read', db, db, auth, now, parts(path)); } finally { curQuery = {}; } },
    /** updates: {경로: 값|null}. 여러 경로 = 원자적 multi-path update */
    write(db, auth, updates, now = Date.now()) {
      let post = db; const list = Object.entries(updates).map(([p, v]) => [parts(p), v]);
      for (const [ks, v] of list) post = setAt(post, ks, v);
      for (const [ks] of list) { if (!allowed('.write', db, post, auth, now, ks)) return { ok: false, why: `write denied: ${ks.join('/')}` }; if (!validOk(db, post, auth, now, ks)) return { ok: false, why: `validate failed: ${ks.join('/')}` }; }
      return { ok: true, db: post };
    },
  };
}
