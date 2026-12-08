// 친구/소셜 관리: 사용자별 관계 조회, 스팸 의심(요청·인사 과다) 목록, 관계 해제/요청 정리.
import { h, T, btn, table, ago, short, badge, toast, errText, confirmDialog, card, loadInto, num } from '../ui.js';

export function mount({ api, go }, el, { query }) {
  const body = h('div'); const uid = query.uid || '';
  const qi = h('input', { class: 'ax-input', placeholder: 'UID', value: uid, 'aria-label': 'UID', maxlength: 40 });
  el.append(h('div', { class: 'ax-pagehead' }, h('h2', { text: T('nav.social') })), h('form', { class: 'ax-toolbar', onsubmit: (e) => { e.preventDefault(); go(qi.value.trim() ? `social?uid=${encodeURIComponent(qi.value.trim())}` : 'social'); } }, qi, h('button', { type: 'submit', class: 'ax-btn primary', text: T('common.search') })), body);
  loadInto(body, () => api.call('listSocial', { uid }), (d, box) => {
    if (!uid) {
      box.append(h('div', { class: 'ax-grid stats' }, h('div', { class: 'ax-stat static' }, h('span', { class: 'l', text: T('dash.pending') }), h('strong', { text: num(d.pending) }))),
        card(T('soc.suspicious'), h('p', { class: 'ax-muted', text: T('soc.suspNote') }), table([{ label: 'UID', render: (r) => short(r.uid, 12) }, { label: T('soc.requests'), render: (r) => num(r.requests) }, { label: T('dash.waves'), render: (r) => num(r.waves) }, { label: '', render: (r) => btn(T('soc.inspect'), () => go(`social?uid=${r.uid}`)) }], d.suspicious, { empty: T('common.empty'), onRow: (r) => go(`members/${r.uid}`) })));
      return;
    }
    const rm = async (other, kind) => { const ok = await confirmDialog({ title: T(kind === 'removeFriendship' ? 'soc.unfriend' : 'soc.clear'), body: short(other, 12), reason: true, danger: true }); if (!ok) return; try { await api.call('socialAction', { action: kind, a: uid, b: other, reason: ok.reason }); toast(T('common.done'), 'ok'); location.reload(); } catch (e) { toast(errText(e), 'error'); } };
    box.append(h('div', { class: 'ax-grid two' },
      card(`${T('soc.friends')} (${d.friends.length})`, table([{ label: T('mem.name'), render: (r) => r.n }, { label: 'UID', render: (r) => short(r.uid, 10) }, { label: T('soc.since'), render: (r) => ago(r.t) }, { label: '', render: (r) => btn(T('soc.unfriend'), () => rm(r.uid, 'removeFriendship')) }], d.friends, { empty: T('common.empty') })),
      card(T('soc.requestsTitle'), h('h4', { text: `${T('soc.incoming')} (${d.incoming.length})` }), table([{ label: T('mem.name'), render: (r) => r.n }, { label: '', render: (r) => btn(T('soc.clear'), () => rm(r.uid, 'clearRequest')) }], d.incoming, { empty: T('common.empty') }), h('h4', { text: `${T('soc.outgoing')} (${d.outgoing.length})` }), table([{ label: 'UID', render: (r) => short(r.to, 10) }, { label: '', render: (r) => btn(T('soc.clear'), () => rm(r.to, 'clearRequest')) }], d.outgoing, { empty: T('common.empty') }), h('h4', { text: `${T('soc.blocked')} (${d.blocked.length})` }), h('div', { class: 'ax-tags' }, d.blocked.map((b) => badge(short(b, 10)))))));
  });
}
