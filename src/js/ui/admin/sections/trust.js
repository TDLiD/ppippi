// 회원 신뢰·안전(v5.6): 대시보드 / 회원 점수 / 신고 사건 / 이의신청 / 정책 / 대기열.
// 모든 변경은 서버(admin-core)의 trust* 핸들러를 통해서만 일어나며, 사유 입력과 감사 기록이 필수다. 신고 접수만으로는 점수가 깎이지 않는다.
import { h, T, btn, table, card, ago, short, badge, modBadge, toast, errText, confirmDialog, loadInto, seg, num, fmtDate } from '../ui.js';
import { donut } from '../charts.js';

const VT = ['inappropriate', 'spam', 'misleading', 'fake', 'harass', 'fraud', 'sexual', 'threat', 'safety'];
const stBadge = (s) => badge(T(`trust.st.${s}`), { confirmed: 'bad', rejected: '', closed: '', pending: 'warn', review: 'warn', info: 'warn' }[s] || '');

export function mount({ api, role, go }, el, { query }) {
  const isAdmin = role !== 'moderator'; const isSuper = role === 'super';
  let tab = query?.uid ? 'members' : (query?.tab || 'dash'); const body = h('div'); const tabs = h('div');
  el.append(h('div', { class: 'ax-pagehead' }, h('h2', { text: T('nav.trust') }), h('p', { class: 'ax-sub', text: T('trust.sub') })), tabs, body);
  const run = async (action, args, ok = true) => { try { const r = await api.call(action, args); if (ok) toast(T('common.done'), 'ok'); return r; } catch (e) { toast(errText(e), 'error'); return null; } };
  const tabList = () => [['dash', T('trust.tab.dash')], ['members', T('trust.tab.members')], ['cases', T('trust.tab.cases')], ['appeals', T('trust.tab.appeals')], ['queue', T('trust.tab.queue')], isSuper && ['policy', T('trust.tab.policy')]].filter(Boolean);
  function draw() { tabs.replaceChildren(seg(tabList(), tab, (k) => { tab = k; draw(); })); body.replaceChildren(); ({ dash, members, cases, appeals, queue, policy }[tab] || dash)(); }

  // ── 대시보드
  function dash() {
    loadInto(body, () => api.call('trustSummary'), (s, box) => {
      const k = (label, v, sub) => h('div', { class: 'ax-kpi' }, h('small', { text: label }), h('strong', { text: num(v) }), sub && h('em', { text: sub }));
      box.append(h('div', { class: 'ax-kpis' }, k(T('trust.k.total'), s.total), k(T('trust.k.verified'), s.verified), k(T('trust.k.pending'), s.pendingReports), k(T('trust.k.appeals'), s.pendingAppeals), k(T('trust.k.warnMembers'), s.activeWarnMembers, `${T('trust.k.activePts')} ${s.activePts}`), k(T('trust.k.restricted'), s.restricted), k(T('trust.k.suspended'), s.suspended), k(T('trust.k.banned'), s.banned), k(T('trust.k.queue'), s.queue)),
        card(T('trust.levels'), donut(Object.entries(s.levels).map(([l, n]) => [T(`trust.lv.${l}`), n]))),
        h('p', { class: 'ax-note', text: `${T('trust.sweepNote')} · ${fmtDate(s.at)}` }),
        isAdmin && btn(T('trust.runSweep'), async () => { const ok = await confirmDialog({ title: T('trust.runSweep'), body: T('trust.sweepBody'), reason: false }); if (!ok) return; const r = await run('runSweep', {}); if (r) { toast(`${T('trust.members')}: ${r.members ?? ''}`, 'ok'); dash(); } }));
    });
  }

  // ── 회원 점수
  function members(uidArg) {
    const inp = h('input', { class: 'ax-input', placeholder: T('trust.uidPh'), value: uidArg || query?.uid || '', 'aria-label': T('trust.uidPh'), maxlength: 40, onkeydown: (e) => { if (e.key === 'Enter') load(); } });
    const out = h('div'); body.replaceChildren(h('div', { class: 'ax-row' }, inp, btn(T('common.search'), () => load(), 'primary')), out);
    function load() {
      const uid = inp.value.trim(); if (!uid) return;
      loadInto(out, () => api.call('trustMember', { uid }), (m, box) => {
        const b = m.bal; const refresh = () => load();
        box.append(card(`${m.profile?.n || '—'} · ${short(uid, 10)}`, h('div', { class: 'ax-kpis' },
          h('div', { class: 'ax-kpi' }, h('small', { text: T('trust.good') }), h('strong', { text: String(b.g) }), h('em', { text: T(`trust.lv.${b.lv}`) })),
          h('div', { class: 'ax-kpi' }, h('small', { text: T('trust.warnActive') }), h('strong', { text: String(m.activePts) }), h('em', { text: `${T('trust.warnHist')} ${m.histPts}` })),
          h('div', { class: 'ax-kpi' }, h('small', { text: T('mem.status') }), modBadge(m.moderation?.state), h('em', { text: m.moderation?.by || '' })),
          h('div', { class: 'ax-kpi' }, h('small', { text: T('trust.verify') }), h('em', { text: `${b.vp ? '📱 ' : ''}${b.vh ? '📷' : ''}` || '—' }))),
          h('div', { class: 'ax-row wrap' },
            btn(T('trust.adjust'), async () => { const v = prompt(T('trust.adjustPrompt')); const d = Number(v); if (!v || !Number.isFinite(d) || !d) return; const ok = await confirmDialog({ title: T('trust.adjust'), body: `${d > 0 ? '+' : ''}${d}`, reason: true, danger: d < 0 }); if (ok && await run('trustAdjust', { uid, delta: d, reason: ok.reason })) refresh(); }),
            isAdmin && btn(T('trust.warnNow'), async () => { const vt = prompt(`${T('trust.vtPrompt')}\n${VT.join(', ')}`); if (!VT.includes(vt)) return; const ok = await confirmDialog({ title: T('trust.warnNow'), body: T(`trust.vt.${vt}`), reason: true, danger: true }); if (ok && await run('trustWarn', { uid, vt, reason: ok.reason })) refresh(); }),
            btn(T('trust.openMember'), () => go(`members/${uid}`)))),
          card(T('trust.warns'), table([{ label: T('audit.time'), render: (w) => ago(w.t) }, { label: T('trust.vtL'), render: (w) => badge(T(`trust.vt.${w.vt}`), w.sev ? 'bad' : 'warn') }, { label: T('trust.pts'), render: (w) => num(w.p) }, { label: T('mem.status'), render: (w) => badge(T(`trust.ws.${w.st}`)) }, { label: T('trust.exp'), render: (w) => (w.exp ? fmtDate(w.exp) : '—') }, { label: T('confirm.reason'), render: (w) => w.r || '' },
            { label: '', render: (w) => (isAdmin ? btn(w.st === 'reversed' ? T('trust.restore') : T('trust.reverseWarn'), async () => { const ok = await confirmDialog({ title: T('trust.reverseWarn'), reason: true }); if (ok && await run('warnAction', { uid, wid: w.id, action: w.st === 'reversed' ? 'restore' : 'reverse', reason: ok.reason })) refresh(); }) : '') }], m.warns, { empty: T('trust.none') })),
          card(T('trust.tx'), table([{ label: T('audit.time'), render: (x) => ago(x.t) }, { label: T('trust.kind'), render: (x) => x.k }, { label: T('trust.delta'), render: (x) => `${x.d > 0 ? '+' : ''}${x.d}` }, { label: T('trust.after'), render: (x) => num(x.a) }, { label: T('trust.by'), render: (x) => short(x.by, 10) }, { label: T('confirm.reason'), render: (x) => x.r || '' },
            { label: '', render: (x) => (isAdmin && x.k !== 'init' && !String(x.k).startsWith('rev') ? btn(T('trust.reverseTx'), async () => { const ok = await confirmDialog({ title: T('trust.reverseTx'), reason: true }); if (ok && await run('trustReverse', { uid, txId: x.id, reason: ok.reason })) refresh(); }) : '') }], m.tx, { empty: T('trust.none') })),
          card(T('trust.reports'), table([{ label: T('audit.time'), render: (r) => ago(r.t) }, { label: T('rep.why'), render: (r) => r.why }, { label: T('mem.status'), render: (r) => stBadge(r.s) }], m.reports, { empty: T('trust.none') })),
          m.suspiciousPairs.length ? card(T('trust.suspPairs'), h('p', { text: m.suspiciousPairs.map((p) => `${short(p.from, 8)} ×${p.n}`).join(', ') })) : null);
      });
    }
    if (inp.value) load();
  }

  // ── 신고 사건
  function cases() {
    let st = 'open';
    const draw2 = () => { const bx = h('div'); body.replaceChildren(seg([['open', T('trust.st.open')], ['confirmed', T('trust.st.confirmed')], ['rejected', T('trust.st.rejected')], ['closed', T('trust.st.closed')], ['all', T('mem.f.all')]], st, (k) => { st = k; draw2(); }), h('p', { class: 'ax-note', text: T('trust.caseNote') }), bx);
      loadInto(bx, () => api.call('listCases', { status: st }), (d, box) => box.append(table([{ label: T('audit.time'), render: (r) => ago(r.t) }, { label: T('rep.target'), render: (r) => h('a', { href: `#/admin/trust?uid=${r.target}`, text: short(r.target, 10) }) }, { label: T('rep.why'), render: (r) => badge(r.why, r.sev === 'severe' ? 'bad' : 'warn') },
        { label: T('trust.flags'), render: (r) => h('span', {}, r.mass ? badge(T('trust.mass'), 'warn') : '', r.spamReporter ? badge(T('trust.spamRep'), 'warn') : '', r.dup ? badge(T('trust.dup'), '') : '') }, { label: T('trust.detail'), render: (r) => r.d || '' }, { label: T('mem.status'), render: (r) => stBadge(r.s) },
        { label: '', render: (r) => (['pending', 'review', 'info'].includes(r.s) ? h('span', { class: 'ax-row wrap' },
          btn(T('trust.assign'), async () => { if (await run('caseAction', { id: r.id, action: 'assign' })) draw2(); }),
          btn(T('trust.askInfo'), async () => { if (await run('caseAction', { id: r.id, action: 'info' })) draw2(); }),
          btn(T('trust.addNote'), async () => { const x = prompt(T('trust.addNote')); if (x && await run('caseAction', { id: r.id, action: 'note', text: x })) draw2(); }),
          btn(T('trust.reject'), async () => { const ok = await confirmDialog({ title: T('trust.reject'), body: T('trust.rejectBody'), reason: true }); if (ok && await run('caseAction', { id: r.id, action: 'reject', reason: ok.reason })) draw2(); }),
          isAdmin && btn(T('trust.confirm'), async () => { const vt = prompt(`${T('trust.vtPrompt')}\n${VT.join(', ')}`, ''); const ok = await confirmDialog({ title: T('trust.confirm'), body: T('trust.confirmBody'), reason: true, danger: true }); if (ok && await run('caseAction', { id: r.id, action: 'confirm', vt: VT.includes(vt) ? vt : '', reason: ok.reason })) draw2(); }, 'danger')) : '') }], d.rows, { empty: T('rep.none') }))); };
    draw2();
  }

  // ── 이의신청
  function appeals() {
    loadInto(body, () => api.call('listAppeals', { status: 'pending' }), (d, box) => box.append(table([{ label: T('audit.time'), render: (a) => ago(a.t) }, { label: T('rep.target'), render: (a) => h('a', { href: `#/admin/trust?uid=${a.uid}`, text: short(a.uid, 10) }) }, { label: T('trust.warns'), render: (a) => (a.warn ? `${T(`trust.vt.${a.warn.vt}`)} · ${a.warn.p}` : '—') }, { label: T('trust.appealWhy'), render: (a) => a.r || '' },
      { label: '', render: (a) => (isAdmin ? h('span', { class: 'ax-row wrap' }, ['approve', 'reject'].map((dec) => btn(T(`trust.${dec}`), async () => { const ok = await confirmDialog({ title: T(`trust.${dec}`), reason: true, danger: dec === 'reject' }); if (ok && await run('appealDecide', { uid: a.uid, wid: a.wid, decision: dec === 'approve' ? 'approved' : 'rejected', comment: ok.reason })) appeals(); }))) : '') }], d.rows, { empty: T('trust.none') })));
  }

  // ── 대기열
  function queue() {
    loadInto(body, () => api.call('trustQueueList'), (d, box) => box.append(table([{ label: T('audit.time'), render: (q) => ago(q.t) }, { label: T('trust.kind'), render: (q) => badge(q.k, 'warn') }, { label: T('rep.target'), render: (q) => (q.uid ? h('a', { href: `#/admin/trust?uid=${q.uid}`, text: short(q.uid, 10) }) : '—') }, { label: T('trust.detail'), render: (q) => q.m || '' }, { label: T('mem.status'), render: (q) => badge(q.st === 'open' ? T('trust.st.open') : T('trust.st.closed')) },
      { label: '', render: (q) => (q.st === 'open' ? btn(T('trust.close'), async () => { const ok = await confirmDialog({ title: T('trust.close'), reason: true }); if (ok && await run('trustQueueClose', { id: q.id, reason: ok.reason })) queue(); }) : '') }], d.rows, { empty: T('trust.none') })));
  }

  // ── 정책(슈퍼 관리자 전용, 변경마다 감사 기록)
  function policy() {
    loadInto(body, () => api.call('trustPolicyGet'), (d, box) => {
      const flat = (o, pre = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? flat(v, `${pre}${k}.`) : [[`${pre}${k}`, v]]));
      const cur = Object.fromEntries(flat(d.policy)); const edits = {}; const fields = [];
      for (const [k, sc] of Object.entries(d.schema)) {
        const v = cur[k]; if (v === undefined || sc.t === 'str') continue;
        const i = sc.t === 'bool' ? h('input', { type: 'checkbox', checked: !!v, onchange: (e) => { edits[k] = e.target.checked; } }) : h('input', { class: 'ax-input', type: 'number', value: v, min: sc.min, max: sc.max, 'aria-label': k, onchange: (e) => { edits[k] = Number(e.target.value); } });
        fields.push(h('label', { class: 'ax-field' }, h('span', { text: k }), i, h('small', { text: sc.t === 'num' ? `${sc.min}–${sc.max} (${T('trust.default')} ${cur[k] === flat(d.defaults).find((x) => x[0] === k)?.[1] ? '=' : flat(d.defaults).find((x) => x[0] === k)?.[1]})` : '' })));
      }
      box.append(h('p', { class: 'ax-note', text: T('trust.policyNote') }), h('div', { class: 'ax-grid2' }, fields),
        btn(T('common.save'), async () => { if (!Object.keys(edits).length) return; const ok = await confirmDialog({ title: T('trust.tab.policy'), body: Object.keys(edits).join(', '), reason: true, danger: true }); if (ok && await run('trustPolicySet', { patch: edits, reason: ok.reason })) policy(); }, 'primary'));
    });
  }
  draw();
}
