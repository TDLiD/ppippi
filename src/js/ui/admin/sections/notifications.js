// 알림 발송(FCM): 대상 선택 → 미리보기 → 확인 → 서버 발송. 전달 상태는 서버가 실제 집계한 성공/실패 수만 보여 준다(FCM 미설정이면 not-configured 로 정직하게 표시).
import { h, T, btn, table, ago, badge, toast, errText, confirmDialog, loadInto, card, sel, num } from '../ui.js';

export function mount({ api }, el) {
  const direct = api.transport === 'browser'; // 푸시 발송은 FCM(Admin SDK)이 필요 — 서버 없는 모드에서는 보내기를 막고 이유를 보여 준다
  const f = { scope: sel([['all', T('ntf.all')], ['country', T('ntf.country')]], 'all', () => paint(), T('ntf.scope')), cc: h('input', { class: 'ax-input', maxlength: 2, placeholder: 'ID', 'aria-label': T('mem.cc'), oninput: (e) => { e.target.value = e.target.value.toUpperCase(); } }),
    title: h('input', { class: 'ax-input', maxlength: 60, 'aria-label': T('ntf.title') }), body: h('textarea', { class: 'ax-input', rows: 3, maxlength: 160, 'aria-label': T('ntf.body') }) };
  const prev = h('div', { class: 'ax-ntf-prev' }); const hist = h('div');
  const paint = () => { f.cc.hidden = f.scope.value !== 'country'; prev.replaceChildren(h('strong', { text: f.title.value || T('ntf.title') }), h('p', { text: f.body.value || T('ntf.body') }), h('small', { text: 'ppippi' })); };
  [f.title, f.body].forEach((x) => x.addEventListener('input', paint)); paint();
  const append = (to, ...kids) => to.append(...kids.filter(Boolean)); // false/null 은 DOM append 가 글자로 넣으므로 걸러 낸다
  append(el, h('div', { class: 'ax-pagehead' }, h('h2', { text: T('nav.notifications') })), h('p', { class: 'ax-muted', text: T('ntf.note') }), direct && h('p', { class: 'ax-hint', role: 'note', text: T('adm.serverPage') }),
    h('div', { class: 'ax-grid two' }, card(T('ntf.compose'), h('form', { class: 'ax-form', onsubmit: async (e) => {
      e.preventDefault(); const scope = f.scope.value; const ok = await confirmDialog({ title: T('ntf.send'), body: `${scope === 'country' ? f.cc.value : T('ntf.all')} · ${f.title.value}`, reason: true, danger: scope === 'all' }); if (!ok) return;
      try { const r = await api.call('sendNotification', { scope, cc: f.cc.value, title: f.title.value, body: f.body.value, reason: ok.reason }); toast(T(`ntf.st.${r.status}`) + (r.sent != null ? ` (${r.sent}/${r.tokens})` : ''), r.ok ? 'ok' : 'error'); loadH(); } catch (ex) { toast(errText(ex), 'error'); }
    } }, h('label', { class: 'ax-label' }, T('ntf.scope'), f.scope), h('label', { class: 'ax-label' }, T('mem.cc'), f.cc), h('label', { class: 'ax-label' }, T('ntf.title'), f.title), h('label', { class: 'ax-label' }, T('ntf.body'), f.body), h('div', { class: 'ax-row end' }, h('button', { type: 'submit', class: 'ax-btn primary', disabled: direct, title: direct ? T('adm.serverOnly') : null, text: T('ntf.send') })))), card(T('ntf.preview'), prev)),
    card(T('ntf.history'), hist));
  const loadH = () => loadInto(hist, () => api.call('listNotifications', {}), (d, b) => b.append(table([{ label: T('audit.time'), render: (r) => ago(r.t) }, { label: T('ntf.title'), render: (r) => r.title }, { label: T('ntf.scope'), render: (r) => (r.scope === 'country' ? r.cc : T('ntf.all')) }, { label: T('ntf.users'), render: (r) => num(r.users) }, { label: T('ntf.sent'), render: (r) => `${num(r.sent)} / ${num(r.tokens)}` }, { label: T('ntf.failed'), render: (r) => num(r.failed) }, { label: T('mem.status'), render: (r) => badge(T(`ntf.st.${r.status}`), r.status === 'sent' ? 'ok' : r.status === 'partial' ? 'warn' : 'bad') }], d.rows, { empty: T('common.empty') })));
  loadH();
}
