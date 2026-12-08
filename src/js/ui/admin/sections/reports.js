// 신고 관리(기존 v3.16 신고 검토를 서버 호출로 확장): 상태별 조회, 처리(기각/검토 중/조치 완료), 대상 제재까지 한 화면에서.
import { h, T, btn, table, ago, short, badge, modBadge, toast, errText, confirmDialog, loadInto, seg, num } from '../ui.js';

export function mount({ api, go, role }, el, { query }) {
  let status = 'open'; const body = h('div'); const tabs = h('div');
  el.append(h('div', { class: 'ax-pagehead' }, h('h2', { text: T('nav.reports') })), tabs, body);
  const WHY = (w) => { const k = `rep.why.${w}`; const s = T(k); return s === k ? w : s; };
  async function resolve(r, action) { const ok = await confirmDialog({ title: T(`rep.${action}`), body: `${WHY(r.why)} → ${short(r.target, 10)}`, reason: action !== 'reviewing', danger: action === 'actioned' }); if (!ok) return; try { await api.call('reportAction', { id: r.id, action, reason: ok.reason }); toast(T('common.done'), 'ok'); load(); } catch (e) { toast(errText(e), 'error'); } }
  async function restrict(r, state) { const ok = await confirmDialog({ title: `${T('mod.apply')}: ${T(`mod.${state}`)}`, body: short(r.target, 10), reason: true, danger: state === 'suspended' }); if (!ok) return; try { await api.call('moderate', { uid: r.target, state, reason: ok.reason }); await api.call('reportAction', { id: r.id, action: 'actioned', reason: ok.reason }); toast(T('common.done'), 'ok'); load(); } catch (e) { toast(errText(e), 'error'); } }
  function load() {
    tabs.replaceChildren(seg([['open', T('rep.open')], ['reviewing', T('rep.reviewing')], ['actioned', T('rep.actioned')], ['dismissed', T('rep.dismissed')], ['all', T('mem.f.all')]], status, (k) => { status = k; load(); }));
    loadInto(body, () => api.call('listReports', { status }), (d, box) => box.append(table([{ label: T('audit.time'), render: (r) => ago(r.t) }, { label: T('rep.target'), render: (r) => h('a', { href: `#/admin/members/${r.target}`, text: short(r.target, 10) }) }, { label: T('rep.why'), render: (r) => badge(WHY(r.why), 'warn') }, { label: T('rep.reporters'), render: (r) => num(r.reporters) },
      { label: T('mem.status'), render: (r) => modBadge(r.mod) }, { label: T('rep.review'), render: (r) => (r.review ? badge(T(`rep.${r.review}`)) : '—') },
      { label: '', render: (r) => h('span', { class: 'ax-row wrap' }, btn(T('rep.dismiss'), () => resolve(r, 'dismiss')), btn(T('rep.reviewing'), () => resolve(r, 'reviewing')), btn(T('rep.sanctionReview'), () => restrict(r, 'review')), role !== 'moderator' && btn(T('rep.sanctionSuspend'), () => restrict(r, 'suspended'), 'danger')) }], d.rows, { empty: T('rep.none') })));
  }
  load();
}
