// 동네 모임 (v3.19.0): 내 주변 모임 목록 · 만들기 · 참여 신청 · 주최자 승인
// 모임 위치는 주최자의 대략적 격자(약 1km)와 글로 적은 장소만 공개된다. 승인된 사람만 모임 대화방에 초대된다.
import { h, setText } from '../../utils/dom.js';
import { store } from '../../core/state.js';
import { actions } from '../../core/actions.js';
import { EVENTS, INTERESTS, INTEREST_BY_ID } from '../../config/constants.js';
import { headcount, isFull, seatsOf, relWhen, filterEvents, eventDistance, topicsOf, rehostDraft, nextWeek, EVENT_TEMPLATES } from '../../services/events.js';
import { formatDistance } from '../../utils/geo.js';
import { t, interestLabel } from '../../i18n/index.js';
import { setAvatar } from '../avatar.js';
import { toast } from '../toast.js';
import { verifiedEl } from '../verified.js';
import { confirmSheet } from '../sheet.js';
import { rankEvents, topicScores, isRecommendedTopic } from '../../services/evreview.js';

const pad = (n) => String(n).padStart(2, '0');
const local = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`;
const clock = (ts) => { const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const when = (ts) => { const d = new Date(ts); return `${d.getMonth() + 1}/${d.getDate()} ${clock(ts)}`; };
/** 오늘/내일은 상대 표기, 그 외는 날짜. 시작이 6시간 이내면 "N시간 뒤 시작", 이미 시작했으면 "진행 중" 을 덧붙인다 */
function whenLabel(ts) {
  const r = relWhen(ts);
  const base = r.kind === 'today' ? t('ev.when.today', { t: clock(ts) }) : r.kind === 'tomorrow' ? t('ev.when.tomorrow', { t: clock(ts) }) : when(ts);
  return r.started ? `${base} · ${t('ev.when.started')}` : r.soon ? `${base} · ${t('ev.when.soon', { n: r.soon })}` : base;
}

export function mount(root) {
  let alive = true; let data = { list: [], ended: [], noLoc: false }; let loading = true; const flt = { period: 'all', topic: '' };
  const listEl = h('div', { class: 'ev-list' });
  const reviewBox = h('div', { class: 'ev-reviews', id: 'ev-reviews', hidden: true });
  const info = h('p', { class: 'muted small', id: 'ev-info' });
  const filterBox = h('div', { class: 'ev-filters', id: 'ev-filters' });
  const createBtn = h('button', { class: 'btn btn-primary', type: 'button', id: 'ev-new', text: `＋ ${t('ev.new')}`, onclick: () => openForm() });
  root.append(h('section', { class: 'page page-events' },
    h('h1', { class: 'page-title', text: `🗓️ ${t('ev.title')}` }),
    h('p', { class: 'muted small', text: t('ev.safety') }),
    h('div', { class: 'toolbar' }, createBtn, h('a', { class: 'btn btn-plain btn-sm', href: '#/nearby', text: `← ${t('ev.back')}` })),
    reviewBox, filterBox, info, listEl));

  async function load() {
    loading = true; paint();
    const d = await actions.eventsLoad();
    if (!alive) return;
    data = d || { list: [], ended: [], noLoc: false }; loading = false; paint();
  }
  const act = (fn) => async () => { await fn(); await load(); };

  function card(ev) {
    const av = h('div', { class: 'avatar sm', 'aria-hidden': 'true' }); setAvatar(av, ev.he, ev.h);
    const topic = INTEREST_BY_ID[ev.i];
    const full = isFull(ev);
    const dist = eventDistance(ev, store.get().me);
    const btns = [];
    if (ev.my === 'host') {
      btns.push(h('button', { class: 'btn btn-danger btn-sm', type: 'button', dataset: { act: 'ev-cancel' }, text: t('ev.cancel'), onclick: async () => { if (await confirmSheet({ title: t('ev.cancelTitle'), message: t('ev.cancelMsg'), confirmLabel: t('ev.cancel'), danger: true })) await act(() => actions.eventCancel(ev))(); } }));
    } else if (ev.my === 'ok') btns.push(h('span', { class: 'pill', dataset: { st: 'ok' }, text: `✅ ${t('ev.approved')}` }));
    else if (ev.my === 'req') btns.push(h('span', { class: 'pill', dataset: { st: 'req' }, text: `⏳ ${t('ev.pending')}` }), h('button', { class: 'btn btn-soft btn-sm', type: 'button', dataset: { act: 'ev-leave' }, text: t('ev.withdraw'), onclick: act(() => actions.eventLeave(ev)) }));
    else btns.push(h('button', { class: 'btn btn-primary btn-sm', type: 'button', dataset: { act: 'ev-join' }, disabled: full, text: full ? t('ev.full') : t('ev.join'), onclick: act(() => actions.eventJoin(ev)) }));
    if ((ev.my === 'host' || ev.my === 'ok') && ev.at > Date.now()) btns.push(h('button', { class: 'btn btn-plain btn-sm', type: 'button', dataset: { act: 'ev-share' }, text: `🧭 ${t('ev.share')}`, onclick: () => actions.tripStart({ place: ev.p, at: ev.at }) }));
    if (ev.my === 'host') btns.push(h('button', { class: 'btn btn-soft btn-sm', type: 'button', dataset: { act: 'ev-rehost' }, text: `🔁 ${t('ev.rehost')}`, onclick: () => openForm(rehostDraft(ev)) }));
    const reqs = (ev.reqs || []).filter((r) => r.s === 'req');
    const reqBox = ev.my === 'host' && reqs.length ? h('div', { class: 'ev-reqs' }, h('strong', { class: 'small', text: t('ev.requests', { n: reqs.length }) }),
      reqs.map((r) => h('div', { class: 'ev-req', dataset: { uid: r.uid } },
        h('span', { class: 'person-name', text: r.n }),
        h('button', { class: 'btn btn-primary btn-sm', type: 'button', dataset: { act: 'ev-ok' }, text: t('ev.accept'), disabled: full, onclick: act(() => actions.eventDecide(ev, r, true)) }),
        h('button', { class: 'btn btn-soft btn-sm', type: 'button', dataset: { act: 'ev-no' }, text: t('ev.reject'), onclick: act(() => actions.eventDecide(ev, r, false)) })))) : null;
    const r = relWhen(ev.at); const sk = seatsOf(ev);
    const big = r.started ? t('ev.when.started') : r.soon ? t('ev.in', { n: r.soon }) : r.kind === 'today' ? t('ev.when.today', { t: clock(ev.at) }) : r.kind === 'tomorrow' ? t('ev.when.tomorrow', { t: clock(ev.at) }) : when(ev.at);
    const seats = h('div', { class: 'ev-seats', title: `${sk.going}/${sk.cap}`, role: 'img', 'aria-label': t('ev.going', { n: sk.going }) },
      ...Array.from({ length: sk.filled }, (_, i) => (i === 0 ? Object.assign(h('div', { class: 'avatar xs seat seat-host' }), {}) : h('span', { class: 'seat seat-on' }))),
      ...Array.from({ length: sk.empty }, () => h('span', { class: 'seat seat-off' })), sk.more ? h('span', { class: 'seat-more small', text: `+${sk.more}` }) : null);
    setAvatar(seats.firstChild, ev.he, ev.h);
    const strip = h('div', { class: `ev-strip${r.started ? ' live' : r.soon ? ' soon' : ''}` },
      h('strong', { class: 'ev-big', text: big }),
      h('span', { class: 'ev-going' }, seats, h('small', { class: 'muted', text: t('ev.going', { n: sk.going }) })));
    return h('article', { class: 'panel ev-card', dataset: { id: ev.id, my: ev.my } },
      h('div', { class: 'ev-head' }, av, h('div', { class: 'ev-main' },
        h('strong', { class: 'ev-title', text: ev.t }), isRecommendedTopic(ev, topicScores(store.get().evRev || {})) && ev.my !== 'host' ? h('span', { class: 'pill pill-rec', dataset: { rec: '1' }, text: `👍 ${t('evr.rec')}` }) : null,
        h('span', { class: 'muted small' }, `${ev.hn} `, ev.pv ? verifiedEl(true) : '', ` · ${ev.my === 'host' ? t('ev.mine') : t('ev.host')}`)),
        h('span', { class: 'pill', text: `👥 ${headcount(ev)}/${ev.cap}` })),
      strip,
      h('p', { class: 'ev-meta', text: `🕒 ${whenLabel(ev.at)} · 📍 ${ev.p}${dist == null ? '' : ` (${t('ev.dist', { d: formatDistance(dist) })})`}${topic ? ` · ${topic.icon} ${interestLabel(topic.id, topic.label)}` : ''}` }),
      ev.d ? h('p', { class: 'small', text: ev.d }) : '',
      h('div', { class: 'ev-actions' }, btns), reqBox);
  }

  /** v5.8.0 끝난 모임 후기: 한 번 누르면 끝(이 기기에만 저장). 좋았던 주최자·주제는 다음 추천에서 위로 올라간다 */
  function paintReviews() {
    const pend = (data.ended || []).filter((e) => !(e.id in (store.get().evRev || {})));
    reviewBox.hidden = loading || !pend.length;
    reviewBox.replaceChildren(...(pend.length ? [h('h2', { class: 'ev-rv-title', text: `📝 ${t('evr.title')}` }), h('p', { class: 'muted small', text: t('evr.sub') }),
      ...pend.slice(0, 3).map((e) => h('article', { class: 'panel ev-rv', dataset: { id: e.id } },
        h('strong', { text: e.t }), h('span', { class: 'muted small', text: ` · ${when(e.at)} · ${e.my === 'host' ? t('ev.mine') : e.hn}` }),
        h('div', { class: 'ev-rv-btns' },
          [[1, '👍', 'evr.up'], [0, '😐', 'evr.mid'], [-1, '👎', 'evr.down']].map(([r, ic, k]) => h('button', { class: 'btn btn-soft btn-sm', type: 'button', dataset: { rv: String(r) }, text: `${ic} ${t(k)}`, onclick: () => { actions.eventReview(e, r); paint(); } })),
          e.my === 'host' ? h('button', { class: 'btn btn-plain btn-sm', type: 'button', dataset: { act: 'ev-rehost' }, text: `🔁 ${t('ev.rehost')}`, onclick: () => openForm(rehostDraft(e)) }) : null)))] : []));
  }
  function paintFilters() {
    const topics = topicsOf(data.list);
    if (flt.topic && !topics.includes(flt.topic)) flt.topic = '';
    const chip = (on, label, run, key) => h('button', { class: `chip${on ? ' on' : ''}`, type: 'button', 'aria-pressed': String(on), dataset: { flt: key }, text: label, onclick: run });
    filterBox.hidden = loading || !data.list.length;
    filterBox.replaceChildren(
      h('div', { class: 'ev-fl-row', role: 'group', 'aria-label': t('ev.period.all') }, ['all', 'today', 'week'].map((k) => chip(flt.period === k, t(`ev.period.${k}`), () => { flt.period = k; paint(); }, `p-${k}`))),
      topics.length ? h('div', { class: 'ev-fl-row', role: 'group', 'aria-label': t('ev.filter.all') }, [chip(!flt.topic, t('ev.filter.all'), () => { flt.topic = ''; paint(); }, 't-all'), ...topics.map((id) => { const x = INTEREST_BY_ID[id]; return x ? chip(flt.topic === id, `${x.icon} ${interestLabel(x.id, x.label)}`, () => { flt.topic = id; paint(); }, `t-${id}`) : null; }).filter(Boolean)]) : '');
  }
  function paint() {
    setText(info, loading ? t('common.loading') : data.noLoc ? t('ev.needLoc') : '');
    paintReviews();
    paintFilters();
    const shown = rankEvents(filterEvents(data.list, flt), store.get().evRev || {});
    const empty = data.list.length ? h('div', { class: 'empty', id: 'ev-nomatch' }, h('p', { text: t('ev.noMatch') }), h('button', { class: 'btn btn-soft btn-sm', type: 'button', text: t('ev.clearFilter'), onclick: () => { flt.period = 'all'; flt.topic = ''; paint(); } })) : h('div', { class: 'empty', id: 'ev-empty', text: t('ev.empty') });
    listEl.replaceChildren(...(loading ? [] : shown.length ? shown.map(card) : [empty]));
  }

  function openForm(pre = null) {
    const d0 = new Date(pre ? Math.max(pre.at, Date.now() + 3600000) : Date.now() + 3 * 3600000);
    const f = {
      t: h('input', { class: 'input', type: 'text', maxlength: EVENTS.TITLE_MAX, placeholder: t('ev.f.title'), 'aria-label': t('ev.f.title'), dataset: { f: 't' } }),
      p: h('input', { class: 'input', type: 'text', maxlength: EVENTS.PLACE_MAX, placeholder: t('ev.f.place'), 'aria-label': t('ev.f.place'), dataset: { f: 'p' } }),
      at: h('input', { class: 'input', type: 'datetime-local', value: local(d0), min: local(new Date()), 'aria-label': t('ev.f.when'), dataset: { f: 'at' } }),
      cap: h('select', { class: 'select', 'aria-label': t('ev.f.cap'), dataset: { f: 'cap' } }, Array.from({ length: EVENTS.CAP_MAX - EVENTS.CAP_MIN + 1 }, (_, i) => h('option', { value: String(EVENTS.CAP_MIN + i), text: t('ev.f.capN', { n: EVENTS.CAP_MIN + i }) }))),
      i: h('select', { class: 'select', 'aria-label': t('ev.f.topic'), dataset: { f: 'i' } }, h('option', { value: '', text: t('ev.f.noTopic') }), INTERESTS.map((x) => h('option', { value: x.id, text: `${x.icon} ${interestLabel(x.id, x.label)}` }))),
      d: h('textarea', { class: 'input', rows: 3, maxlength: EVENTS.DESC_MAX, placeholder: t('ev.f.desc'), 'aria-label': t('ev.f.desc'), dataset: { f: 'd' } }),
    };
    const weekly = h('input', { type: 'checkbox', dataset: { f: 'weekly' } }); // v6.21.0: 다음 주 같은 시간 모임도 함께 연다(정기 모임)
    f.cap.value = String(pre?.cap || 6);
    if (pre) { f.t.value = pre.t; f.p.value = pre.p; f.i.value = pre.i || ''; f.d.value = pre.d || ''; }
    const tpl = h('div', { class: 'ev-tpl', role: 'group', 'aria-label': t('ev.tpl') }, h('small', { class: 'muted', text: t('ev.tpl') }), EVENT_TEMPLATES.map((x) => h('button', { class: 'chip', type: 'button', dataset: { tpl: x.id }, text: `${x.icon} ${t(`ev.tpl.${x.id}.t`)}`, onclick: () => { f.t.value = t(`ev.tpl.${x.id}.t`).slice(0, EVENTS.TITLE_MAX); f.d.value = t(`ev.tpl.${x.id}.d`).slice(0, EVENTS.DESC_MAX); f.i.value = x.topic; f.cap.value = String(x.cap); } })));
    const dlg = h('dialog', { class: 'sheet' }, h('div', { class: 'sheet-body' },
      h('h3', { class: 'sheet-title', text: t('ev.new') }), tpl, f.t, f.p, f.at, f.cap, f.i, f.d,
      h('label', { class: 'chk-inline ev-weekly' }, weekly, h('span', { text: `🔁 ${t('ev.f.weekly')}` })),
      h('p', { class: 'muted small', text: t('ev.f.note') }),
      h('div', { class: 'sheet-actions' },
        h('button', { class: 'btn btn-primary btn-block', type: 'button', dataset: { act: 'ev-submit' }, text: t('ev.f.submit'), onclick: async () => {
          const btn = dlg.querySelector('[data-act="ev-submit"]'); if (btn.disabled) return; btn.disabled = true;
          let ok = false;
          try {
            const form = { t: f.t.value, p: f.p.value, at: new Date(f.at.value).getTime(), cap: Number(f.cap.value), i: f.i.value, d: f.d.value };
            const next = weekly.checked ? nextWeek(form) : null;
            if (weekly.checked && !next) { toast(t('ev.err.weekly'), 'error'); return; }
            ok = await actions.eventCreate(form);
            if (ok && next) await actions.eventCreate(next);
          } finally { btn.disabled = false; }
          if (ok) { dlg.close(); load(); }
        } }),
        h('button', { class: 'btn btn-plain btn-block', type: 'button', text: t('common.cancel'), onclick: () => dlg.close() }))));
    dlg.addEventListener('close', () => dlg.remove());
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    document.body.append(dlg); dlg.showModal();
  }

  const un = store.subscribe(['me'], () => { if (store.get().me && data.noLoc) load(); });
  load();
  return { unmount() { alive = false; un(); } };
}
