// v6.1.0: 새 버전 알림. 열어 둔 채로 새 버전이 배포되면(서버의 version.js 값이 지금 실행 중인 값과 다르면) 새로고침 안내를 띄운다.
// 확인 시점: 30분마다 + 앱으로 돌아왔을 때(마지막 확인 후 10분 지났으면). 개인 정보는 보내지 않는 단순 GET 이다.
export function parseVersion(text) { const m = /VERSION\s*=\s*'([^']+)'/.exec(String(text || '')); return m ? m[1] : ''; }
export function startUpdateCheck({ current, onNew, fetchFn = (u) => fetch(u, { cache: 'no-store' }).then((r) => (r.ok ? r.text() : '')), url = new URL('./src/js/config/version.js', document.baseURI).href, every = 30 * 60 * 1000, minGap = 10 * 60 * 1000 }) {
  let last = 0; let shown = false;
  const check = async () => {
    if (shown) return; last = Date.now();
    try { const v = parseVersion(await fetchFn(`${url}?_=${Date.now()}`)); if (v && v !== current) { shown = true; onNew(v); } } catch (e) { console.warn('[update] check failed', e); }
  };
  const iv = setInterval(check, every);
  const vis = () => { if (!document.hidden && Date.now() - last > minGap) check(); };
  document.addEventListener('visibilitychange', vis);
  return { check, stop() { clearInterval(iv); document.removeEventListener('visibilitychange', vis); } };
}
