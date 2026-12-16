// 회원 1명의 출석·계급 패널(v6.11.2): 계급 휘장·누적·연속·포인트 표시 + (관리자 이상) ① 계급·포인트 조정(견습생→사원 승격 등) ② 월 달력에서
// 날짜·주·달 단위로 출석 채우기/비우기 → 사유 입력 후 저장. 저장은 서버 핸들러(attendSet)가 형식·권한을 검증하고 감사 기록을 남긴다.
// 계급·포인트는 출석 날짜 목록에서 계산하고, 관리자 조정값(attendAdj: pa=포인트 가감, lv=최소 계급)만 따로 저장한다.
import { h, T, btn, card, toast, errText, confirmDialog, loadInto } from '../ui.js';
import { t } from '../../../i18n/index.js';
import { summarize, dayKey, monthKeys, weekKeys, addDays, RANKS, normAdj } from '../../../services/attendance.js';
import { rankIconEl } from '../../components/crown.js';

export function attendPanel({ api, role, uid }, box) {
  const canWrite = role !== 'moderator';
  const wrap = h('div', { class: 'ax-att' });
  box.append(card(T('mem.att'), wrap));
  const today = dayKey();
  let base = []; let adj0 = normAdj(null); let add = new Set(); let rem = new Set(); let ym = today.slice(0, 7);
  let lvSel = 0; let paIn = 0; // 조정 입력(저장 전)
  const cur = () => { const s = new Set(base); for (const k of add) s.add(k); for (const k of rem) s.delete(k); return [...s].sort(); };
  const rankName = (lv) => t(`att.rank.${RANKS[lv].id}`);
  const shiftMonth = (n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); ym = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; paint(); };
  const future = (k) => k > today; // 아직 오지 않은 날은 채우지 않는다
  function setDay(k, on) { // 저장된 상태(base)와 같아지면 변경 목록에서 빼고, 다르면 추가/삭제 예정으로 올린다
    const was = base.includes(k); add.delete(k); rem.delete(k);
    if (on && !was) add.add(k); else if (!on && was) rem.add(k);
  }
  const setMany = (keys, on) => { for (const k of keys) { if (on && future(k)) continue; setDay(k, on); } paint(); };
  function paint() {
    const days = cur(); const a = summarize(days, today, { pa: paIn, lv: lvSel }); const set = new Set(days);
    const saved = summarize(base, today, adj0);
    const first = `${ym}-01`; const lead = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
    const [y, m] = ym.split('-').map(Number); const mk = monthKeys(first);
    const cell = (k) => {
      const was = base.includes(k); const on = set.has(k); const changed = on !== was;
      return h('button', { type: 'button', class: 'ax-att-d', 'data-on': on ? '1' : '0', 'data-chg': changed ? '1' : '0', 'data-today': k === today ? '1' : '0', disabled: !canWrite || future(k), title: k, 'aria-pressed': on ? 'true' : 'false', 'aria-label': `${k}${on ? ' ✓' : ''}`, text: String(Number(k.slice(8))),
        onclick: () => { setDay(k, !on); paint(); } });
    };
    // 주 단위 줄: 앞뒤 달 칸은 빈칸, 오른쪽에 [＋ 주 채우기][－ 주 비우기]
    const rows = []; const cells = [...Array.from({ length: lead }, () => null), ...mk];
    for (let i = 0; i < cells.length; i += 7) {
      const wk = cells.slice(i, i + 7); while (wk.length < 7) wk.push(null);
      const inMonth = wk.filter(Boolean);
      rows.push(...wk.map((k) => (k ? cell(k) : h('span'))),
        canWrite ? h('span', { class: 'ax-att-wk' }, h('button', { type: 'button', class: 'ax-att-mini', title: T('mem.attWeekFill'), 'aria-label': T('mem.attWeekFill'), text: '＋', onclick: () => setMany(inMonth, true) }), h('button', { type: 'button', class: 'ax-att-mini', title: T('mem.attWeekClear'), 'aria-label': T('mem.attWeekClear'), text: '－', onclick: () => setMany(inMonth, false) })) : h('span'));
    }
    const pend = add.size + rem.size;
    const adjDirty = lvSel !== adj0.lv || paIn !== adj0.pa;
    wrap.replaceChildren(...[
      h('div', { class: 'ax-row wrap ax-att-head' }, rankIconEl(saved.rank.lv, { size: 56 }), h('div', null, h('b', { text: `${T('mem.attRank')}: ${rankName(saved.rank.lv)}` }), h('div', { class: 'ax-muted', text: `${T('mem.attTotal', { n: saved.total })} · ${T('mem.attStreak', { n: saved.streak })} · ${T('mem.attPoints', { n: saved.points })}` }), h('div', { class: 'ax-muted', text: `${T('mem.attWeeks', { n: saved.weeksFull, m: saved.monthsFull })} · ${T('mem.attAuto', { r: rankName(saved.autoRank.lv) })}` }))),
      canWrite ? h('div', { class: 'ax-att-adj' },
        h('b', { text: T('mem.attAdj') }),
        h('div', { class: 'ax-row wrap' },
          h('label', { class: 'ax-label' }, T('mem.attAdjLv'), h('select', { class: 'ax-input', onchange: (e) => { lvSel = Number(e.target.value); paint(); } }, RANKS.map((r) => h('option', { value: r.lv, text: `Lv.${r.lv + 1} ${rankName(r.lv)} (${r.min}${T('mem.attDaysUnit')})`, selected: r.lv === lvSel })))),
          h('label', { class: 'ax-label' }, T('mem.attAdjPa'), h('input', { class: 'ax-input', type: 'number', step: '10', min: '-100000', max: '100000', value: String(paIn), onchange: (e) => { const v = Math.trunc(Number(e.target.value)); paIn = Number.isFinite(v) ? Math.max(-100000, Math.min(100000, v)) : 0; paint(); } })),
          btn(T('mem.attPromote'), () => { lvSel = Math.min(RANKS.length - 1, Math.max(lvSel, saved.rank.lv) + 1); paint(); })),
        h('div', { class: 'ax-muted', text: T('mem.attAdjFinal', { r: rankName(a.rank.lv), p: a.points }) }),
        h('div', { class: 'ax-muted', text: T('mem.attAdjHint') }),
        adjDirty ? h('div', { class: 'ax-row wrap' }, btn(T('mem.attReset'), () => { lvSel = adj0.lv; paIn = adj0.pa; paint(); }), btn(T('mem.attAdjSave'), saveAdj, 'primary')) : null) : null,
      h('div', { class: 'ax-row ax-att-nav' }, btn('‹', () => shiftMonth(-1)), h('b', { text: T('mem.attMonth', { y, m }) }), btn('›', () => shiftMonth(1))),
      canWrite ? h('div', { class: 'ax-row wrap ax-att-month' }, btn(T('mem.attMonthFill'), () => setMany(mk, true)), btn(T('mem.attMonthClear'), () => setMany(mk, false))) : null,
      h('div', { class: 'ax-att-grid' }, ...[0, 1, 2, 3, 4, 5, 6].map((i) => h('small', { text: t(`att.dow${i}`) })), h('small', { text: canWrite ? T('mem.attWeekCol') : '' }), ...rows),
      canWrite ? h('p', { class: 'ax-muted', text: T('mem.attHint') }) : null,
      canWrite && pend ? h('div', { class: 'ax-row wrap' }, h('span', { text: T('mem.attPending', { a: add.size, r: rem.size }) }), btn(T('mem.attReset'), () => { add = new Set(); rem = new Set(); paint(); }), btn(T('mem.attSave'), save, 'primary')) : null,
    ].filter(Boolean));
  }
  async function submit(payload, title, body) {
    const ok = await confirmDialog({ title, body, reason: true }); if (!ok) return;
    try { await api.call('attendSet', { uid, ...payload, reason: ok.reason }); toast(T('common.saved'), 'ok'); load(); }
    catch (e) { toast(errText(e), 'error'); }
  }
  const save = () => {
    if (add.size + rem.size > 62) { toast(T('mem.attTooMany'), 'error'); return; }
    return submit({ add: [...add], remove: [...rem] }, T('mem.attSave'), T('mem.attPending', { a: add.size, r: rem.size }));
  };
  const saveAdj = () => submit({ adj: { pa: paIn, lv: lvSel } }, T('mem.attAdjSave'), `${rankName(lvSel)} · ${paIn >= 0 ? '+' : ''}${paIn}`);
  const load = () => loadInto(wrap, () => api.call('attendGet', { uid }), (d) => { base = d.days || []; adj0 = normAdj(d.adj); lvSel = adj0.lv; paIn = adj0.pa; add = new Set(); rem = new Set(); paint(); });
  load();
}
