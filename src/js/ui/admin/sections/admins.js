// 관리자 관리(super 전용): 명단 조회, 일반 회원에게 admin/moderator 부여, 회수. super 는 프로비저닝 스크립트로만 만들어진다. 마지막 super·본인은 회수 불가(서버 강제).
import { h, T, btn, serverBtn, table, fmtDate, short, badge, toast, errText, confirmDialog, loadInto, card, sel } from '../ui.js';

export function mount({ api, who }, el) {
  const body = h('div'); const uid = h('input', { class: 'ax-input', placeholder: 'UID', 'aria-label': 'UID', maxlength: 40 }); const role = sel([['moderator', T('role.moderator')], ['admin', T('role.admin')]], 'moderator', () => {}, T('adm.role'));
  const direct = api.transport === 'browser';
  const append = (to, ...kids) => to.append(...kids.filter(Boolean)); // false/null 은 DOM append 가 글자로 넣으므로 걸러 낸다
  append(el, h('div', { class: 'ax-pagehead' }, h('h2', { text: T('nav.admins') })), direct && h('p', { class: 'ax-hint', role: 'note', text: T('adm.serverPage') }), body,
    !direct && card(T('adm.grant'), h('p', { class: 'ax-muted', text: T('adm.grantNote') }), h('form', { class: 'ax-toolbar', onsubmit: async (e) => { e.preventDefault(); const ok = await confirmDialog({ title: T('adm.grant'), body: `${uid.value} → ${role.value}`, reason: true, danger: true, confirmText: 'GRANT' }); if (!ok) return; try { await api.call('manageAdmin', { action: 'grant', uid: uid.value.trim(), role: role.value, reason: ok.reason }); toast(T('common.done'), 'ok'); uid.value = ''; load(); } catch (ex) { toast(errText(ex), 'error'); } } }, uid, role, h('button', { type: 'submit', class: 'ax-btn primary', text: T('adm.grant') }))));
  const load = () => loadInto(body, () => api.call('listAdmins', {}), (d, box) => box.append(card(T('nav.admins'), table([{ label: 'ID', render: (r) => h('b', { text: r.id || '—' }) }, { label: 'UID', render: (r) => short(r.uid, 12) }, { label: T('adm.role'), render: (r) => badge(T(`role.${r.role}`), r.role === 'super' ? 'warn' : '') }, { label: T('adm.since'), render: (r) => fmtDate(r.t) }, { label: T('adm.pwAt'), render: (r) => (r.pwAt ? fmtDate(r.pwAt) : '—') },
    { label: '', render: (r) => serverBtn(api, T('adm.revoke'), async () => { const ok = await confirmDialog({ title: T('adm.revoke'), body: r.id || r.uid, reason: true, danger: true }); if (!ok) return; try { await api.call('manageAdmin', { action: 'revoke', uid: r.uid, reason: ok.reason }); toast(T('common.done'), 'ok'); load(); } catch (ex) { toast(errText(ex), 'error'); } }, 'danger') }], d.rows))));
  load();
}
