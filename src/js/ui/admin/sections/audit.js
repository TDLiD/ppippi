// 감사 로그: 서버만 기록(클라이언트 쓰기 불가). 행위자/대상/작업/기간 필터, 성공·실패, CSV 내보내기.
import { h, T, btn, table, fmtDate, short, badge, loadInto, downloadCsv, fmtDay, debounce, card, toast, errText } from '../ui.js';

export function mount({ api }, el) {
  const f = { action: h('input', { class: 'ax-input', placeholder: T('audit.action'), 'aria-label': T('audit.action'), maxlength: 40 }), target: h('input', { class: 'ax-input', placeholder: T('audit.target'), 'aria-label': T('audit.target'), maxlength: 40 }), by: h('input', { class: 'ax-input', placeholder: T('audit.by'), 'aria-label': T('audit.by'), maxlength: 40 }),
    days: h('select', { class: 'ax-input', 'aria-label': T('audit.range') }, [[1, '24h'], [7, '7d'], [30, '30d'], [0, T('mem.f.all')]].map(([v, l]) => h('option', { value: v, text: l, selected: v === 7 }))) };
  const body = h('div'); let rows = [];
  const cols = [{ k: 't', label: T('audit.time'), render: (r) => fmtDate(r.t), csv: (r) => new Date(r.t).toISOString() }, { k: 'bn', label: T('audit.by'), render: (r) => r.bn || short(r.by) }, { k: 'a', label: T('audit.action'), render: (r) => h('code', { text: r.a }) }, { k: 'tg', label: T('audit.target'), render: (r) => short(r.tg, 16) || '—' }, { k: 'rs', label: T('audit.reason'), render: (r) => r.rs || '—' },
    { k: 'ok', label: T('audit.ok'), render: (r) => badge(r.ok ? 'OK' : `FAIL${r.err ? `: ${r.err}` : ''}`, r.ok ? 'ok' : 'bad'), csv: (r) => (r.ok ? 'ok' : `fail:${r.err || ''}`) }];
  el.append(h('div', { class: 'ax-pagehead' }, h('h2', { text: T('nav.audit') })), h('div', { class: 'ax-toolbar' }, f.action, f.target, f.by, f.days, h('span', { class: 'sp' }), btn(T('common.csv'), () => downloadCsv(`audit-${fmtDay(Date.now())}.csv`, cols, rows))), body);
  const args = (cursor) => ({ action: f.action.value.trim(), target: f.target.value.trim(), by: f.by.value.trim(), from: Number(f.days.value) ? Date.now() - Number(f.days.value) * 86400000 : 0, limit: 200, cursor });
  function paint(box, next) { // 표 + 관리자별 활동 요약(불러온 기록 기준) + 더 보기(커서)
    const by = {}; rows.forEach((r) => { const k = r.bn || short(r.by); (by[k] ||= { n: 0, bad: 0, last: 0 }); by[k].n += 1; if (!r.ok) by[k].bad += 1; by[k].last = Math.max(by[k].last, r.t || 0); });
    const act = Object.entries(by).sort((x, y) => y[1].n - x[1].n);
    const more = h('div', { class: 'ax-row center' }, next ? btn(T('common.more'), async () => { try { const d2 = await api.call('audit', args(next)); rows = rows.concat(d2.rows); box.replaceChildren(); paint(box, d2.next); } catch (e) { toast(errText(e), 'error'); } }) : h('small', { class: 'ax-muted', text: T('mem.count', { n: rows.length }) }));
    box.append(...[act.length ? card(T('audit.activity', { n: rows.length }), table([{ label: T('audit.by'), render: (r) => r[0] }, { label: T('audit.count'), render: (r) => String(r[1].n) }, { label: T('audit.failed'), render: (r) => (r[1].bad ? badge(String(r[1].bad), 'bad') : '0') }, { label: T('audit.lastAt'), render: (r) => fmtDate(r[1].last) }], act)) : null, table(cols, rows, { empty: T('audit.none') }), more].filter(Boolean));
  }
  const load = () => loadInto(body, () => api.call('audit', args(null)), (d, box) => { rows = d.rows; paint(box, d.next); });
  const dl = debounce(load, 400); [f.action, f.target, f.by].forEach((x) => x.addEventListener('input', dl)); f.days.addEventListener('change', load);
  load();
}
