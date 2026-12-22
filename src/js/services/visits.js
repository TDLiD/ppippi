// 방문 기록(익명): 로그인하지 않은 방문자도 포함한다. IP 원문·uid·정확한 위치는 저장하지 않고, 국가/지역(시·도)·페이지·기기 종류만 남긴다.
// visits/{yyyymmdd}/{vid}. vid 는 브라우저가 만든 무작위 값(이름·계정과 무관). 브라우저의 '추적 안 함(DNT)' 설정이면 아무것도 기록하지 않는다.
import { fetchGeo } from '../utils/netinfo.js';
import { inviteTag } from './invite.js';

const PAGE_RE = /^[a-z0-9_-]{1,16}$/;
export const dayStr = (ms) => { const d = new Date(ms); return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`; };
export const pageKey = (hash) => { const k = String(hash || '').replace(/^#\/?/, '').split(/[/?]/)[0].toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 16); return PAGE_RE.test(k) ? k : 'home'; };
export const deviceOf = (ua, w) => (/iPad|Tablet/i.test(ua || '') || ((w || 0) >= 768 && /Android/i.test(ua || '') && !/Mobile/i.test(ua || '')) ? 't' : /Mobi|Android|iPhone/i.test(ua || '') ? 'm' : 'd');
export const newVid = () => { const a = new Uint8Array(10); crypto.getRandomValues(a); return [...a].map((b) => (b % 36).toString(36)).join('') + Date.now().toString(36); };

/** D = firebase-database 모듈, db = 인스턴스. 반환: 중지 함수. 실패해도 앱 동작에는 영향이 없다(조용히 무시). */
export function startVisitLog({ D, db, auth, lang = () => 'ko', now = () => Date.now() }) {
  try { if (navigator.doNotTrack === '1' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return () => {}; } catch { return () => {}; }
  let vid = ''; try { vid = sessionStorage.getItem('ppippi:vid') || ''; } catch { /* 무시 */ }
  if (!/^[a-z0-9]{12,32}$/.test(vid)) { vid = newVid(); try { sessionStorage.setItem('ppippi:vid', vid); } catch { /* 무시 */ } }
  let src = ''; try { src = inviteTag(); if (src) sessionStorage.setItem('ppippi:src', src); else src = sessionStorage.getItem('ppippi:src') || ''; } catch { /* 무시 */ }
  const first = {}; let geo = null; let n = 0; let stopped = false; let timer = 0; let last = 0; let pending = 0;
  const au = () => { const u = auth.currentUser; return !u ? 'n' : u.isAnonymous ? 'g' : 'm'; };
  async function send() {
    if (stopped || !geo || /^#\/admin/.test(location.hash)) return;
    const t0 = now(); const day = dayStr(t0); first[day] ||= t0; last = t0; n += 1;
    const rec = { f: first[day], t: D.serverTimestamp(), cc: geo.cc, pg: pageKey(location.hash), lg: String(lang() || 'ko').slice(0, 3).replace(/[^a-z]/g, '') || 'ko', dv: deviceOf(navigator.userAgent, innerWidth), au: au(), n: Math.min(n, 100000) };
    if (geo.rg) rec.rg = geo.rg;
    if (src) rec.sr = src; // v6.20.0: 초대 QR/링크의 장소·모임 이름표(?c=)
    try { await D.set(D.ref(db, `visits/${day}/${vid}`), rec); } catch { /* App Check·규칙·오프라인 — 무시 */ }
  }
  const kick = () => { clearTimeout(pending); pending = setTimeout(() => { if (now() - last > 4000) send(); }, 1200); };
  const beat = () => { if (document.visibilityState === 'visible') send(); };
  const onVis = () => { if (document.visibilityState === 'visible' && now() - last > 30000) send(); };
  fetchGeo().then((g) => { if (!g || stopped) return; geo = g; send(); timer = setInterval(beat, 60000); }).catch(() => {});
  addEventListener('hashchange', kick); document.addEventListener('visibilitychange', onVis);
  return () => { stopped = true; clearInterval(timer); clearTimeout(pending); removeEventListener('hashchange', kick); document.removeEventListener('visibilitychange', onVis); };
}
