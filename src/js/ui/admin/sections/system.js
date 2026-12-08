// 시스템 상태: 서버가 실제로 측정한 값만. 측정 불가/미배포는 '확인 불가(Unavailable)'로 표시한다.
import { h, T, btn, card, badge, table, ago, fmtDate, loadInto, num } from '../ui.js';

export function mount({ api }, el) {
  const body = h('div'); el.append(h('div', { class: 'ax-pagehead' }, h('h2', { text: T('nav.system') }), h('span', { class: 'sp' }), btn(T('common.refresh'), () => load())), body);
  const st = (ok) => (ok === true ? badge(T('sys.ok'), 'ok') : ok === false ? badge(T('sys.down'), 'bad') : badge(T('common.unavailable'), ''));
  const kv = (rows) => h('dl', { class: 'ax-kv' }, rows.map(([k, v]) => [h('dt', { text: k }), h('dd', null, v)]));
  const load = () => loadInto(body, () => api.call('system', {}), (d, box) => {
    box.append(h('div', { class: 'ax-grid three' },
      card('Realtime Database', kv([[T('sys.status'), st(d.db.ok)], [T('sys.latency'), d.db.ms != null ? `${d.db.ms} ms` : T('common.unavailable')]])), card('Authentication', kv([[T('sys.status'), st(d.auth.ok)], [T('sys.latency'), d.auth.ms != null ? `${d.auth.ms} ms` : T('common.unavailable')]])),
      card('Cloud Functions', kv([[T('sys.status'), st(d.functions.ok)], [T('sys.version'), d.deployed || T('common.unavailable')], ['Node', d.functions.node || T('common.unavailable')], [T('sys.region'), d.functions.region || T('common.unavailable')], [T('sys.fails'), num(d.failures24h)]]))),
      h('div', { class: 'ax-grid two' }, card('FCM', kv([[T('sys.status'), d.fcm.configured ? badge(T('sys.configured'), 'ok') : badge(T('sys.notConfigured'), 'warn')]])),
        card(T('sys.jobs'), Object.keys(d.jobs).length ? table([{ label: T('sys.job'), render: (r) => r[0] }, { label: T('sys.lastRun'), render: (r) => ago(r[1].t) }, { label: T('sys.status'), render: (r) => (r[1].ok === false ? badge(r[1].err || 'FAIL', 'bad') : badge('OK', 'ok')) }], Object.entries(d.jobs), { empty: T('common.empty') }) : h('p', { class: 'ax-muted', text: T('sys.noJobs') }))),
      card(T('sys.logs'), table([{ label: T('audit.time'), render: (r) => fmtDate(r.t) }, { label: T('sys.src'), render: (r) => r.src }, { label: T('sys.msg'), render: (r) => r.msg }], d.logs, { empty: T('sys.noLogs') })));
  });
  load();
}
