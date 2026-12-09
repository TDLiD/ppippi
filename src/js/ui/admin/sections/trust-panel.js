// 회원 1명의 신뢰 점수 패널: 점수 표시 + 관리자 수정(새 점수 직접 입력) + 경고 부여/취소 + 거래·신고 내역.
// 변경은 모두 서버 핸들러(trustAdjust/trustWarn/warnAction/trustReverse)를 거치며 사유 필수 · 감사 기록이 남는다(삭제 대신 되돌리기).
import { h, T, btn, table, card, ago, short, badge, modBadge, toast, errText, confirmDialog, loadInto, num, fmtDate, sel } from '../ui.js';

export const VT = ['inappropriate', 'spam', 'misleading', 'fake', 'harass', 'fraud', 'sexual', 'threat', 'safety'];
const stBadge = (s) => badge(T(`trust.st.${s}`), { confirmed: 'bad', rejected: '', closed: '', pending: 'warn', review: 'warn', info: 'warn' }[s] || '');

export function trustPanel({ api, role, uid, go }, box) {
  const isAdmin = role !== 'moderator';
  const run = async (action, args) => { try { const r = await api.call(action, args); toast(T('common.done'), 'ok'); return r; } catch (e) { toast(errText(e), 'error'); return null; } };
  const wrap = h('div', { class: 'ax-trust-panel' }); box.append(wrap);
  const load = () => loadInto(wrap, () => api.call('trustMember', { uid }).catch((e) => { throw /permission|denied|PERMISSION/i.test(`${e?.code || ''} ${e?.message || ''}`) ? new Error(T('trust.rulesHint')) : e; }), (m, el) => {
    const b = m.bal; const refresh = () => { wrap.replaceChildren(); load(); };
    const kpi = (label, v, sub) => h('div', { class: 'ax-kpi' }, h('small', { text: label }), typeof v === 'object' ? v : h('strong', { text: String(v) }), sub && h('em', { text: sub }));
    el.append(h('div', { class: 'ax-kpis' }, kpi(T('trust.good'), b.g, T(`trust.lv.${b.lv}`)), kpi(T('trust.warnActive'), m.activePts, `${T('trust.warnHist')} ${m.histPts}`), kpi(T('mem.status'), modBadge(m.moderation?.state), m.moderation?.by || ''), kpi(T('trust.verify'), `${b.vp ? '📱 ' : ''}${b.vh ? '📷' : ''}` || '—')));
    if (isAdmin) {
      const score = h('input', { class: 'ax-input', type: 'number', min: 0, max: 100, step: 1, value: b.g, 'aria-label': T('trust.newScore'), style: 'width:90px' });
      const why = h('input', { class: 'ax-input', maxlength: 200, placeholder: T('trust.reasonPh'), 'aria-label': T('confirm.reason'), style: 'flex:1;min-width:160px' });
      const vt = sel(VT.map((k) => [k, T(`trust.vt.${k}`)]), 'inappropriate', () => {}, T('trust.vtL'));
      el.append(h('div', { class: 'ax-row wrap ax-trust-edit' }, h('strong', { text: T('trust.newScore') }), score, why,
        btn(T('trust.applyScore'), async () => {
          const to = Number(score.value); if (!Number.isInteger(to) || to < 0 || to > 100) { toast(T('trust.scoreRange'), 'error'); return; }
          if (to === b.g) { toast(T('trust.noChange'), 'error'); return; }
          if (why.value.trim().length < 3) { toast(T('trust.reasonNeeded'), 'error'); return; }
          const ok = await confirmDialog({ title: T('trust.adjust'), body: `${b.g} → ${to} (${to - b.g > 0 ? '+' : ''}${to - b.g})\n${why.value.trim()}`, danger: to < b.g }); if (!ok) return;
          if (await run('trustAdjust', { uid, delta: to - b.g, reason: why.value.trim() })) refresh();
        }, 'primary')),
      h('div', { class: 'ax-row wrap ax-trust-edit' }, h('strong', { text: T('trust.warnNow') }), vt,
        btn(T('trust.warnNow'), async () => { const k = vt.value; if (why.value.trim().length < 3) { toast(T('trust.reasonNeeded'), 'error'); return; } const ok = await confirmDialog({ title: T('trust.warnNow'), body: `${T(`trust.vt.${k}`)}\n${why.value.trim()}`, danger: true }); if (ok && await run('trustWarn', { uid, vt: k, reason: why.value.trim() })) refresh(); }, 'danger'),
        go && btn(T('trust.openTrust'), () => go(`trust?uid=${uid}`))));
    }
    el.append(card(T('trust.warns'), table([{ label: T('audit.time'), render: (w) => ago(w.t) }, { label: T('trust.vtL'), render: (w) => badge(T(`trust.vt.${w.vt}`), w.sev ? 'bad' : 'warn') }, { label: T('trust.pts'), render: (w) => num(w.p) }, { label: T('mem.status'), render: (w) => badge(T(`trust.ws.${w.st}`)) }, { label: T('trust.exp'), render: (w) => (w.exp ? fmtDate(w.exp) : '—') }, { label: T('confirm.reason'), render: (w) => w.r || '' },
      { label: '', render: (w) => (isAdmin ? btn(w.st === 'reversed' ? T('trust.restore') : T('trust.reverseWarn'), async () => { const ok = await confirmDialog({ title: T('trust.reverseWarn'), reason: true }); if (ok && await run('warnAction', { uid, wid: w.id, action: w.st === 'reversed' ? 'restore' : 'reverse', reason: ok.reason })) refresh(); }) : '') }], m.warns, { empty: T('trust.none') })),
    card(T('trust.tx'), table([{ label: T('audit.time'), render: (x) => ago(x.t) }, { label: T('trust.kind'), render: (x) => x.k }, { label: T('trust.delta'), render: (x) => `${x.d > 0 ? '+' : ''}${x.d}` }, { label: T('trust.after'), render: (x) => num(x.a) }, { label: T('trust.by'), render: (x) => short(x.by, 10) }, { label: T('confirm.reason'), render: (x) => x.r || '' },
      { label: '', render: (x) => (isAdmin && x.k !== 'init' && !String(x.k).startsWith('rev') ? btn(T('trust.reverseTx'), async () => { const ok = await confirmDialog({ title: T('trust.reverseTx'), reason: true }); if (ok && await run('trustReverse', { uid, txId: x.id, reason: ok.reason })) refresh(); }) : '') }], m.tx, { empty: T('trust.none') })),
    card(T('trust.reports'), table([{ label: T('audit.time'), render: (r) => ago(r.t) }, { label: T('rep.why'), render: (r) => r.why }, { label: T('mem.status'), render: (r) => stBadge(r.s) }], m.reports, { empty: T('trust.none') })),
    m.suspiciousPairs.length ? card(T('trust.suspPairs'), h('p', { text: m.suspiciousPairs.map((p) => `${short(p.from, 8)} ×${p.n}`).join(', ') })) : null);
  });
  load();
}
