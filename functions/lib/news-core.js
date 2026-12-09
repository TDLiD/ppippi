'use strict';
// 네이버 뉴스 검색 → RTDB 캐시(newsCache/{국가코드}). 클라이언트는 키를 모르고 캐시만 읽는다(규칙: serverConfig 는 클라이언트 읽기·쓰기 전면 차단).
//   키 위치: serverConfig/naver/{clientId, clientSecret} (scripts/set-naver-keys.js 로만 저장) · 대상 국가: serverConfig/news/ccs (없으면 ['ID'])
// 순수 로직(파싱·정리)과 I/O(fetch·DB)를 분리해 Emulator 없이 테스트한다. 네트워크 호출은 fetchFn 주입.
const ENT = { '&quot;': '"', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&apos;': "'", '&#39;': "'", '&nbsp;': ' ' };
const clean = (s) => String(s || '').replace(/<[^>]*>/g, '').replace(/&(?:quot|amp|lt|gt|apos|nbsp|#39);/g, (m) => ENT[m]).replace(/\s+/g, ' ').trim();
const safeUrl = (u) => { try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : ''; } catch { return ''; } };
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, '').slice(0, 40); } catch { return ''; } };

/** 키워드 균형 선택: 입력(최신순)에서 키워드마다 최신 기사를 번갈아 뽑아 n건을 채운다. 한 키워드(예: 인도네시아)가 최신 n건을 독점해도 다른 키워드(인니·자카르타) 기사가 함께 보인다. 결과는 원래(최신순) 순서. */
function balanced(list, keywords, n, titleOf) {
  if (!keywords || keywords.length < 2) return list.slice(0, n);
  const kw = keywords.map((w) => w.toLowerCase());
  const q = kw.map((w) => list.map((x, i) => [x, i]).filter(([x]) => titleOf(x).toLowerCase().includes(w)));
  const pick = new Set(); const pos = kw.map(() => 0);
  while (pick.size < Math.min(n, list.length)) {
    let moved = false;
    for (let k = 0; k < kw.length && pick.size < n; k += 1) {
      while (pos[k] < q[k].length && pick.has(q[k][pos[k]][1])) pos[k] += 1;
      if (pos[k] < q[k].length) { pick.add(q[k][pos[k]][1]); pos[k] += 1; moved = true; }
    }
    if (!moved) break;
  }
  return [...pick].sort((a, b) => a - b).map((i) => list[i]);
}
/** 네이버 news.json → [{t,d,u,p,s}] (제목 중복 제거, 최대 n개). 태그·엔티티 제거, http(s) 링크만. keywords 가 2개 이상이면 키워드별로 고르게 뽑는다 */
function parseNaver(j, n = 10, keywords = null) {
  const seen = new Set(); const out = [];
  for (const a of (Array.isArray(j?.items) ? j.items : [])) {
    const t = clean(a?.title).slice(0, 120); const u = safeUrl(a?.originallink) || safeUrl(a?.link);
    const k = t.toLowerCase(); if (!t || !u || seen.has(k)) continue;
    if (keywords && !keywords.some((w) => k.includes(w.toLowerCase()))) continue; // 제목에 나라·수도 키워드가 있는 기사만
    seen.add(k); out.push({ t, d: clean(a?.description).slice(0, 160), u, p: Date.parse(a?.pubDate || '') || 0, s: host(u) });
  }
  out.sort((a, b) => b.p - a.p);
  return balanced(out, keywords, n, (x) => x.t);
}
const KW = require('./news-keywords');
const keywordsOf = (cc) => (KW[cc] && KW[cc].length ? KW[cc] : [countryKo(cc)].filter(Boolean));
const countryKo = (cc) => { try { return new Intl.DisplayNames(['ko'], { type: 'region' }).of(cc) || ''; } catch { return ''; } };

const NEWS_V = 3; // 캐시 규칙 버전: 2 = 제목 키워드 필터, 3 = 키워드별 균형 선택(인도네시아·인니·자카르타). 옛 버전 캐시는 최근이어도 즉시 다시 만든다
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
    if (cur && cur.v === NEWS_V && now() - (cur.t || 0) < minAgeMs) return { ok: true, cached: true, n: cur.list?.length || 0 };
    const k = await keys(); if (!k) return { ok: false, why: 'no-keys' };
    const kws = keywordsOf(cc); if (!kws.length) return { ok: false, why: 'no-name' };
    // 키워드(나라 이름·별칭·수도)마다 최신순 검색 → 제목에 키워드가 든 기사만 모아 중복 제거·최신순 정렬 → 10건
    const items = []; let okAny = false;
    for (const w of kws) {
      try {
        const r = await fetchFn(`https://openapi.naver.com/v1/search/news.json?query=${encodeURIComponent(w)}&display=30&sort=date`, { headers: { 'X-Naver-Client-Id': k.id, 'X-Naver-Client-Secret': k.sec } });
        if (!r.ok) { log(`naver ${r.status}`); if (r.status === 401 || r.status === 403 || r.status === 429) return { ok: false, why: `http-${r.status}` }; continue; }
        items.push(...((await r.json())?.items || [])); okAny = true;
      } catch (e) { log(`naver error ${e?.message || e}`); }
    }
    if (!okAny) return { ok: false, why: 'network' };
    const list = parseNaver({ items }, 10, kws); if (!list.length) return { ok: false, why: 'empty' };
    const q = kws.join(',');
    await db.ref(`newsCache/${cc}`).set({ v: NEWS_V, t: now(), q, list });
    return { ok: true, n: list.length };
  }
  async function refreshAll(opts) {
    const v = (await db.ref('serverConfig/news/ccs').get()).val();
    const ccs = (Array.isArray(v) ? v : Object.values(v || {})).filter((x) => /^[A-Z]{2}$/.test(x)); const list = ccs.length ? ccs.slice(0, 10) : ['ID'];
    const out = {}; for (const cc of list) out[cc] = await refresh(cc, opts); return out;
  }
  return { refresh, refreshAll, keys };
}
module.exports = { NEWS_V, createNews, parseNaver, balanced, clean, countryKo, keywordsOf };
