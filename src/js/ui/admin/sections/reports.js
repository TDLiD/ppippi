// 신고 관리: 상태별 조회, 처리(기각/검토 중/조치 완료), 대상 제재, 내부 메모·담당자, 일괄 기각, 24시간 이상 지연 표시.
import { h, T, btn, table, ago, short, badge, modBadge, toast, errText, confirmDialog, loadInto, seg, num } from '../ui.js';

export function mount({ api, role }, el) {
  let status = 'open'; const body = h('div'); const tabs = h('div'); const picked = new Set(); const bulk = h('div', { class: 'ax-row wrap ax-bulk', hidden: true });
  el.append(h('div', { class: 'ax-pagehead' }, h('h2', { text: T('nav.reports') })), tabs, bulk, body);
  const WHY = (w) => { const k = `rep.why.${w}`; const s = T(k); return s === k ? w : s; };
  const paintBulk = () => { bulk.hidden = !picked.size; bulk.replaceChildren(h('b', { text: T('rep.selected', { n: picked.size }) }), btn(T('rep.bulkDismiss'), bulkDismiss, 'danger'), btn(T('common.cancel'), () => { picked.clear(); load(); })); };
  async function bulkDismiss() { // 같은 사유로 여러 건 기각(허위·중복 신고 정리)
    const ok = await confirmDialog({ title: T('rep.bulkDismiss'), body: T('rep.selected', { n: picked.size }), reason: true, danger: true }); if (!ok) return;
    let done = 0; let bad = 0;
    for (const id of [...picked]) { try { await api.call('reportAction', { id, action: 'dismiss', reason: ok.reason }); done += 1; } catch { bad += 1; } }
    picked.clear(); toast(`${T('common.done')}: ${done}${bad ? ` · ${T('common.error')}: ${bad}` : ''}`, bad ? 'error' : 'ok'); load();
  }
  async function resolve(r, action) { const ok = await confirmDialog({ title: T(`rep.${action}`), body: `${WHY(r.why)} → ${short(r.target, 10)}`, reason: action !== 'reviewing', danger: action === 'actioned' }); if (!ok) return; try { await api.call('reportAction', { id: r.id, action, reason: ok.reason }); toast(T('common.done'), 'ok'); load(); } catch (e) { toast(errText(e), 'error'); } }
  async function restrict(r, state) { const ok = await confirmDialog({ title: `${T('mod.apply')}: ${T(`mod.${state}`)}`, body: short(r.target, 10), reason: true, danger: state === 'suspended' }); if (!ok) return; try { await api.call('moderate', { uid: r.target, state, reason: ok.reason }); await api.call('reportAction', { id: r.id, action: 'actioned', reason: ok.reason }); toast(T('common.done'), 'ok'); load(); } catch (e) { toast(errText(e), 'error'); } }
  async function note(r) { const ok = await confirmDialog({ title: T('rep.note'), body: r.note || short(r.target, 10), reason: true }); if (!ok) return; try { await api.call('reportAction', { id: r.id, action: 'note', note: ok.reason, assignee: 'me', reason: ok.reason }); toast(T('common.saved'), 'ok'); load(); } catch (e) { toast(errText(e), 'error'); } } // 규칙(reportReview n/as 필드) 배포 전이면 RULES_DENIED 안내가 뜬다
  async function assign(r) { try { await api.call('reportAction', { id: r.id, action: 'note', assignee: 'me', reason: 'assign' }); toast(T('common.saved'), 'ok'); load(); } catch (e) { toast(errText(e), 'error'); } }
  const isOpen = (r) => !r.review || r.review === 'reviewing';
  function load() {
    paintBulk();
    tabs.replaceChildren(seg([['open', T('rep.open')], ['reviewing', T('rep.reviewing')], ['actioned', T('rep.actioned')], ['dismissed', T('rep.dismissed')], ['all', T('mem.f.all')]], status, (k) => { status = k; picked.clear(); load(); }));
    loadInto(body, () => api.call('listReports', { status, limit: 300 }), (d, box) => box.append(table([
      { label: '', render: (r) => h('input', { type: 'checkbox', 'aria-label': short(r.id, 8), checked: picked.has(r.id), onchange: (e) => { if (e.target.checked) picked.add(r.id); else picked.delete(r.id); paintBulk(); } }) },
      { label: T('audit.time'), render: (r) => h('span', null, ago(r.t), isOpen(r) && r.ageH >= 24 && h('span', null, ' ', badge(T('rep.late', { n: r.ageH }), 'bad'))) },
      { label: T('rep.target'), render: (r) => h('a', { href: `#/admin/members/${r.target}`, text: short(r.target, 10) }) }, { label: T('rep.why'), render: (r) => badge(WHY(r.why), 'warn') }, { label: T('rep.reporters'), render: (r) => num(r.reporters) },
      { label: T('mem.status'), render: (r) => modBadge(r.mod) }, { label: T('rep.review'), render: (r) => (r.review ? badge(T(`rep.${r.review}`)) : '—') },
      { label: T('rep.noteCol'), render: (r) => h('span', { class: 'ax-note-cell' }, r.as && h('small', { class: 'ax-muted', text: `${T('rep.assignee')}: ${r.as}` }), r.note ? h('span', { text: r.note }) : '—') },
      { label: '', render: (r) => h('span', { class: 'ax-row wrap' }, btn(T('rep.dismiss'), () => resolve(r, 'dismiss')), btn(T('rep.reviewing'), () => resolve(r, 'reviewing')), !r.as && btn(T('rep.assignMe'), () => assign(r)), btn(T('rep.note'), () => note(r)), btn(T('rep.sanctionReview'), () => restrict(r, 'review')), role !== 'moderator' && btn(T('rep.sanctionSuspend'), () => restrict(r, 'suspended'), 'danger')) }], d.rows, { empty: T('rep.none') })));
  }
  load();
}
