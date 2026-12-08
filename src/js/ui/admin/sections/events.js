// 모임(이벤트) 관리: 조회/검색/상태 필터 · 숨김/복원 · 취소(삭제).
import { h, T, btn, table, fmtDate, short, badge, toast, errText, confirmDialog, loadInto, sel, debounce, num } from '../ui.js';

export function mount({ api, role }, el) {
  let q = ''; let status = 'all'; const body = h('div');
  const qi = h('input', { class: 'ax-input', type: 'search', placeholder: T('ev.search'), 'aria-label': T('ev.search'), maxlength: 60, oninput: debounce(() => { q = qi.value.trim(); load(); }, 350) });
  el.append(h('div', { class: 'ax-pagehead' }, h('h2', { text: T('nav.events') })), h('div', { class: 'ax-toolbar' }, qi, sel([['all', T('mem.f.all')], ['upcoming', T('ev.upcoming')], ['past', T('ev.past')], ['hidden', T('ev.hidden')]], status, (v) => { status = v; load(); }, T('mem.filter'))), body);
  async function act(r, action, label, danger) { const ok = await confirmDialog({ title: label, body: r.title, reason: true, danger }); if (!ok) return; try { await api.call('eventAction', { id: r.id, action, reason: ok.reason }); toast(T('common.done'), 'ok'); load(); } catch (e) { toast(errText(e), 'error'); } }
  const load = () => loadInto(body, () => api.call('listEvents', { q, status }), (d, box) => box.append(table([{ label: T('ev.title'), render: (r) => h('b', { text: r.title }) }, { label: T('ev.host'), render: (r) => `${r.hostName || ''} (${short(r.host, 6)})` }, { label: T('ev.place'), render: (r) => r.place || '—' }, { label: T('ev.at'), render: (r) => fmtDate(r.at) },
    { label: T('ev.people'), render: (r) => `${num(r.joined)}/${num(r.cap)}${r.requests ? ` (+${r.requests})` : ''}` }, { label: T('mem.status'), render: (r) => badge(T(`ev.${r.status}`), r.status === 'hidden' ? 'bad' : r.status === 'upcoming' ? 'ok' : '') },
    { label: '', render: (r) => h('span', { class: 'ax-row wrap' }, r.status === 'hidden' ? btn(T('ev.unhide'), () => act(r, 'unhide', T('ev.unhide'))) : btn(T('ev.hide'), () => act(r, 'hide', T('ev.hide'), true)), btn(T('ev.cancel'), () => act(r, 'cancel', T('ev.cancel'), true), 'danger')) }], d.rows, { empty: T('common.empty') })));
  load();
}
