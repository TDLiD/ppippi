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


// v6.3.0 현지 뉴스: 키 없이 쓰는 Google News 국가별 헤드라인 RSS(현지어·오늘 기사 중심). 네이버(한국어) 캐시와 독립이라 한쪽이 실패해도 다른 쪽이 갱신된다.
// 구조: newsCache/{cc}/loc = [{t,u,p,s}] (최신순 10건, 최근 48시간), newsCache/{cc}/lt = 저장 시각
const GN_LANG = { ID: 'id', KR: 'ko', JP: 'ja', CN: 'zh-CN', TW: 'zh-TW', HK: 'zh-HK', TH: 'th', VN: 'vi', MY: 'ms-MY', FR: 'fr', DE: 'de', ES: 'es', IT: 'it', BR: 'pt-BR', PT: 'pt-PT', RU: 'ru', TR: 'tr', SA: 'ar', AE: 'ar', EG: 'ar', PL: 'pl', NL: 'nl' };
const LOC_MAX_AGE_MS = 48 * 3600e3;
const gnUrl = (cc) => { const hl = GN_LANG[cc] || 'en'; const ce = hl.split('-')[0] === 'zh' ? `${cc}:${hl}` : `${cc}:${hl.split('-')[0]}`; return `https://news.google.com/rss?hl=${encodeURIComponent(hl)}&gl=${cc}&ceid=${encodeURIComponent(ce)}`; };
const tag = (x, n) => { const m = new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`, 'i').exec(x); return m ? m[1].replace(/^<!\[CDATA\[|\]\]>$/g, '') : ''; };
/** Google News RSS → [{t,u,p,s}] 최신순. 제목 끝의 " - 언론사" 는 떼어 s 로 쓴다. now 기준 maxAge 보다 오래된 기사와 미래 시각(>1h)은 버린다 */
function parseRss(xml, now, n = 10, maxAge = LOC_MAX_AGE_MS) {
  const seen = new Set(); const out = [];
  for (const m of String(xml || '').matchAll(/<item>([\s\S]*?)<\/item>/gi)) {
    const it = m[1]; let t = clean(tag(it, 'title')); const u = safeUrl(clean(tag(it, 'link'))); const p = Date.parse(tag(it, 'pubDate')) || 0;
    let s = clean(tag(it, 'source')); if (s && t.endsWith(` - ${s}`)) t = t.slice(0, -(s.length + 3)); else if (!s) { const i = t.lastIndexOf(' - '); if (i > 10) { s = t.slice(i + 3); t = t.slice(0, i); } }
    t = t.slice(0, 120); const k = t.toLowerCase();
    if (!t || !u || !p || seen.has(k) || now - p > maxAge || p - now > 3600e3) continue;
    seen.add(k); out.push({ t, u, p, s: s.slice(0, 40) });
  }
  return out.sort((a, b) => b.p - a.p).slice(0, n);
}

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
    await db.ref(`newsCache/${cc}`).update({ v: NEWS_V, t: now(), q, list }); // update: 현지 뉴스(loc)를 지우지 않는다
    return { ok: true, n: list.length };
  }
  /** 현지 뉴스(키 불필요). 실패하면 기존 loc 를 그대로 둔다 */
  async function refreshLocal(cc) {
    if (!/^[A-Z]{2}$/.test(cc || '')) return { ok: false, why: 'bad-cc' };
    try {
      const r = await fetchFn(gnUrl(cc), { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; ppippi-news/1.0)' } });
      if (!r.ok) return { ok: false, why: `http-${r.status}` };
      const list = parseRss(await r.text(), now()); if (!list.length) return { ok: false, why: 'empty' };
      await db.ref(`newsCache/${cc}`).update({ loc: list, lt: now() });
      return { ok: true, n: list.length };
    } catch { return { ok: false, why: 'network' }; }
  }
  /** 위치 공유 중인 사용자가 있는 나라(최근 기준, 많은 순). 좌표·uid 는 쓰지 않고 국가코드 빈도만 센다 */
  async function activeCountries(max = 12) {
    try {
      const snap = await db.ref('locations').orderByChild('t').limitToLast(500).get(); const n = {};
      snap.forEach((c) => { const cc = c.val()?.cc; if (/^[A-Z]{2}$/.test(cc || '')) n[cc] = (n[cc] || 0) + 1; });
      return Object.entries(n).sort((a, b) => b[1] - a[1]).map(([cc]) => cc).slice(0, max);
    } catch { return []; }
  }
  /** 대상 나라 = 관리자가 지정한 나라(없으면 ID) + 한국(KR) + 실제 사용자가 있는 나라. 최대 12개 */
  async function targetCountries() {
    const v = (await db.ref('serverConfig/news/ccs').get()).val();
    const cfg = (Array.isArray(v) ? v : Object.values(v || {})).filter((x) => /^[A-Z]{2}$/.test(x)).slice(0, 10);
    return [...new Set([...(cfg.length ? cfg : ['ID']), 'KR', ...(await activeCountries())])].slice(0, 12);
  }
  async function refreshAll(opts) {
    const list = await targetCountries();
    const out = {}; for (const cc of list) { out[cc] = cc === 'KR' ? { ok: true, skipped: true, n: 0 } : await refresh(cc, opts); /* 한국은 현지 뉴스(한국어 Google News)가 곧 한국 뉴스라 네이버 '해외 소식' 검색을 하지 않는다 */ const lr = await refreshLocal(cc); out[cc].local = lr.ok ? lr.n : lr.why; } return out;
  }
  return { refresh, refreshLocal, refreshAll, targetCountries, keys };
}
module.exports = { NEWS_V, createNews, parseNaver, parseRss, gnUrl, balanced, clean, countryKo, keywordsOf };
