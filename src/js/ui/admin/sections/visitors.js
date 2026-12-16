// 방문자: 로그인하지 않은 방문자 포함. 실시간 접속자(최근 3분) 목록 + 국가/지역 통계. IP·uid 는 저장하지 않으며 방문 단위(일별 고유 방문자 ID)로 센다.
import { h, T, btn, num, card, loadInto, seg, downloadCsv, table, fmtDate, fmtDay } from '../ui.js';
import { barChart, donut } from '../charts.js';
import { curLang } from '../strings.js';

const flagOK = (() => { try { return !/Windows/i.test(navigator.userAgent); } catch { return true; } })();
export const flagOf = (cc) => (flagOK && /^[A-Z]{2}$/.test(cc || '') && cc !== 'ZZ' ? String.fromCodePoint(...[...cc].map((c) => 0x1F1A5 + c.charCodeAt(0))) : '');
export const ccName = (cc) => { if (!/^[A-Z]{2}$/.test(cc || '') || cc === 'ZZ') return T('vis.unknown'); try { return new Intl.DisplayNames([curLang()], { type: 'region' }).of(cc) || cc; } catch { return cc; } };
const cc2 = (cc) => `${flagOf(cc) ? `${flagOf(cc)} ` : ''}${ccName(cc)}`;
const AU = () => ({ n: T('vis.au.n'), g: T('vis.au.g'), m: T('vis.au.m') });
const DV = () => ({ m: T('vis.dv.m'), t: T('vis.dv.t'), d: T('vis.dv.d') });
const ago = (ms, now) => { const s = Math.max(0, Math.round((now - ms) / 1000)); return s < 60 ? T('vis.agoS', { n: s }) : T('vis.agoM', { n: Math.round(s / 60) }); };

export function mount({ api }, el) {
  let days = 7; const live = h('div'); const body = h('div'); const tabs = h('div'); let iv = 0;
  el.append(h('div', { class: 'ax-pagehead' }, h('h2', { text: T('nav.visitors') }), h('span', { class: 'sp' })), h('p', { class: 'ax-muted', text: T('vis.note') }), card(T('vis.live'), live), tabs, body);
  const stat = (l, v) => h('div', { class: 'ax-stat static' }, h('span', { class: 'l', text: l }), h('strong', { text: v }));
  const visRow = (r, now) => ({ ...r, _ago: ago(r.t, now) });
  const cols = (now) => [
    { label: T('vis.country'), render: (r) => cc2(r.cc) }, { label: T('vis.region'), render: (r) => r.rg || '—' },
    { label: T('vis.kind'), render: (r) => AU()[r.au] || '—' }, { label: T('vis.device'), render: (r) => DV()[r.dv] || '—' },
    { label: T('vis.page'), render: (r) => r.pg || '—' }, { label: T('vis.lang'), render: (r) => r.lg || '—' },
    { label: T('vis.last'), render: (r) => (now ? ago(r.t, now) : fmtDate(r.t)) },
  ];
  async function refreshLive() {
    try {
      const d = await api.call('listVisitors', { days: 1 }); const now = d.now || Date.now();
      live.replaceChildren(h('div', { class: 'ax-grid stats' }, stat(T('vis.liveNow'), num(d.liveCount)), stat(T('vis.todayVisits'), num(d.total))),
        d.live.length ? table(cols(now), d.live.map((r) => visRow(r, now)), { caption: T('vis.live') }) : h('p', { class: 'ax-muted', text: T('vis.liveNone') }),
        h('p', { class: 'ax-muted', text: T('vis.liveHint') }));
    } catch (e) { live.replaceChildren(h('p', { class: 'ax-muted', text: T('vis.loadFail') })); }
  }
  function load() {
    tabs.replaceChildren(seg([[7, T('ana.7d')], [30, T('ana.30d')], [90, T('ana.90d')]], days, (k) => { days = k; load(); }));
    loadInto(body, () => api.call('listVisitors', { days }), (d, box) => {
      const A = AU(); const D = DV(); const pct = (n) => (d.total ? `${Math.round((n / d.total) * 100)}%` : '—');
      box.append(
        h('div', { class: 'ax-grid stats' }, stat(T('vis.total'), num(d.total)), stat(T('vis.views'), num(d.views)), stat(A.n, `${num(d.byAuth.n)} (${pct(d.byAuth.n)})`), stat(A.g, `${num(d.byAuth.g)} (${pct(d.byAuth.g)})`), stat(A.m, `${num(d.byAuth.m)} (${pct(d.byAuth.m)})`)),
        h('div', { class: 'ax-row end' }, btn(T('common.csv'), () => downloadCsv(`visitors-${fmtDay(Date.now())}.csv`, [{ label: 'day', k: 'day' }, { label: 'country', k: 'cc' }, { label: 'region', k: 'rg' }, { label: 'kind', k: 'au' }, { label: 'device', k: 'dv' }, { label: 'page', k: 'pg' }, { label: 'lang', k: 'lg' }, { label: 'last', csv: (r) => new Date(r.t).toISOString() }], d.recent))),
        h('div', { class: 'ax-grid two' }, card(T('vis.byDay'), d.byDay.length ? barChart(d.byDay.map((x) => `${x.d.slice(4, 6)}/${x.d.slice(6)}`), [{ name: T('vis.total'), values: d.byDay.map((x) => x.v) }]) : h('p', { class: 'ax-muted', text: T('vis.none') })),
          card(T('vis.byCountry'), d.byCountry.length ? donut(d.byCountry.map(([c, n]) => [`${flagOf(c)} ${ccName(c)}`.trim(), n])) : h('p', { class: 'ax-muted', text: T('vis.none') }))),
        h('div', { class: 'ax-grid two' },
          card(T('vis.countryTable'), table([{ label: T('vis.country'), render: (r) => cc2(r[0]) }, { label: T('vis.visits'), render: (r) => num(r[1]) }, { label: '%', render: (r) => pct(r[1]) }], d.byCountry, { empty: T('vis.none'), caption: T('vis.countryTable') })),
          card(T('vis.regionTable'), table([{ label: T('vis.country'), render: (r) => cc2(r[0]) }, { label: T('vis.region'), render: (r) => r[1] }, { label: T('vis.visits'), render: (r) => num(r[2]) }], d.byRegion, { empty: T('vis.regionNone'), caption: T('vis.regionTable') }))),
        h('div', { class: 'ax-grid two' }, card(T('vis.byDevice'), donut([[D.m, d.byDevice.m], [D.t, d.byDevice.t], [D.d, d.byDevice.d]])), card(T('vis.byPage'), donut(d.byPage))),
        card(T('vis.recent'), table(cols(0), d.recent.slice(0, 100), { empty: T('vis.none'), caption: T('vis.recent') })),
        d.truncated ? h('p', { class: 'ax-muted', text: T('vis.trunc') }) : null,
      );
    });
  }
  refreshLive(); load(); iv = setInterval(() => { if (document.visibilityState === 'visible') refreshLive(); }, 15000);
  return () => clearInterval(iv);
}
