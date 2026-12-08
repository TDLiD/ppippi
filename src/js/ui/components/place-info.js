// "내 위치 정보" 카드(v5.2.17): 현재 위치의 날씨·대기질·현지 시간·환율·현지 뉴스. 위치가 켜져 있을 때만 외부 요청을 보낸다.
// 항목(날씨/대기질/환율/뉴스)은 각각 독립으로 그려져 하나가 실패해도 나머지는 보인다. 모든 외부 문자열은 textContent 로만 넣는다.
import { h, setText } from '../../utils/dom.js';
import { t, getLang } from '../../i18n/index.js';
import { actions } from '../../core/actions.js';
import { fetchGeo, fetchWeather, fetchAir, fetchRates, fetchNews, wmoInfo, aqiLevel, CC_CUR, LANG_CUR, fxPairs, fxRate, pickUnit, localTime, countryName } from '../../services/placeinfo.js';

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
  const off = h('div', { class: 'pl-off' }, h('p', { class: 'muted', text: t('pl.off') }), offBtn);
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
  function paintFx(cc, rates) {
    const local = CC_CUR[cc]; if (!local) { fx.replaceChildren(); return; }
    const home = LANG_CUR[lang] || 'USD';
    const rows = fxPairs(local, home).map((from) => {
      const r = fxRate(rates, from, local); if (r == null) return null;
      const u = pickUnit(r);
      return h('div', { class: 'pl-fx-row' }, h('span', { text: `${nf(u, lang)} ${from}` }), h('b', { text: `${nf(r * u, lang)} ${local}` }));
    }).filter(Boolean);
    fx.replaceChildren(...(rows.length ? sect(`💱 ${t('pl.fx')}`, ...rows, h('small', { class: 'muted', text: t('pl.fxNote') })) : []));
  }
  function paintNews(geo, n) {
    const place = n.scope === 'city' ? geo.city : countryName(geo.cc, lang);
    news.replaceChildren(...sect(`📰 ${t('pl.news')}`, h('small', { class: 'muted', text: `${t(n.scope === 'city' ? 'pl.newsCity' : 'pl.newsCountry', { place })} · ${t('pl.newsLang')}` }),
      h('ul', { class: 'pl-news-list' }, n.list.map((x) => h('li', {}, h('a', { href: x.url, target: '_blank', rel: 'noopener noreferrer nofollow', text: x.title }), h('small', { class: 'muted', text: x.domain }))))));
  }
  const tickClock = () => { const s = tz ? localTime(tz, lang) : ''; setText(clock, s ? `🕒 ${s}` : ''); };

  async function load(lat, lng, force) {
    const my = ++seq; const live = () => !dead && my === seq;
    wx.replaceChildren(msg(t('pl.loading'))); fx.replaceChildren(); news.replaceChildren(); where.textContent = ''; tz = ''; tickClock();
    const geoP = fetchGeo(lat, lng, lang, force); const wxP = fetchWeather(lat, lng, force); const airP = fetchAir(lat, lng, force).catch(() => null); const fxP = fetchRates(force); fxP.catch(() => {}); // 지명 조회가 실패해도 이 약속의 거절이 '처리되지 않은 오류'로 남지 않게 한다
    geoP.then((g) => { if (!live()) return; where.textContent = [g.city, countryName(g.cc, lang)].filter(Boolean).join(' · ');
      fxP.then((r) => { if (live()) paintFx(g.cc, r.rates); }).catch(() => {});
      fetchNews(g, force).then((n) => { if (live()) paintNews(g, n); }).catch(() => { if (live()) news.replaceChildren(...sect(`📰 ${t('pl.news')}`, msg(t('pl.none')))); });
    }).catch(() => { if (live()) where.textContent = ''; });
    try { const [w, a] = await Promise.all([wxP, airP]); if (!live()) return; tz = w.tz; paintWx(w, a); tickClock(); } catch { if (live()) wx.replaceChildren(failed()); }
  }

  let last = null;
  refresh.onclick = () => { if (last) load(last.lat, last.lng, true); };
  const timer = setInterval(tickClock, 30000);
  return {
    el,
    /** 상태가 바뀔 때마다 호출. 좌표(소수 둘째 자리)가 바뀐 경우에만 다시 가져온다 */
    update(s) {
      const ok = Boolean(s.me && s.locStatus === 'ok' && Number.isFinite(s.me.lat) && Number.isFinite(s.me.lng));
      body.hidden = !ok; off.hidden = ok; refresh.hidden = !ok;
      if (!ok) { key = ''; last = null; return; }
      const k = `${s.me.lat.toFixed(2)},${s.me.lng.toFixed(2)}`; last = { lat: s.me.lat, lng: s.me.lng };
      if (k === key) return; key = k; load(s.me.lat, s.me.lng, false);
    },
    destroy() { dead = true; seq += 1; clearInterval(timer); },
  };
}
