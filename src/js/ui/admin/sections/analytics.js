// 통계/분석: 기간 선택, 지표별 '측정/추정' 구분 표기, 차트, CSV 내보내기. 서버에 없는 데이터는 0 이 아니라 '집계 전'으로 표시한다.
import { h, T, btn, num, pct, card, loadInto, seg, downloadCsv, table, fmtDay } from '../ui.js';
import { lineChart, barChart, donut } from '../charts.js';

export function mount({ api }, el) {
  let days = 30; const body = h('div'); const tabs = h('div');
  el.append(h('div', { class: 'ax-pagehead' }, h('h2', { text: T('nav.analytics') }), h('span', { class: 'sp' })), tabs, body);
  const kpi = (label, v, kind) => h('div', { class: 'ax-stat static' }, h('span', { class: 'l', text: label }), h('strong', { text: v }), h('small', { class: kind === 'est' ? 'est' : '', text: kind === 'est' ? T('ana.estimated') : T('ana.measured') }));
  function load() {
    tabs.replaceChildren(seg([[7, T('ana.7d')], [30, T('ana.30d')], [90, T('ana.90d')]], days, (k) => { days = k; load(); }));
    loadInto(body, () => api.call('analytics', { from: Date.now() - days * 86400000, to: Date.now() }), (d, box) => {
      const s = d.summary; const me = s.measured; const na = !s.srv; const N = (x) => (na ? '—' : num(x)); const P = (x) => (na ? '—' : pct(x)); const hasDaily = d.daily.some((x) => x.msgs || x.reports || x.waves);
      box.append(
        h('div', { class: 'ax-grid stats' }, kpi('DAU', N(me.dau), 'm'), kpi('WAU', N(me.wau), 'm'), kpi('MAU', N(me.mau), 'm'), kpi(T('ana.stick'), P(d.kpi.stickiness), 'm'), kpi(T('ana.ret30'), P(d.kpi.retention30), 'est'), kpi(T('ana.profile'), pct(d.kpi.profileCompletion), 'm'), kpi(T('dash.phone'), pct(d.kpi.phoneRate), 'm'), kpi(T('dash.guests'), num(me.guests), 'm')),
        h('div', { class: 'ax-row end' }, btn(T('common.csv'), () => downloadCsv(`analytics-${fmtDay(Date.now())}.csv`, [{ label: 'date', k: 'd' }, { label: 'members', k: 'm' }, { label: 'guests', k: 'g' }, { label: 'messages', k: 'msgs' }, { label: 'waves', k: 'waves' }, { label: 'reports', k: 'reports' }], d.reg.map((r) => ({ ...r, ...(d.daily.find((x) => x.d === r.d) || {}) }))))),
        h('div', { class: 'ax-grid two' }, card(T('dash.regDaily'), d.reg.length ? barChart(d.reg.map((x) => x.d), [{ name: T('dash.regMember'), values: d.reg.map((x) => x.m) }, { name: T('dash.regGuest'), values: d.reg.map((x) => x.g) }], { stacked: true }) : h('p', { class: 'ax-muted', text: T('common.empty') })),
          card(T('dash.activity'), hasDaily ? lineChart(d.daily.map((x) => x.d), [{ name: T('dash.msgs'), values: d.daily.map((x) => x.msgs || 0) }, { name: T('dash.waves'), values: d.daily.map((x) => x.waves || 0) }]) : h('p', { class: 'ax-muted', text: T('dash.noDaily') }))),
        h('div', { class: 'ax-grid three' }, card(T('dash.byCountry'), donut(Object.entries(s.countries || {}))), card(T('dash.byGender'), donut([[T('gender.m'), s.gender?.m || 0], [T('gender.f'), s.gender?.f || 0], [T('gender.u'), s.gender?.u || 0]])), card(T('ana.moderation'), d.modDaily.length ? barChart(d.modDaily.map((x) => x.d), [{ name: T('nav.safety'), values: d.modDaily.map((x) => x.n) }]) : h('p', { class: 'ax-muted', text: T('common.empty') }))),
        card(T('ana.notes'), h('p', { class: 'ax-muted', text: `${T('ana.measured')}: ${d.notes.measured.join(', ')}` }), h('p', { class: 'ax-muted', text: `${T('ana.estimated')}: ${d.notes.estimated.join(', ')}` }), d.notes.truncated && h('p', { class: 'ax-muted', text: T('dash.truncated') })));
    });
  }
  load();
}
