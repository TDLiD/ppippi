// 대시보드: 서버가 집계한 실제 값(캐시 5분)만 표시한다. 값이 없으면 '—' 또는 '집계 전'으로 표시 — 임의 수치를 만들지 않는다.
import { h, T, card, btn, num, pct, ago, fmtDate, loadInto, table, modBadge, badge } from '../ui.js';
import { lineChart, barChart, donut, spark } from '../charts.js';

const stat = (label, value, sub, to, go) => h('button', { type: 'button', class: 'ax-stat', onclick: to ? () => go(to) : null, disabled: !to }, h('span', { class: 'l', text: label }), h('strong', { text: value }), sub && h('small', { text: sub }));

export function mount({ api, go }, el) {
  const iv = { v: 0 };
  const head = h('div', { class: 'ax-pagehead' }, h('h2', { text: T('nav.dashboard') }), h('span', { class: 'sp' }));
  const stamp = h('small', { class: 'ax-muted' }); const body = h('div');
  const refresh = btn(T('common.refresh'), () => run(true));
  head.append(stamp, refresh); el.append(head, body);
  function run(force, silent) {
    const draw = (d, box) => {
      const s = d.summary; const m = s.members; const me = s.measured; const lo = s.location; const so = s.social; const sf = s.safety;
      const na = !s.srv; const N = (x) => (na ? '—' : num(x)); // 서버 집계(Auth)가 없으면 0 이 아니라 '—' 로 표시한다
      stamp.textContent = `${T('dash.asof')} ${fmtDate(s.at)}${s.srv && s.srvAt ? ` · ${T('dash.srvAt')} ${fmtDate(s.srvAt)}` : ''}${s.authTruncated ? ` · ${T('dash.truncated')}` : ''}`;
      const todoItems = [['reports', T('notif.reports', { n: num(sf.reportsOpen) }), sf.reportsOpen], ['photos', T('notif.photos', { n: num(sf.photosPending) }), sf.photosPending], ['safety', T('notif.review', { n: num(m.review) }), m.review]].filter((x) => x[2] > 0);
      box.append(
        h('div', { class: 'ax-todo', role: 'status' }, h('strong', { text: T('dash.todo') }), ...(todoItems.length ? todoItems.map(([to, l]) => h('button', { type: 'button', class: 'ax-btn', onclick: () => go(to), text: l })) : [h('span', { class: 'ax-muted', text: T('dash.todoNone') })])),
        ...(na ? [h('p', { class: 'ax-hint', role: 'note', text: T('dash.srvMissing') })] : []), // append 는 false/null 을 글자로 넣으므로 배열 펼치기
        h('div', { class: 'ax-grid stats' },
          stat(T('dash.members'), num(m.total), `+${num(m.new7d)} / 7${T('unit.d')}`, 'members', go), stat(T('dash.new1d'), num(m.new1d), `${num(m.new30d)} / 30${T('unit.d')}`, 'members?filter=new', go),
          stat(T('dash.online'), num(lo.online), `${num(lo.sharing)} ${T('dash.sharing')}`, 'locations', go), stat('DAU', N(me.dau), `WAU ${N(me.wau)} · MAU ${N(me.mau)}`, 'analytics', go),
          stat(T('dash.guests'), N(me.guests), `${T('dash.disabled')} ${N(me.disabled)}`, 'members?filter=guest', go), stat(T('dash.phone'), num(m.phoneVerified), pct(m.total ? m.phoneVerified / m.total : null), 'members?filter=phone', go),
          stat(T('dash.friendships'), num(so.friendships), `${T('dash.pending')} ${num(so.pendingRequests)}`, 'social', go), stat(T('dash.convs'), num(so.conversations), `${T('dash.active24')} ${num(so.activeConversations24h)}`, 'chats', go),
          stat(T('dash.events'), num(so.events), `${T('dash.upcoming')} ${num(so.eventsActive)}`, 'events', go), stat(T('dash.reportsOpen'), num(sf.reportsOpen), `${T('dash.total')} ${num(sf.reportsTotal)}`, 'reports', go),
          stat(T('dash.photosPending'), num(sf.photosPending), '', 'photos', go), stat(T('dash.restricted'), num(m.review + m.suspended), `${T('mod.suspended')} ${num(m.suspended)}`, 'safety', go)),
        h('div', { class: 'ax-grid two' },
          card(T('dash.regDaily'), (() => { const k = Object.keys(s.regDaily || {}).slice(-30); return k.length ? barChart(k, [{ name: T('dash.regMember'), values: k.map((x) => s.regDaily[x].m) }, { name: T('dash.regGuest'), values: k.map((x) => s.regDaily[x].g) }], { stacked: true }) : h('p', { class: 'ax-muted', text: T('common.empty') }); })()),
          card(T('dash.growth'), (() => { const k = Object.keys(s.regDaily || {}); let acc = m.total - k.reduce((a, x) => a + s.regDaily[x].m + s.regDaily[x].g, 0); const vals = k.map((x) => { acc += s.regDaily[x].m + s.regDaily[x].g; return acc; }); return k.length ? lineChart(k, [{ name: T('dash.members'), values: vals }]) : h('p', { class: 'ax-muted', text: T('common.empty') }); })())),
        h('div', { class: 'ax-grid three' },
          card(T('dash.byCountry'), donut(Object.entries(s.countries || {}))), card(T('dash.byGender'), donut([[T('gender.m'), s.gender?.m || 0], [T('gender.f'), s.gender?.f || 0], [T('gender.u'), s.gender?.u || 0]])),
          card(T('dash.activity'), d.daily.length ? lineChart(d.daily.map((x) => x[0]), [{ name: T('dash.msgs'), values: d.daily.map((x) => x[1].msgs || 0) }, { name: T('dash.waves'), values: d.daily.map((x) => x[1].waves || 0) }]) : h('div', null, h('p', { class: 'ax-muted', text: T('dash.noDaily') })))),
        h('div', { class: 'ax-grid two' },
          card(T('dash.reportTrend'), d.daily.length ? barChart(d.daily.map((x) => x[0]), [{ name: T('nav.reports'), values: d.daily.map((x) => x[1].reports || 0) }]) : h('p', { class: 'ax-muted', text: T('dash.noDaily') })),
          card(T('dash.recent'), table([{ label: T('audit.time'), render: (r) => ago(r.t) }, { label: T('audit.by'), render: (r) => r.bn || r.by }, { label: T('audit.action'), render: (r) => r.a }, { label: T('audit.ok'), render: (r) => badge(r.ok ? 'OK' : 'FAIL', r.ok ? 'ok' : 'bad') }], d.recent, { empty: T('common.empty') }))));
    };
    if (silent) api.call('dashboard', { refresh: false }).then((d) => { if (body.isConnected) { body.replaceChildren(); draw(d, body); } }).catch(() => {}); // 자동 새로고침: 깜빡임 없이 조용히 교체
    else loadInto(body, () => api.call('dashboard', { refresh: !!force }), draw);
  }
  run(false);
  iv.v = setInterval(() => { if (!document.hidden) run(false, true); }, 5 * 60 * 1000);
  return () => clearInterval(iv.v);
}
