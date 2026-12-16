// 출석 체크 카드(v6.11.0): 계급 왕관 · 이번 주 월~일 · 연속/이번 달/포인트 · 다음 계급까지 · [오늘 출석하기]. 펼치면 이번 달 달력과 계급표.
import { h } from '../../utils/dom.js';
import { actions } from '../../core/actions.js';
import { t } from '../../i18n/index.js';
import { RANKS, summarize, dayKey, PTS } from '../../services/attendance.js';
import { crownEl } from './crown.js';

export function createAttendCard() {
  const el = h('section', { class: 'panel att-card', id: 'dash-att', 'aria-label': t('att.title') });
  let busy = false;
  const dot = (d, cls = '') => h('span', { class: `att-dot ${cls}`, 'data-done': d.done ? '1' : '0', 'data-today': d.today ? '1' : '0', 'data-future': d.future ? '1' : '0', 'aria-label': d.done ? '✓' : '' }, d.done ? '✓' : d.today ? '•' : '');
  async function press(btn) {
    if (busy) return; busy = true; btn.disabled = true;
    try { await actions.attendNow(); } finally { busy = false; }
  }
  function paint(s) {
    const guest = !s.user || s.user.anonymous;
    const a = summarize(s.attend.days, dayKey(), s.attend.adj);
    const rk = a.rank;
    const btn = h('button', { class: 'btn att-btn', type: 'button', id: 'att-btn', text: a.today ? t('att.doneBtn') : t('att.btn') });
    if (guest) { btn.disabled = true; btn.textContent = t('att.guest'); } else if (a.today) btn.disabled = true; else btn.addEventListener('click', () => press(btn));
    const weekRow = h('div', { class: 'att-week', role: 'list', 'aria-label': t('att.weekCnt', { n: a.weekDone }) }, ...a.week.map((d) => h('div', { class: 'att-day', role: 'listitem' }, h('small', { text: t(`att.dow${d.dow}`) }), dot(d))));
    const stat = (k, v) => h('li', null, h('small', { text: k }), h('b', { text: v }));
    const nextLine = a.next ? t('att.next', { r: t(`att.rank.${a.next.id}`), n: a.toNext }) : t('att.max');
    const mgrid = h('div', { class: 'att-cal', role: 'grid' },
      ...[0, 1, 2, 3, 4, 5, 6].map((i) => h('small', { class: 'att-cal-h', text: t(`att.dow${i}`) })),
      ...Array.from({ length: a.monthFirstDow }, () => h('span', { class: 'att-cal-e', 'aria-hidden': 'true' })),
      ...a.month.map((d) => h('span', { class: 'att-cal-d', 'data-done': d.done ? '1' : '0', 'data-today': d.today ? '1' : '0', 'data-future': d.future ? '1' : '0', text: String(d.day) })));
    const ladder = h('ol', { class: 'att-ladder' }, ...RANKS.map((r) => h('li', { 'data-cur': r.id === rk.id ? '1' : '0', 'data-got': a.total >= r.min ? '1' : '0' }, crownEl(r.lv, { size: 42 }), h('b', { text: t(`att.rank.${r.id}`) }), h('small', { text: t('att.ladderRow', { n: r.min }) }))));
    el.replaceChildren(...[
      h('div', { class: 'att-head' },
        h('div', { class: `att-crown lv${rk.lv}` }, crownEl(rk.lv, { size: 56 })),
        h('div', { class: 'att-who' }, h('h2', { text: `📅 ${t('att.title')}` }), h('p', { class: 'att-rank' }, h('b', { text: t(`att.rank.${rk.id}`) }), h('span', { text: ` · ${t('att.total', { n: a.total })}` }))),
        h('div', { class: 'att-pts', title: t('att.rule') }, h('b', { text: t('att.points', { n: a.points }) }))),
      a.adjusted ? h('p', { class: 'att-adj', text: `ⓘ ${t('att.adjNote')}` }) : null,
      s.attend.err ? h('p', { class: 'muted small att-err', role: 'alert', text: t('att.err') }) : null,
      weekRow,
      h('ul', { class: 'att-stats' }, stat(t('att.streak', { n: a.streak }), a.streak ? '🔥' : '–'), stat(t('att.weekCnt', { n: a.weekDone }), a.weekFull ? '🏅' : '·'), stat(t('att.monthCnt', { n: a.monthDone, m: a.month.length }), a.monthFull ? '🏆' : '·')),
      h('div', { class: 'att-next' }, h('div', { class: 'att-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(a.pct * 100)) }, h('i', { style: `width:${Math.round(a.pct * 100)}%` })), h('small', { text: nextLine })),
      btn,
      h('details', { class: 'att-more' }, h('summary', { text: t('att.more') }), mgrid, ladder,
        h('p', { class: 'muted small', text: `${t('att.weeksFull', { n: a.weeksFull })} · ${t('att.monthsFull', { n: a.monthsFull })}` }),
        h('p', { class: 'muted small', text: t('att.rule', PTS) })),
    ].filter(Boolean));
  }
  return { el, update: paint };
}
