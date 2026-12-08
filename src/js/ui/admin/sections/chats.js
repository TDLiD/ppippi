// 채팅 관리: 메타데이터만. 대화 본문은 '신고에 첨부된 대화'로만 열람 가능(열람은 감사 기록), 관리자가 대화에 참여/사칭하는 기능은 없다.
import { h, T, table, ago, short, badge, card, loadInto, num } from '../ui.js';

export function mount({ api, go }, el, { query }) {
  const uid = query.uid || ''; const body = h('div');
  const qi = h('input', { class: 'ax-input', placeholder: 'UID', value: uid, 'aria-label': 'UID', maxlength: 40 });
  el.append(h('div', { class: 'ax-pagehead' }, h('h2', { text: T('nav.chats') })), h('p', { class: 'ax-muted', text: T('chat.privacy') }), h('form', { class: 'ax-toolbar', onsubmit: (e) => { e.preventDefault(); go(qi.value.trim() ? `chats?uid=${encodeURIComponent(qi.value.trim())}` : 'chats'); } }, qi, h('button', { type: 'submit', class: 'ax-btn primary', text: T('common.search') })), body);
  loadInto(body, () => api.call('listChats', { uid }), (d, box) => {
    if (uid) { box.append(table([{ label: T('chat.id'), render: (r) => short(r.id, 10) }, { label: T('chat.with'), render: (r) => r.n || short(r.with, 10) }, { label: T('chat.type'), render: (r) => badge(r.group ? T('chat.group') : '1:1') }, { label: T('chat.members'), render: (r) => num(r.members) }, { label: T('mem.last'), render: (r) => ago(r.t) }], d.rows, { empty: T('common.empty') })); return; }
    box.append(h('div', { class: 'ax-grid stats' }, h('div', { class: 'ax-stat static' }, h('span', { class: 'l', text: T('chat.msgsToday') }), h('strong', { text: d.stats.messagesToday == null ? T('common.notYet') : num(d.stats.messagesToday) })), h('div', { class: 'ax-stat static' }, h('span', { class: 'l', text: T('chat.callsToday') }), h('strong', { text: d.stats.callsToday == null ? T('common.unavailable') : num(d.stats.callsToday) }))),
      card(T('chat.reported'), table([{ label: T('audit.time'), render: (r) => ago(r.t) }, { label: T('rep.target'), render: (r) => short(r.target, 10) }, { label: T('rep.why'), render: (r) => r.why }, { label: T('chat.attached'), render: (r) => String(r.messages.length) }], d.reported, { empty: T('common.empty'), onRow: (r) => go(`reports?id=${r.id}`) })));
  });
}
