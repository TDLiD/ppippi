// 현재 접속 IP 의 국가와 '묶음 식별 해시'를 얻는다. IP 원문은 저장하지 않는다(해시만 DB 로 보냄).
// 외부 서비스(Cloudflare trace → 실패 시 api.country.is)를 호출한다 — 광고 차단기·사내망에서는 실패할 수 있으며 그때는 조용히 건너뛴다.
async function getJson(url, ms = 4000) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try { const r = await fetch(url, { signal: ctl.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok) throw new Error(String(r.status)); return r; } finally { clearTimeout(t); }
}
export async function fetchNet() {
  const tries = [
    async () => { const txt = await (await getJson('https://www.cloudflare.com/cdn-cgi/trace')).text(); const ip = /^ip=(.+)$/m.exec(txt)?.[1]?.trim(); const cc = /^loc=([A-Z]{2})$/m.exec(txt)?.[1]; if (ip && cc) return { ip, cc }; throw new Error('x'); },
    async () => { const j = await (await getJson('https://api.country.is/')).json(); if (typeof j?.ip === 'string' && /^[A-Z]{2}$/.test(j?.country || '')) return { ip: j.ip, cc: j.country }; throw new Error('x'); },
    async () => { const j = await (await getJson('https://ipwho.is/')).json(); if (typeof j?.ip === 'string' && /^[A-Z]{2}$/.test(j?.country_code || '')) return { ip: j.ip, cc: j.country_code }; throw new Error('x'); },
  ];
  try { return await Promise.any(tries.map((f) => f())); } catch { return null; } // 가장 먼저 성공한 경로 사용(모바일 망·차단기 대비 병렬)
}
/** 같은 IP 면 같은 값(서비스 고유 접두어 포함 SHA-256 hex). 관리자 화면에서 '동일 IP 묶음'에만 쓴다. */
export async function ipGroupHash(ip) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`ppippi:ip:${String(ip).trim().toLowerCase()}`));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
/** 방문 통계용: 국가 + 지역(시·도). ipwho.is 가 되면 지역까지, 아니면 fetchNet 의 국가만. IP 원문은 반환하지 않는다. 6시간 캐시. */
export async function fetchGeo() {
  try { const c = JSON.parse(sessionStorage.getItem('ppippi:geo') || 'null'); if (c && Date.now() - c.at < 6 * 3600000) return { cc: c.cc, rg: c.rg }; } catch { /* 저장소 차단 */ }
  let g = null;
  try { const j = await (await getJson('https://ipwho.is/')).json(); if (/^[A-Z]{2}$/.test(j?.country_code || '')) g = { cc: j.country_code, rg: String(j.region || '').replace(/[^\p{L}\p{N} .'-]/gu, '').slice(0, 40) }; } catch { /* 차단·실패 */ }
  if (!g) { const n = await fetchNet(); if (n) g = { cc: n.cc, rg: '' }; }
  if (g) { try { sessionStorage.setItem('ppippi:geo', JSON.stringify({ ...g, at: Date.now() })); } catch { /* 무시 */ } }
  return g;
}
