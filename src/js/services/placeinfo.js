// 내 위치 정보(v5.2.17): 날씨·대기질·현지 시간·환율·현지 뉴스. 모두 키가 필요 없는 공개 API 를 브라우저에서 직접 호출한다(서버·키 없음).
//  · 날씨/대기질: Open-Meteo · 지명: BigDataCloud(클라이언트용 역지오코딩) · 환율: open.er-api.com · 뉴스 헤드라인: GDELT DOC 2.0
// 개인정보: 정확한 좌표는 보내지 않고 소수 둘째 자리(약 1km)로 반올림한 값만 쓴다. 외부 서비스는 요청한 기기의 IP 를 알 수 있다.
// 어느 하나가 실패해도 다른 항목은 그대로 보인다(항목별 독립). 결과는 항목별 TTL 로 localStorage 에 1건씩 캐시한다.
import { load, save } from '../utils/storage.js';
import { NEWS_KEYWORDS } from '../config/news-keywords.js';

/** 서버(RTDB) 네이버 뉴스 캐시가 이 시간보다 오래되면 '오늘 뉴스'로 보지 않는다 → 실시간 검색으로 대체(v5.8.2) */
export const NAVER_FRESH_MS = 3 * 3600e3;
export const ITEM_FRESH_MS = 12 * 3600e3; // 목록의 가장 새 기사가 이보다 오래되면 '어제 뉴스'로 본다
/** 캐시 신선도: { fresh, ageMs }. t(저장 시각)가 없거나 미래면 알 수 없는 것으로 보고 오래된 것으로 취급 */
export function newsFreshness(news, now = Date.now(), { maxAgeMs = NAVER_FRESH_MS, itemMs = ITEM_FRESH_MS } = {}) {
  const t0 = Number(news?.t); if (!Number.isFinite(t0) || t0 <= 0 || t0 > now + 60000) return { fresh: false, ageMs: Infinity };
  const ageMs = Math.max(0, now - t0);
  // 저장 시각이 최근이어도 목록의 가장 새 기사가 오래됐으면(스크립트를 돌렸는데 검색 결과가 옛 기사뿐) 오래된 목록으로 본다
  const ps = (Array.isArray(news?.list) ? news.list : []).map((x) => Number(x?.p) || 0).filter((p) => p > 0 && p <= now + 3600e3);
  const newest = ps.length ? Math.max(...ps) : 0; const itemAge = newest ? Math.max(0, now - newest) : 0;
  return { fresh: ageMs <= maxAgeMs && itemAge <= itemMs, ageMs, newest };
}
export const TTL = { geo: 24 * 3600e3, wx: 20 * 60e3, air: 30 * 60e3, fx: 6 * 3600e3, news: 30 * 60e3 };
export const roundCoord = (v) => Math.round(Number(v) * 100) / 100;
const ck = (lat, lng) => `${roundCoord(lat).toFixed(2)},${roundCoord(lng).toFixed(2)}`;

async function getJson(url, ms = 7000) {
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!r.ok) throw new Error(String(r.status));
    return await r.json();
  } finally { clearTimeout(tm); }
}
/** 항목별 캐시: 같은 키(좌표/통화/언어)이고 TTL 이내면 재사용. force 면 건너뛴다. 실패하면 오래된 캐시라도 있으면 그것을 돌려준다 */
async function cached(kind, key, force, run) {
  const c = load(`pi.${kind}`, null);
  if (!force && c && c.k === key && Date.now() - c.t < TTL[kind]) return c.v;
  try { const v = await run(); save(`pi.${kind}`, { k: key, t: Date.now(), v }); return v; } catch (e) { if (c && c.k === key) return c.v; throw e; }
}

// ───────── 순수 함수(단위 테스트 대상) ─────────
/** WMO 날씨 코드 → { ico, k }  (k 는 i18n 키 pl.w.<k>) */
export function wmoInfo(code, isDay = 1) {
  const c = Number(code);
  if (c === 0) return { ico: isDay ? '☀️' : '🌙', k: 'clear' };
  if (c === 1 || c === 2) return { ico: isDay ? '🌤️' : '☁️', k: 'partly' };
  if (c === 3) return { ico: '☁️', k: 'cloudy' };
  if (c === 45 || c === 48) return { ico: '🌫️', k: 'fog' };
  if (c >= 51 && c <= 57) return { ico: '🌦️', k: 'drizzle' };
  if ((c >= 61 && c <= 67)) return { ico: '🌧️', k: 'rain' };
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return { ico: '❄️', k: 'snow' };
  if (c >= 80 && c <= 82) return { ico: '🌧️', k: 'shower' };
  if (c >= 95 && c <= 99) return { ico: '⛈️', k: 'thunder' };
  return { ico: '🌡️', k: 'cloudy' };
}
/** 미국 AQI → 단계 */
export function aqiLevel(v) {
  if (v == null || v === '') return ''; const a = Number(v); if (!Number.isFinite(a)) return '';
  return a <= 50 ? 'good' : a <= 100 ? 'mod' : a <= 150 ? 'sens' : a <= 200 ? 'bad' : a <= 300 ? 'vbad' : 'haz';
}
// 국가 → 통화(주요국). 없으면 환율 항목은 숨긴다.
export const CC_CUR = { KR: 'KRW', JP: 'JPY', CN: 'CNY', TW: 'TWD', HK: 'HKD', SG: 'SGD', ID: 'IDR', MY: 'MYR', TH: 'THB', VN: 'VND', PH: 'PHP', IN: 'INR', PK: 'PKR', BD: 'BDT', LK: 'LKR', NP: 'NPR', KH: 'KHR', LA: 'LAK', MM: 'MMK', MN: 'MNT', AE: 'AED', SA: 'SAR', QA: 'QAR', KW: 'KWD', IL: 'ILS', TR: 'TRY', EG: 'EGP', ZA: 'ZAR', NG: 'NGN', KE: 'KES', MA: 'MAD',
  GB: 'GBP', CH: 'CHF', SE: 'SEK', NO: 'NOK', DK: 'DKK', PL: 'PLN', CZ: 'CZK', HU: 'HUF', RO: 'RON', UA: 'UAH', RU: 'RUB', US: 'USD', CA: 'CAD', MX: 'MXN', BR: 'BRL', AR: 'ARS', CL: 'CLP', CO: 'COP', PE: 'PEN', AU: 'AUD', NZ: 'NZD',
  FR: 'EUR', DE: 'EUR', ES: 'EUR', IT: 'EUR', NL: 'EUR', BE: 'EUR', AT: 'EUR', PT: 'EUR', IE: 'EUR', FI: 'EUR', GR: 'EUR', SK: 'EUR', SI: 'EUR', EE: 'EUR', LV: 'EUR', LT: 'EUR', LU: 'EUR', HR: 'EUR' };
export const LANG_CUR = { ko: 'KRW', ja: 'JPY', zh: 'CNY', en: 'USD' };
/** 환율 줄: 기준 통화 목록(내 통화, USD)에서 현지 통화와 같은 것을 뺀다. 둘 다 같으면(미국인이 미국) EUR·JPY */
export function fxPairs(local, home) {
  const out = [];
  for (const f of [home, 'USD']) if (f && f !== local && !out.includes(f)) out.push(f);
  return out.length ? out : ['EUR', 'JPY'].filter((f) => f !== local);
}
/** 1 from = ? to  (USD 기준 환율표 rates 로 계산) */
export function fxRate(rates, from, to) {
  const a = rates?.[from]; const b = rates?.[to];
  return a > 0 && b > 0 ? b / a : null;
}
/** 값이 1 이상이 되도록 단위(1,10,100,…)를 올린다 — 예: 1 KRW = 0.00068 USD → 10,000 KRW = 6.8 USD */
export function pickUnit(rate) {
  let u = 1; while (rate * u < 1 && u < 1e7) u *= 10; return u;
}
const safeUrl = (u) => { try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : ''; } catch { return ''; } };
/** GDELT artlist → [{title,url,domain}] (http(s) 링크만, 제목 중복 제거, 최대 n) */
export function parseNews(j, n = 4, keywords = null) {
  const seen = new Set(); const out = [];
  for (const a of (Array.isArray(j?.articles) ? j.articles : [])) {
    const title = String(a?.title || '').replace(/\s+/g, ' ').trim().slice(0, 140); const url = safeUrl(a?.url);
    const key = title.toLowerCase();
    if (!title || !url || seen.has(key)) continue;
    if (keywords && !keywords.some((w) => key.includes(w.toLowerCase()))) continue; // 제목에 나라·수도 키워드가 있는 기사만
    seen.add(key); out.push({ title, url, domain: String(a?.domain || '').slice(0, 40) });
    if (!keywords && out.length >= n) break;
  }
  return keywords ? balancedByKeyword(out, keywords, n) : out;
}
/** 키워드마다 최신 기사를 번갈아 뽑아 n건(원래 순서 유지) — 한 키워드가 최신 n건을 독점해도 '인니'·'자카르타' 기사가 함께 보인다 */
export function balancedByKeyword(list, keywords, n) {
  if (!keywords || keywords.length < 2) return list.slice(0, n);
  const kw = keywords.map((w) => w.toLowerCase());
  const q = kw.map((w) => list.map((x, i) => [x, i]).filter(([x]) => x.title.toLowerCase().includes(w)));
  const pick = new Set(); const pos = kw.map(() => 0);
  while (pick.size < Math.min(n, list.length)) {
    let moved = false;
    for (let k = 0; k < kw.length && pick.size < n; k += 1) {
      while (pos[k] < q[k].length && pick.has(q[k][pos[k]][1])) pos[k] += 1;
      if (pos[k] < q[k].length) { pick.add(q[k][pos[k]][1]); pos[k] += 1; moved = true; }
    }
    if (!moved) break;
  }
  return [...pick].sort((x, y) => x - y).map((i) => list[i]);
}
export function parseWeather(j) {
  const c = j?.current; const d = j?.daily;
  if (!c || typeof c.temperature_2m !== 'number') return null;
  return { temp: c.temperature_2m, feels: c.apparent_temperature, hum: c.relative_humidity_2m, wind: c.wind_speed_10m, code: c.weather_code, day: c.is_day,
    hi: d?.temperature_2m_max?.[0], lo: d?.temperature_2m_min?.[0], rain: d?.precipitation_probability_max?.[0], tz: j.timezone || '' };
}
/** 현지 시각 문자열(시간대 이름이 잘못되면 빈 문자열) */
export function localTime(tz, lang, d = new Date()) {
  try { return new Intl.DateTimeFormat(lang, { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(d); } catch { return ''; }
}
export function countryName(cc, lang, type = 'region') {
  try { return new Intl.DisplayNames([lang], { type }).of(cc) || cc; } catch { return cc; }
}

// ───────── 가져오기 ─────────
export const fetchGeo = (lat, lng, lang, force) => cached('geo', `${ck(lat, lng)}|${lang}`, force, async () => {
  const q = (lg) => getJson(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${roundCoord(lat)}&longitude=${roundCoord(lng)}&localityLanguage=${lg}`);
  const [a, en] = await Promise.all([q(lang), lang === 'en' ? null : q('en').catch(() => null)]);
  const pick = (j) => String(j?.city || j?.locality || j?.principalSubdivision || '').slice(0, 60);
  return { city: pick(a), cityEn: pick(en || a), cc: /^[A-Z]{2}$/.test(a?.countryCode || '') ? a.countryCode : '' };
});
export const fetchWeather = (lat, lng, force) => cached('wx', ck(lat, lng), force, async () => {
  const w = parseWeather(await getJson(`https://api.open-meteo.com/v1/forecast?latitude=${roundCoord(lat)}&longitude=${roundCoord(lng)}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=1&wind_speed_unit=ms`));
  if (!w) throw new Error('bad weather');
  return w;
});
export const fetchAir = (lat, lng, force) => cached('air', ck(lat, lng), force, async () => {
  const j = await getJson(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${roundCoord(lat)}&longitude=${roundCoord(lng)}&current=us_aqi`);
  const v = j?.current?.us_aqi; if (typeof v !== 'number') throw new Error('bad aqi'); return { aqi: Math.round(v) };
});
export const fetchRates = (force) => cached('fx', 'usd', force, async () => {
  const j = await getJson('https://open.er-api.com/v6/latest/USD');
  if (j?.result !== 'success' || !j.rates) throw new Error('bad fx'); return { rates: j.rates, t: Date.now(), asOf: Number(j.time_last_update_unix) * 1000 || Date.now() };
});
const NEWS_LANG = { ID: 'indonesian', KR: 'korean', JP: 'japanese', TH: 'thai', VN: 'vietnamese', CN: 'chinese', TW: 'chinese', FR: 'french', DE: 'german', ES: 'spanish', IT: 'italian', BR: 'portuguese', PT: 'portuguese', RU: 'russian' };
/** mode 'local' = 그 나라 언론(가능하면 현지어) · 'ko' = 한국어 기사 중 그 나라 관련(한국어 화면에서 해외일 때) */
export const fetchNews = (geo, force, mode = 'local') => cached('news', `${geo.cityEn}|${geo.cc}|${mode}`, force, async () => {
  const run = async (query, kw = null) => parseNews(await getJson(`https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(query)}&mode=artlist&format=json&maxrecords=${kw ? 60 : 12}&sort=datedesc&timespan=2d`), kw ? 10 : 4, kw);
  if (mode === 'ko') {
    const kw = NEWS_KEYWORDS[geo.cc] || [countryName(geo.cc, 'ko')]; // 네이버가 없을 때의 보조 경로도 같은 규칙: 제목에 나라 이름·별칭·수도가 있는 기사만
    const list = await run(`(${kw.map((w) => `"${w}"`).join(' OR ')}) sourcelang:korean`, kw); if (!list.length) throw new Error('no news'); return { list, scope: 'ko' };
  }
  const ctry = countryName(geo.cc, 'en').toLowerCase().replace(/[^a-z]/g, ''); const sl = NEWS_LANG[geo.cc] ? ` sourcelang:${NEWS_LANG[geo.cc]}` : '';
  let list = geo.cityEn && ctry ? await run(`"${geo.cityEn}" sourcecountry:${ctry}${sl}`).catch(() => []) : [];
  if (list.length < 2 && ctry) list = await run(`sourcecountry:${ctry}${sl}`).catch(() => []);
  if (!list.length) throw new Error('no news');
  return { list, scope: geo.cityEn && list.length ? 'city' : 'country' };
});
