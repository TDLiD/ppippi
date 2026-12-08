'use strict';
// 네이버 뉴스 검색 → RTDB 캐시(newsCache/{국가코드}). 클라이언트는 키를 모르고 캐시만 읽는다(규칙: serverConfig 는 클라이언트 읽기·쓰기 전면 차단).
//   키 위치: serverConfig/naver/{clientId, clientSecret} (scripts/set-naver-keys.js 로만 저장) · 대상 국가: serverConfig/news/ccs (없으면 ['ID'])
// 순수 로직(파싱·정리)과 I/O(fetch·DB)를 분리해 Emulator 없이 테스트한다. 네트워크 호출은 fetchFn 주입.
const ENT = { '&quot;': '"', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&apos;': "'", '&#39;': "'", '&nbsp;': ' ' };
const clean = (s) => String(s || '').replace(/<[^>]*>/g, '').replace(/&(?:quot|amp|lt|gt|apos|nbsp|#39);/g, (m) => ENT[m]).replace(/\s+/g, ' ').trim();
const safeUrl = (u) => { try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : ''; } catch { return ''; } };
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, '').slice(0, 40); } catch { return ''; } };

/** 네이버 news.json → [{t,d,u,p,s}] (제목 중복 제거, 최대 n개). 태그·엔티티 제거, http(s) 링크만 */
function parseNaver(j, n = 10) {
  const seen = new Set(); const out = [];
  for (const a of (Array.isArray(j?.items) ? j.items : [])) {
    const t = clean(a?.title).slice(0, 120); const u = safeUrl(a?.originallink) || safeUrl(a?.link);
    const k = t.toLowerCase(); if (!t || !u || seen.has(k)) continue;
    seen.add(k); out.push({ t, d: clean(a?.description).slice(0, 160), u, p: Date.parse(a?.pubDate || '') || 0, s: host(u) });
    if (out.length >= n) break;
  }
  return out;
}
const countryKo = (cc) => { try { return new Intl.DisplayNames(['ko'], { type: 'region' }).of(cc) || ''; } catch { return ''; } };

function createNews({ db, fetchFn = globalThis.fetch, now = () => Date.now(), log = () => {} }) {
  async function keys() {
    const v = (await db.ref('serverConfig/naver').get()).val() || {};
    const id = typeof v.clientId === 'string' ? v.clientId.trim() : ''; const sec = typeof v.clientSecret === 'string' ? v.clientSecret.trim() : '';
    return id && sec ? { id, sec } : null;
  }
  /** 한 나라의 최신 뉴스 10건을 가져와 캐시. 실패하면 기존 캐시를 그대로 둔다(덮어쓰지 않음). */
  async function refresh(cc, { minAgeMs = 0 } = {}) {
    if (!/^[A-Z]{2}$/.test(cc || '')) return { ok: false, why: 'bad-cc' };
    const cur = (await db.ref(`newsCache/${cc}`).get()).val();
    if (cur && now() - (cur.t || 0) < minAgeMs) return { ok: true, cached: true, n: cur.list?.length || 0 };
    const k = await keys(); if (!k) return { ok: false, why: 'no-keys' };
    const q = countryKo(cc); if (!q) return { ok: false, why: 'no-name' };
    let j;
    try {
      const r = await fetchFn(`https://openapi.naver.com/v1/search/news.json?query=${encodeURIComponent(q)}&display=30&sort=date`, { headers: { 'X-Naver-Client-Id': k.id, 'X-Naver-Client-Secret': k.sec } });
      if (!r.ok) { log(`naver ${r.status}`); return { ok: false, why: `http-${r.status}` }; }
      j = await r.json();
    } catch (e) { log(`naver error ${e?.message || e}`); return { ok: false, why: 'network' }; }
    const list = parseNaver(j, 10); if (!list.length) return { ok: false, why: 'empty' };
    await db.ref(`newsCache/${cc}`).set({ t: now(), q, list });
    return { ok: true, n: list.length };
  }
  async function refreshAll(opts) {
    const v = (await db.ref('serverConfig/news/ccs').get()).val();
    const ccs = (Array.isArray(v) ? v : Object.values(v || {})).filter((x) => /^[A-Z]{2}$/.test(x)); const list = ccs.length ? ccs.slice(0, 10) : ['ID'];
    const out = {}; for (const cc of list) out[cc] = await refresh(cc, opts); return out;
  }
  return { refresh, refreshAll, keys };
}
module.exports = { createNews, parseNaver, clean, countryKo };
