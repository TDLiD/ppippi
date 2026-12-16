// 계정(인증) 관리: 상태·제공자·비활성화/활성화·세션 폐기·비밀번호 재설정 링크·강제 변경 + 보안 이벤트(감사 로그의 계정/제재 기록).
import { h, T, btn, table, ago, fmtDate, short, badge, toast, errText, confirmDialog, secretDialog, debounce, sel, card, loadInto } from '../ui.js';

export function mount({ api, go }, el) {
  const st = { q: '', filter: 'all', rows: [], next: null };
  const body = h('div'); const more = h('div', { class: 'ax-row center' }); const sec = h('div');
  const qi = h('input', { class: 'ax-input', type: 'search', placeholder: T('mem.search'), 'aria-label': T('mem.search'), maxlength: 60, oninput: debounce(() => { st.q = qi.value.trim(); page(true); }, 350) });
  el.append(h('div', { class: 'ax-pagehead' }, h('h2', { text: T('nav.accounts') })), h('div', { class: 'ax-toolbar' }, qi, sel([['all', T('mem.f.all')], ['guest', T('mem.f.guest')], ['unverified', T('mem.f.unverified')], ['suspended', T('mem.f.suspended')]], 'all', (v) => { st.filter = v; page(true); }, T('mem.filter')), api.transport === 'browser' && btn(T('pc.purgeGuests'), () => import('../pc-dialog.js').then((m) => m.openPcDialog(m.pcSpec('purgeGuests'))))), body, more, card(T('acc.security'), sec));
  async function run(r, action, label, danger) {
    const ok = await confirmDialog({ title: label, body: r.n || r.uid, reason: true, danger }); if (!ok) return;
    try { const res = await api.call('accountAction', { uid: r.uid, action, reason: ok.reason }); if (res.resetLink) await secretDialog(T('mem.resetLink'), T('mem.secretNote'), res.resetLink); else toast(T('common.done'), 'ok'); page(true); loadSec(); } catch (e) { toast(errText(e), 'error'); }
  }
  const cols = [{ label: T('mem.name'), render: (r) => h('span', { class: 'ax-who' }, h('b', { text: r.n }), h('small', { text: short(r.uid, 10) })) }, { label: T('mem.email'), render: (r) => r.email || '—' },
    { label: T('mem.providers'), render: (r) => (r.providers.length ? r.providers.join(', ') : T('mem.guest')) }, { label: T('mem.last'), render: (r) => ago(r.lastActive) },
    { label: T('mem.status'), render: (r) => (r.disabled ? badge(T('mem.disabled'), 'bad') : badge(T('acc.active'), 'ok')) },
    { label: '', render: (r) => h('span', { class: 'ax-row wrap' }, r.disabled ? btn(T('acc.enable'), () => run(r, 'enable', T('acc.enable'))) : btn(T('acc.disable'), () => run(r, 'disable', T('acc.disable'), true)), btn(T('acc.revoke'), () => run(r, 'revoke', T('acc.revoke'))), r.email && btn(T('acc.reset'), () => run(r, 'resetLink', T('acc.reset'))), r.email && btn(T('acc.force'), () => run(r, 'forcePw', T('acc.force')))) }];
  async function page(reset) {
    if (reset) { st.rows = []; st.next = null; body.replaceChildren(h('div', { class: 'ax-skel' }, h('div', { class: 'ax-skel-row' }), h('div', { class: 'ax-skel-row' }))); }
    try { const d = await api.call('listMembers', { q: st.q, filter: st.filter, cursor: st.next, limit: 25 }); st.rows.push(...d.rows); st.next = d.next; body.replaceChildren(table(cols, st.rows, { empty: T('mem.none'), onRow: (r) => go(`members/${r.uid}`) })); more.replaceChildren(st.next ? btn(T('common.more'), () => page(false)) : ''); }
    catch (e) { body.replaceChildren(h('div', { class: 'ax-error' }, h('p', { text: errText(e) }), btn(T('common.retry'), () => page(true)))); }
  }
  const loadSec = () => loadInto(sec, () => api.call('audit', { action: 'account.', limit: 15 }), (d, b) => b.append(table([{ label: T('audit.time'), render: (r) => ago(r.t) }, { label: T('audit.by'), render: (r) => r.bn || short(r.by) }, { label: T('audit.action'), render: (r) => r.a }, { label: T('audit.target'), render: (r) => short(r.tg, 10) }, { label: T('audit.ok'), render: (r) => badge(r.ok ? 'OK' : 'FAIL', r.ok ? 'ok' : 'bad') }], d.rows, { empty: T('common.empty') })));
  page(true); loadSec();
}
