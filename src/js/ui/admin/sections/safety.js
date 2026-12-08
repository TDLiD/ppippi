// 안전/제재 센터: 제한 중인 회원(검토/제한/정지/영구차단) 목록, 만료 시각, 해제. 상태 변경은 서버가 위치 노출 중단·쓰기 제한(규칙)을 강제한다.
import { h, T, btn, table, ago, short, badge, modBadge, toast, errText, confirmDialog, loadInto, seg, fmtDate, card } from '../ui.js';

export function mount({ api, go, role }, el) {
  let filter = 'review'; const body = h('div'); const tabs = h('div');
  el.append(h('div', { class: 'ax-pagehead' }, h('h2', { text: T('nav.safety') })), h('p', { class: 'ax-muted', text: T('safe.note') }), tabs, body);
  async function lift(r) { const ok = await confirmDialog({ title: T('safe.lift'), body: r.n, reason: false }); if (!ok) return; try { await api.call('moderate', { uid: r.uid, state: 'active', reason: 'lift' }); toast(T('common.done'), 'ok'); load(); } catch (e) { toast(errText(e), 'error'); } }
  function load() {
    tabs.replaceChildren(seg([['review', T('safe.watch')], ['suspended', T('safe.blocked')]], filter, (k) => { filter = k; load(); }));
    loadInto(body, () => api.call('listMembers', { filter, limit: 50 }), (d, box) => box.append(table([{ label: T('mem.name'), render: (r) => h('span', { class: 'ax-who' }, h('b', { text: r.n }), h('small', { text: short(r.uid, 10) })) }, { label: T('mem.status'), render: (r) => modBadge(r.mod) }, { label: T('mem.cc'), render: (r) => r.cc || '—' }, { label: T('mem.last'), render: (r) => ago(r.lastActive) },
      { label: '', render: (r) => h('span', { class: 'ax-row wrap' }, btn(T('safe.open'), () => go(`members/${r.uid}`)), btn(T('safe.lift'), () => lift(r))) }], d.rows, { empty: T('safe.none') })));
  }
  load();
}
