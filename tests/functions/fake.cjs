'use strict';
// 테스트용 메모리 RTDB/Auth (Admin SDK 의 필요한 부분만 흉내). 규칙은 적용하지 않는다(Admin SDK 와 동일).
function mkDb(init = {}, onWrite = null) { // onWrite(path, value): 규칙 재생 검증용 쓰기 추적(선택)
  let root = JSON.parse(JSON.stringify(init)); let pid = 0; let grp = 0;
  const parts = (p) => String(p || '').split('/').filter(Boolean);
  const get = (p) => parts(p).reduce((o, k) => (o == null ? undefined : o[k]), root);
  const clean = (o) => { if (o && typeof o === 'object') { for (const k of Object.keys(o)) { clean(o[k]); if (o[k] == null || (typeof o[k] === 'object' && !Object.keys(o[k]).length)) delete o[k]; } } return o; };
  const put = (p, v) => { onWrite?.(p, v === undefined ? null : v, grp); const ks = parts(p); if (!ks.length) { root = v == null ? {} : JSON.parse(JSON.stringify(v)); return; } let o = root; ks.slice(0, -1).forEach((k) => { if (typeof o[k] !== 'object' || o[k] == null) o[k] = {}; o = o[k]; }); if (v == null) delete o[ks.at(-1)]; else o[ks.at(-1)] = JSON.parse(JSON.stringify(v)); clean(root); };
  const snap = (key, v) => ({ key, val: () => (v === undefined ? null : JSON.parse(JSON.stringify(v))), exists: () => v != null,
    hasChild: (k) => v != null && typeof v === 'object' && parts(k).reduce((o, x) => (o == null ? undefined : o[x]), v) != null,
    child: (k) => snap(k, v == null ? undefined : parts(k).reduce((o, x) => (o == null ? undefined : o[x]), v)),
    numChildren: () => (v && typeof v === 'object' ? Object.keys(v).length : 0),
    forEach: (fn) => { if (v && typeof v === 'object') for (const k of Object.keys(v)) { if (fn(snap(k, v[k])) === true) break; } } });
  const ref = (path = '') => {
    const q = { ob: null, eq: undefined, s: undefined, e: undefined, lf: 0, ll: 0, sa: undefined, eb: undefined };
    const cv = (x, ob) => (ob ? (x && typeof x === 'object' ? x[ob] : undefined) : x);
    const api = {
      key: parts(path).at(-1) || null,
      child: (k) => ref(`${path}/${k}`),
      get: async () => {
        let v = get(path); if (!q.ob || v == null || typeof v !== 'object') return snap(api.key, v);
        let arr = Object.entries(v).map(([k, x]) => [k, x, cv(x, q.ob)]);
        arr.sort((a, b) => { const A = a[2] ?? -Infinity; const B = b[2] ?? -Infinity; return A < B ? -1 : A > B ? 1 : a[0] < b[0] ? -1 : 1; });
        if (q.eq !== undefined) arr = arr.filter((x) => x[2] === q.eq);
        if (q.s !== undefined) arr = arr.filter((x) => x[2] != null && x[2] >= q.s);
        if (q.e !== undefined) arr = arr.filter((x) => x[2] != null && x[2] <= q.e);
        if (q.sa !== undefined) arr = arr.filter((x) => x[2] > q.sa.v || (x[2] === q.sa.v && x[0] > q.sa.k));
        if (q.eb !== undefined) arr = arr.filter((x) => x[2] < q.eb.v || (x[2] === q.eb.v && x[0] < q.eb.k));
        if (q.lf) arr = arr.slice(0, q.lf); if (q.ll) arr = arr.slice(-q.ll);
        const out = {}; const keys = arr.map((x) => x[0]);
        const s = snap(api.key, Object.fromEntries(arr.map((x) => [x[0], x[1]])));
        s.forEach = (fn) => { for (const k of keys) { if (fn(snap(k, v[k])) === true) break; } }; return s;
      },
      set: async (v) => { grp += 1; put(path, v); }, remove: async () => { grp += 1; put(path, null); },
      update: async (u) => { grp += 1; for (const [k, v] of Object.entries(u)) put(`${path}/${k}`, v); },
      push: () => ref(`${path}/-p${String(++pid).padStart(6, '0')}`),
      transaction: async (fn) => { // 실제 RTDB 동작을 흉내: 캐시가 비어 있으면 첫 호출은 null 로 한다. 거기서 undefined 를 돌려주면 서버값을 보지 않고 곧바로 중단된다. 값이 다르면 서버 값으로 다시 호출한다.
        const actual = get(path) ?? null; let nv = fn(null);
        if (nv !== undefined && actual !== null) nv = fn(actual);
        grp += 1; if (nv !== undefined) put(path, nv); return { committed: nv !== undefined, snapshot: snap(api.key, get(path)) }; }, // 실제 RTDB 와 같이 undefined 반환 = 중단(committed:false)
      orderByChild: (c) => { q.ob = c; return api; }, equalTo: (v) => { q.eq = v; return api; }, startAt: (v) => { q.s = v; return api; }, endAt: (v) => { q.e = v; return api; },
      limitToFirst: (n) => { q.lf = n; return api; }, limitToLast: (n) => { q.ll = n; return api; },
      startAfter: (v, k = '') => { q.sa = { v, k }; return api; }, endBefore: (v, k = '') => { q.eb = { v, k }; return api; },
    };
    return api;
  };
  return { ref, _root: () => root };
}
function mkAuth(users = []) {
  const m = new Map(users.map((u) => [u.uid, { ...u }])); let n = 0; const log = [];
  const nf = () => Object.assign(new Error('not found'), { code: 'auth/user-not-found' });
  return { _m: m, _log: log,
    getUser: async (uid) => { if (!m.has(uid)) throw nf(); return m.get(uid); },
    getUsers: async (ids) => ({ users: ids.map((i) => m.get(i.uid)).filter(Boolean) }),
    getUserByEmail: async (e) => { const u = [...m.values()].find((x) => x.email === e); if (!u) throw nf(); return u; },
    getUserByPhoneNumber: async () => { throw nf(); },
    createUser: async (p) => { const uid = `auth${++n}`; const u = { uid, email: p.email, displayName: p.displayName, disabled: false, providerData: [{ providerId: 'password' }], metadata: { creationTime: new Date().toISOString() }, customClaims: {}, _pw: p.password }; m.set(uid, u); return u; },
    updateUser: async (uid, p) => { const u = await (async () => { if (!m.has(uid)) throw nf(); return m.get(uid); })(); if ('password' in p) { u._pw = p.password; } if ('disabled' in p) u.disabled = p.disabled; log.push(['update', uid, Object.keys(p)]); return u; },
    setCustomUserClaims: async (uid, c) => { m.get(uid).customClaims = c || {}; }, revokeRefreshTokens: async (uid) => { log.push(['revoke', uid]); },
    deleteUser: async (uid) => { if (!m.has(uid)) throw nf(); m.delete(uid); log.push(['delete', uid]); },
    createCustomToken: async (uid, c) => `tok:${uid}:${JSON.stringify(c)}`, generatePasswordResetLink: async (e) => `https://reset.example/${e}`,
    listUsers: async () => ({ users: [...m.values()], pageToken: undefined }) };
}
module.exports = { mkDb, mkAuth };
