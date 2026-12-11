// "내 위치 정보" 카드(v5.2.17): 현재 위치의 날씨·대기질·현지 시간·환율·현지 뉴스. 위치가 켜져 있을 때만 외부 요청을 보낸다.
// 항목(날씨/대기질/환율/뉴스)은 각각 독립으로 그려져 하나가 실패해도 나머지는 보인다. 모든 외부 문자열은 textContent 로만 넣는다.
import { h, setText } from '../../utils/dom.js';
import { t, getLang } from '../../i18n/index.js';
import { actions } from '../../core/actions.js';
import { NEWS_KEYWORDS } from '../../config/news-keywords.js';
import { newsFreshness } from '../../services/placeinfo.js';
import { formatAgo } from '../../utils/geo.js';
import { fetchGeo, fetchWeather, fetchAir, fetchRates, fetchNews, wmoInfo, aqiLevel, CC_CUR, LANG_CUR, fxPairs, fxRate, pickUnit, localTime, countryName } from '../../services/placeinfo.js';

const nf2 = (v) => new Intl.NumberFormat(getLang(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
const nf = (v, lang) => new Intl.NumberFormat(lang, { maximumFractionDigits: v >= 100 ? 0 : v >= 1 ? 2 : 4 }).format(v);

export function createPlaceInfo() {
  const lang = getLang();
  const title = h('h2', { text: `📍 ${t('pl.title')}` });
  const refresh = h('button', { class: 'btn btn-ghost btn-sm pl-refresh', type: 'button', title: t('pl.refresh'), 'aria-label': t('pl.refresh'), text: '↻' });
  const head = h('div', { class: 'pl-top' }, title, refresh);
  const where = h('div', { class: 'pl-where' }); const clock = h('span', { class: 'pl-clock' });
  const wx = h('div', { class: 'pl-block pl-wx' }); const fx = h('div', { class: 'pl-block pl-fx' }); const news = h('div', { class: 'pl-block pl-news' });
  const body = h('div', { class: 'pl-body' }, h('div', { class: 'pl-headline' }, where, clock), wx, fx, news, h('p', { class: 'pl-foot small muted', text: t('pl.foot') }));
  const offBtn = h('button', { class: 'btn btn-primary btn-sm', type: 'button', text: t('pl.locate'), onclick: () => actions.locate() });
  const offMsg = h('p', { class: 'muted', text: t('pl.off') });
  const off = h('div', { class: 'pl-off' }, offMsg, offBtn);
  const el = h('section', { class: 'panel dash-card dash-place', id: 'place-card' }, head, body, off);
  let key = ''; let seq = 0; let tz = ''; let dead = false;

  const sect = (label, ...kids) => [h('h3', { class: 'pl-h', text: label }), ...kids];
  const msg = (text, cls = '') => h('p', { class: `pl-msg small muted ${cls}`, text });
  const failed = () => msg(t('pl.unavail'));

  function paintWx(w, a) {
    const i = wmoInfo(w.code, w.day); const lv = a ? aqiLevel(a.aqi) : '';
    const facts = [t('pl.feels', { v: Math.round(w.feels ?? w.temp) }), Number.isFinite(w.hi) && Number.isFinite(w.lo) && t('pl.hiLo', { hi: Math.round(w.hi), lo: Math.round(w.lo) }), Number.isFinite(w.rain) && t('pl.rain', { v: Math.round(w.rain) }), Number.isFinite(w.hum) && t('pl.humid', { v: Math.round(w.hum) }), Number.isFinite(w.wind) && t('pl.wind', { v: Math.round(w.wind * 10) / 10 })].filter(Boolean);
    wx.replaceChildren(h('div', { class: 'pl-wx-main' }, h('span', { class: 'pl-wx-ico', 'aria-hidden': 'true', text: i.ico }), h('strong', { class: 'pl-temp', text: `${Math.round(w.temp)}°` }), h('span', { class: 'pl-wx-desc', text: t(`pl.w.${i.k}`) }),
      lv && h('span', { class: `pl-aqi aq-${lv}`, title: `US AQI ${a.aqi}`, text: `${t('pl.air')} ${a.aqi} · ${t(`pl.aq.${lv}`)}` })), h('div', { class: 'pl-facts' }, facts.map((f) => h('span', { text: f }))));
  }
  /** fxRef: 관리자가 RTDB(fxRef/IDR_KRW)에 넣어 둔 은행 매매기준율 {v,d,u}. 5일 이내면 이것을 '오늘 환율'로 쓰고, 없거나 오래되면 시장 환율로 계산한다. */
  const freshRef = (r) => r && Number(r.v) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(r.d || '') && Date.now() - Date.parse(`${r.d}T00:00:00+09:00`) < 5 * 86400000;
  function paintFx(cc, rates, asOf, ref) {
    const local = CC_CUR[cc]; if (!local) { fx.replaceChildren(); return; }
    const home = LANG_CUR[lang] || 'USD';
    const rows = [];
    if (home !== local) { // 내 통화 기준 '오늘 환율'(현지 통화 → 내 통화): 100 IDR = 7.15 KRW
      const off = freshRef(ref); const r = off ? Number(ref.v) / (Number(ref.u) || 100) : fxRate(rates, local, home);
      if (r != null) {
        const u = off ? (Number(ref.u) || 100) : pickUnit(r); const inv = r > 0 ? 1 / r : null;
        rows.push(h('div', { class: 'pl-fx-row main' }, h('span', { text: `${t('pl.fxToday')} · ${nf(u, lang)} ${local}` }), h('b', { text: `${nf2(r * u)} ${home}` }), inv != null && h('small', { class: 'muted', text: t('pl.fxInv', { to: home, from: local, v: nf2(inv) }) })));
      }
    }
    for (const from of fxPairs(local, home).filter((f) => f !== home)) {
      const r = fxRate(rates, from, local); if (r == null) continue; const u = pickUnit(r);
      rows.push(h('div', { class: 'pl-fx-row' }, h('span', { text: `${nf(u, lang)} ${from}` }), h('b', { text: `${nf(r * u, lang)} ${local}` })));
    }
    const d = asOf ? new Intl.DateTimeFormat(lang, { month: 'short', day: 'numeric' }).format(asOf) : '';
    const note = freshRef(ref) && home !== local ? t('pl.fxOfficial', { d: ref.d.replace(/-/g, '.') }) : d ? t('pl.fxAsOf', { d }) : t('pl.fxNote');
    fx.replaceChildren(...(rows.length ? sect(`💱 ${t('pl.fx')}`, ...rows, h('small', { class: 'muted', text: note })) : []));
  }
  // 서버 뉴스 캐시(네이버 + 현지 RSS)를 화면용으로 정리. 표시 직전에 한 번 더 거른다: 제목에 나라 이름·별칭·수도가 없는 네이버 기사는 (예전 캐시에 섞여 있어도) 보이지 않는다
  let lastGeo = null; let loadedAt = 0; let loadedDay = '';
  function applyPlaceData(g, p) {
    const kw = (NEWS_KEYWORDS[g.cc] || [countryName(g.cc, 'ko')]).map((w) => w.toLowerCase());
    const ok = Array.isArray(p.news?.list) ? p.news.list.filter((x) => { const tt = String(x?.t || '').toLowerCase(); return tt && kw.some((w) => tt.includes(w)); }) : [];
    const fr = newsFreshness(p.news); naver = ok.length ? { ...p.news, list: ok, fresh: fr.fresh, newest: Math.max(0, ...ok.map((x) => Number(x.p) || 0)) } : null;
    // v6.3.0 현지 뉴스(서버가 키 없이 가져오는 Google News 국가 헤드라인, 현지어). 저장이 최근이고 가장 새 기사가 36시간 안일 때만 '신선'
    const lst = Array.isArray(p.news?.loc) ? p.news.loc.filter((x) => x && x.t && /^https?:\/\//.test(String(x.u || ''))).slice(0, 10) : [];
    const fl = newsFreshness({ t: p.news?.lt, list: lst.map((x) => ({ p: x.p })) }, Date.now(), { maxAgeMs: 4 * 3600e3, itemMs: 36 * 3600e3 });
    locNews = lst.length ? { list: lst, fresh: fl.fresh, newest: Math.max(0, ...lst.map((x) => Number(x.p) || 0)), t: Number(p.news?.lt) || 0 } : null;
  }
  let locNews = null;
  /** 서버 캐시만 다시 읽어 뉴스를 갱신(날씨·환율은 그대로). 대시보드를 켜 둔 채 날짜가 바뀌거나 오래 지나도 오늘 뉴스가 보이게 한다 */
  function reloadNews() {
    if (dead || !lastGeo || !last || document.hidden) return;
    const g = lastGeo; const my = seq; loadedAt = Date.now(); loadedDay = new Date().toDateString();
    Promise.resolve(actions.placeData?.(g.cc, `${CC_CUR[g.cc] || 'XXX'}_${LANG_CUR[lang] || 'USD'}`)).catch(() => null).then((x) => { if (dead || my !== seq) return; applyPlaceData(g, x || {}); loadNews(g, false); });
  }
  let newsMode = ''; let naver = null;
  function loadNews(g, force) {
    const my = seq; const abroadKo = lang === 'ko' && g.cc && g.cc !== 'KR';
    if (!newsMode) newsMode = abroadKo ? 'ko' : 'local'; // 한국어 화면 + 해외: 네이버(한국어) 뉴스를 먼저
    const showNaver = () => paintNews(g, { scope: 'naver', asOf: naver.newest || naver.t, stale: !naver.fresh, list: [...naver.list].sort((a, b) => (b.p || 0) - (a.p || 0)).map((x) => ({ title: x.t, url: x.u, src: x.s || '', at: x.p || 0 })) });
    const fail = () => { if (dead || my !== seq) return; if (newsMode === 'local' && locNews) { showLoc(true); return; } if (naver && newsMode === 'ko') { showNaver(); return; } if (naver) { showNaver(); return; } news.replaceChildren(...sect(`📰 ${t('pl.news')}`, newsTabs(g), msg(t(newsMode === 'ko' ? 'pl.newsEmpty' : 'pl.unavail')))); };
    const showLoc = (stale) => paintNews(g, { scope: 'country', list: locNews.list.map((x) => ({ title: x.t, url: x.u, src: x.s || '', at: x.p || 0 })), stale });
    if (newsMode === 'local' && locNews?.fresh) { showLoc(false); return; } // 서버가 방금 채운 현지 헤드라인 — 외부 실시간 검색보다 먼저
    if (newsMode === 'ko' && naver?.fresh) { showNaver(); return; } // 서버가 채운 네이버 뉴스 캐시(최근 3시간 이내만) — 최신순, 최대 10건
    // 캐시가 없거나 오래됐으면(예: 서버 갱신이 멈춤) 어제 뉴스를 '최신'처럼 보여주지 않고 실시간 검색으로 오늘 기사를 찾는다. 그것도 실패하면 오래된 캐시를 '언제 것'인지 밝혀 보여준다
    fetchNews(g, force, newsMode).then((n) => { if (!dead && my === seq) paintNews(g, naver && newsMode === 'ko' ? { ...n, staleNaver: naver.newest || naver.t } : n); }).catch(fail);
  }
  const stamp = (ms) => { const d = new Date(ms); const z = (n) => String(n).padStart(2, '0'); return `${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`; }; // 발행 시각(기기 시간대)
  const newsTabs = (g) => (lang === 'ko' && g.cc && g.cc !== 'KR'
    ? h('div', { class: 'pl-tabs', role: 'tablist' }, [['local', 'pl.tabLocal'], ['ko', 'pl.tabKo']].map(([m, k]) => h('button', { class: `pl-tab${newsMode === m ? ' on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(newsMode === m), text: t(k), onclick: () => { if (newsMode !== m) { newsMode = m; loadNews(g, false); } } })))
    : '');
  // 가장 새 기사가 하루 넘게 지났으면 '오늘 기사가 아직 없다'고 솔직하게 알린다(어제 뉴스를 최신처럼 보이지 않게)
  const oldNote = (n) => { const newest = Math.max(0, ...n.list.map((x) => Number(x.at) || 0)); return newest && Date.now() - newest > 24 * 3600e3 ? h('small', { class: 'pl-old', text: t('pl.newsOldest', { ago: formatAgo(newest) }) }) : ''; };
  function paintNews(geo, n) {
    const place = n.scope === 'city' ? geo.city : countryName(geo.cc, lang);
    news.replaceChildren(...sect(`📰 ${t('pl.news')}`, newsTabs(geo), h('small', { class: 'muted', text: n.scope === 'naver' ? `${t('pl.newsNaver', { place: countryName(geo.cc, lang), n: n.list.length })}${n.stale && n.asOf ? ` · ${t('pl.newsStaleAt', { ago: formatAgo(n.asOf) })}` : ''}` : n.scope === 'ko' ? `${t('pl.newsKo', { place })}${n.staleNaver ? ` · ${t('pl.newsLive')}` : ''}` : `${t(n.scope === 'city' ? 'pl.newsCity' : 'pl.newsCountry', { place })} · ${t('pl.newsLang')}` }),
      oldNote(n),
      h('ul', { class: `pl-news-list${n.list.length > 5 ? ' long' : ''}` }, n.list.map((x) => h('li', {}, h('div', { class: 'pl-news-row' }, h('a', { href: x.url, target: '_blank', rel: 'noopener noreferrer nofollow', text: x.title }), x.at ? h('time', { class: 'pl-news-at muted', datetime: new Date(x.at).toISOString(), text: stamp(x.at) }) : ''), h('small', { class: 'muted', text: x.src || x.domain || '' }))))));
  }
  const tickClock = () => { const s = tz ? localTime(tz, lang) : ''; setText(clock, s ? `🕒 ${s}` : ''); };

  async function load(lat, lng, force) {
    const my = ++seq; const live = () => !dead && my === seq;
    wx.replaceChildren(msg(t('pl.loading'))); fx.replaceChildren(); news.replaceChildren(); where.textContent = ''; tz = ''; tickClock();
    const geoP = fetchGeo(lat, lng, lang, force); const wxP = fetchWeather(lat, lng, force); const airP = fetchAir(lat, lng, force).catch(() => null); const fxP = fetchRates(force); fxP.catch(() => {}); // 지명 조회가 실패해도 이 약속의 거절이 '처리되지 않은 오류'로 남지 않게 한다
    geoP.then((g) => { if (!live()) return; where.textContent = [g.city, countryName(g.cc, lang)].filter(Boolean).join(' · ');
      const pd = Promise.resolve(actions.placeData?.(g.cc, `${CC_CUR[g.cc] || 'XXX'}_${LANG_CUR[lang] || 'USD'}`)).catch(() => null).then((x) => x || {}); // 네이버 뉴스 캐시·매매기준율(RTDB). 실패/없음이면 공개 API 로 대체
      fxP.then((r) => pd.then((p) => { if (live()) paintFx(g.cc, r.rates, r.asOf, p.fx); })).catch(() => {});
      lastGeo = g; loadedAt = Date.now(); loadedDay = new Date().toDateString();
      pd.then((p) => { applyPlaceData(g, p); if (live()) loadNews(g, force); });
    }).catch(() => { if (live()) where.textContent = ''; });
    try { const [w, a] = await Promise.all([wxP, airP]); if (!live()) return; tz = w.tz; paintWx(w, a); tickClock(); } catch { if (live()) wx.replaceChildren(failed()); }
  }

  let last = null;
  refresh.onclick = () => { if (last) load(last.lat, last.lng, true); };
  const timer = setInterval(tickClock, 30000);
  // v6.3.0: 위치가 같으면 뉴스를 다시 불러오지 않던 문제 — 15분마다, 그리고 화면으로 돌아왔을 때(10분 이상 지났거나 날짜가 바뀐 경우) 서버 뉴스 캐시를 다시 읽는다
  const newsTimer = setInterval(() => { if (Date.now() - loadedAt >= 14 * 60e3) reloadNews(); }, 5 * 60e3);
  const onVis = () => { if (!document.hidden && lastGeo && (Date.now() - loadedAt >= 10 * 60e3 || loadedDay !== new Date().toDateString())) reloadNews(); };
  document.addEventListener('visibilitychange', onVis);
  return {
    el,
    /** 상태가 바뀔 때마다 호출. 좌표(소수 둘째 자리)가 바뀐 경우에만 다시 가져온다 */
    update(s) {
      const ok = Boolean(s.me && s.locStatus === 'ok' && Number.isFinite(s.me.lat) && Number.isFinite(s.me.lng));
      body.hidden = !ok; off.hidden = ok; refresh.hidden = !ok;
      offBtn.hidden = s.locStatus === 'asking'; setText(offMsg, t(s.locStatus === 'asking' ? 'dash.locAsking' : 'pl.off')); // 허용한 기기가 위치를 자동으로 다시 확인하는 동안에는 버튼 대신 안내만
      if (!ok) { key = ''; last = null; return; }
      const k = `${s.me.lat.toFixed(2)},${s.me.lng.toFixed(2)}`; last = { lat: s.me.lat, lng: s.me.lng };
      if (k === key) return; key = k; load(s.me.lat, s.me.lng, false);
    },
    destroy() { dead = true; seq += 1; clearInterval(timer); clearInterval(newsTimer); document.removeEventListener('visibilitychange', onVis); },
  };
}
