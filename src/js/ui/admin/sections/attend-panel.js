// 회원 1명의 출석 체크인 패널(v6.11.1): 계급·누적·연속·포인트 표시 + 달력에서 날짜를 눌러 출석 추가/삭제(관리자 이상) → 사유 입력 후 저장.
// 저장은 서버 핸들러(attendSet)가 형식·권한을 검증하고 감사 기록을 남긴다. 계급/포인트는 날짜 목록에서 계산한다(저장하지 않음).
import { h, T, btn, card, toast, errText, confirmDialog, loadInto } from '../ui.js';
import { t } from '../../../i18n/index.js';
import { summarize, dayKey, monthKeys, addDays } from '../../../services/attendance.js';
import { rankIconEl } from '../../components/crown.js';

export function attendPanel({ api, role, uid }, box) {
  const canWrite = role !== 'moderator';
  const wrap = h('div', { class: 'ax-att' });
  box.append(card(T('mem.att'), wrap));
  const today = dayKey();
  let base = []; let add = new Set(); let rem = new Set(); let ym = today.slice(0, 7);
  const cur = () => { const s = new Set(base); for (const k of add) s.add(k); for (const k of rem) s.delete(k); return [...s].sort(); };
  const shiftMonth = (n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); ym = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; paint(); };
  function paint() {
    const days = cur(); const a = summarize(days, today); const set = new Set(days);
    const first = `${ym}-01`; const lead = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
    const [y, m] = ym.split('-').map(Number);
    const cell = (k) => {
      const was = base.includes(k); const on = set.has(k); const changed = on !== was; const future = k > addDays(today, 1);
      return h('button', { type: 'button', class: 'ax-att-d', 'data-on': on ? '1' : '0', 'data-chg': changed ? '1' : '0', 'data-today': k === today ? '1' : '0', disabled: !canWrite || future, title: k, 'aria-pressed': on ? 'true' : 'false', 'aria-label': `${k}${on ? ' ✓' : ''}`, text: String(Number(k.slice(8))),
        onclick: () => { if (on) { if (add.has(k)) add.delete(k); else rem.add(k); } else if (rem.has(k)) rem.delete(k); else add.add(k); paint(); } });
    };
    const pend = add.size + rem.size;
    wrap.replaceChildren(...[
      h('div', { class: 'ax-row wrap ax-att-head' }, rankIconEl(a.rank.lv, { size: 40 }), h('div', null, h('b', { text: `${T('mem.attRank')}: ${t(`att.rank.${a.rank.id}`)}` }), h('div', { class: 'ax-muted', text: `${T('mem.attTotal', { n: a.total })} · ${T('mem.attStreak', { n: a.streak })} · ${T('mem.attPoints', { n: a.points })}` }), h('div', { class: 'ax-muted', text: T('mem.attWeeks', { n: a.weeksFull, m: a.monthsFull }) }))),
      h('div', { class: 'ax-row ax-att-nav' }, btn('‹', () => shiftMonth(-1)), h('b', { text: T('mem.attMonth', { y, m }) }), btn('›', () => shiftMonth(1))),
      h('div', { class: 'ax-att-grid' }, ...[0, 1, 2, 3, 4, 5, 6].map((i) => h('small', { text: t(`att.dow${i}`) })), ...Array.from({ length: lead }, () => h('span')), ...monthKeys(first).map(cell)),
      canWrite ? h('p', { class: 'ax-muted', text: T('mem.attHint') }) : null,
      canWrite && pend ? h('div', { class: 'ax-row wrap' }, h('span', { text: T('mem.attPending', { a: add.size, r: rem.size }) }), btn(T('mem.attReset'), () => { add = new Set(); rem = new Set(); paint(); }), btn(T('mem.attSave'), save, 'primary')) : null,
    ].filter(Boolean));
  }
  async function save() {
    const ok = await confirmDialog({ title: T('mem.attSave'), body: T('mem.attPending', { a: add.size, r: rem.size }), reason: true }); if (!ok) return;
    try { await api.call('attendSet', { uid, add: [...add], remove: [...rem], reason: ok.reason }); toast(T('common.saved'), 'ok'); add = new Set(); rem = new Set(); load(); }
    catch (e) { toast(errText(e), 'error'); }
  }
  const load = () => loadInto(wrap, () => api.call('attendGet', { uid }), (d) => { base = d.days || []; add = new Set(); rem = new Set(); paint(); });
  load();
}
