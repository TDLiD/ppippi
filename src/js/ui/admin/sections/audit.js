// 감사 로그: 서버만 기록(클라이언트 쓰기 불가). 행위자/대상/작업/기간 필터, 성공·실패, CSV 내보내기.
import { h, T, btn, table, fmtDate, short, badge, loadInto, downloadCsv, fmtDay, debounce } from '../ui.js';

export function mount({ api }, el) {
  const f = { action: h('input', { class: 'ax-input', placeholder: T('audit.action'), 'aria-label': T('audit.action'), maxlength: 40 }), target: h('input', { class: 'ax-input', placeholder: T('audit.target'), 'aria-label': T('audit.target'), maxlength: 40 }), by: h('input', { class: 'ax-input', placeholder: T('audit.by'), 'aria-label': T('audit.by'), maxlength: 40 }),
    days: h('select', { class: 'ax-input', 'aria-label': T('audit.range') }, [[1, '24h'], [7, '7d'], [30, '30d'], [0, T('mem.f.all')]].map(([v, l]) => h('option', { value: v, text: l, selected: v === 7 }))) };
  const body = h('div'); let rows = [];
  const cols = [{ k: 't', label: T('audit.time'), render: (r) => fmtDate(r.t), csv: (r) => new Date(r.t).toISOString() }, { k: 'bn', label: T('audit.by'), render: (r) => r.bn || short(r.by) }, { k: 'a', label: T('audit.action'), render: (r) => h('code', { text: r.a }) }, { k: 'tg', label: T('audit.target'), render: (r) => short(r.tg, 16) || '—' }, { k: 'rs', label: T('audit.reason'), render: (r) => r.rs || '—' },
    { k: 'ok', label: T('audit.ok'), render: (r) => badge(r.ok ? 'OK' : `FAIL${r.err ? `: ${r.err}` : ''}`, r.ok ? 'ok' : 'bad'), csv: (r) => (r.ok ? 'ok' : `fail:${r.err || ''}`) }];
  el.append(h('div', { class: 'ax-pagehead' }, h('h2', { text: T('nav.audit') })), h('div', { class: 'ax-toolbar' }, f.action, f.target, f.by, f.days, h('span', { class: 'sp' }), btn(T('common.csv'), () => downloadCsv(`audit-${fmtDay(Date.now())}.csv`, cols, rows))), body);
  const load = () => loadInto(body, () => api.call('audit', { action: f.action.value.trim(), target: f.target.value.trim(), by: f.by.value.trim(), from: Number(f.days.value) ? Date.now() - Number(f.days.value) * 86400000 : 0, limit: 200 }), (d, box) => { rows = d.rows; box.append(table(cols, rows, { empty: T('audit.none') })); });
  const dl = debounce(load, 400); [f.action, f.target, f.by].forEach((x) => x.addEventListener('input', dl)); f.days.addEventListener('change', load);
  load();
}
