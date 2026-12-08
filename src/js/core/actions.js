// 뷰가 호출하는 동작 모음(의존성 주입 지점). 실제 구현은 core/app.js 의 startApp() 에서 채워진다.
// 뷰는 backend 를 직접 알지 못한다 → 백엔드 교체(Firebase ↔ Supabase 등)가 쉬움.
// v5.2.3: 캐시 기반 즉시 부팅 때문에 화면이 백엔드보다 먼저 뜰 수 있다 → 아직 없는 동작 호출은 준비될 때까지 대기열에 넣어 실행한다(TypeError 방지).
let ready = false; let release; const readyP = new Promise((res) => { release = res; });
export const actions = new Proxy({}, {
  get(target, key) {
    if (key in target) return target[key];
    if (ready || typeof key !== 'string' || key === 'then') return undefined; // key==='then': await actions 로 오인되지 않게
    return (...args) => readyP.then(() => target[key]?.(...args));
  },
});
export function markActionsReady() { ready = true; release(); }
/** 아직 준비 전이면 준비되는 Promise, 이미 준비됐으면 null (캐시 기반 즉시 부팅 중 뷰 마운트 시점 제어용) */
export const whenActionsReady = () => (ready ? null : readyP);
