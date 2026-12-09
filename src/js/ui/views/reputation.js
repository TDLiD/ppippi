// 내 평판 (v5.6.0): 좋은 점수 · 등급 · 인증 · 적립 내역 · 받은 경고와 설명 · 제한 상태 · 이의제기.
// ★ 이 화면의 모든 숫자는 서버(관리자 코어)가 DB 에 쓴 값을 읽어 보여 줄 뿐이다. 클라이언트는 어떤 점수도 쓸 수 없다(DB 규칙).
import { h } from '../../utils/dom.js';
import { store } from '../../core/state.js';
import { actions } from '../../core/actions.js';
import { t } from '../../i18n/index.js';
import { openSheet } from '../sheet.js';
import { trustView, policyOf, restrictionText, noteText, badgeKey } from '../../services/trust.js';

const when = (ms) => (ms ? new Date(ms).toLocaleString() : '—');
const day = (ms) => (ms ? new Date(ms).toLocaleDateString() : '—');

export function mount(root) {
  const head = h('section', { class: 'card rp-head', id: 'rp-head' });
  const resBox = h('section', { class: 'card rp-res', id: 'rp-res', hidden: true });
  const warnBox = h('section', { class: 'card', id: 'rp-warns' });
  const earnBox = h('section', { class: 'card', id: 'rp-earn' });
  const txBox = h('section', { class: 'card', id: 'rp-tx' });
  const noteBox = h('section', { class: 'card', id: 'rp-notes' });
  root.append(h('div', { class: 'rep-view' }, h('h2', { class: 'page-title', text: t('trust.title') }), head, resBox, warnBox, earnBox, txBox, noteBox,
    h('p', { class: 'muted small rp-foot', text: t('trust.foot') }), h('a', { class: 'btn btn-soft btn-block', href: '#/safety', text: t('trust.guidelines') })));

  function paintHead(s) {
    const v = trustView(s.trust, s.trustPolicy); const p = policyOf(s.trustPolicy);
    const act = (s.trustWarns || []).filter((w) => w.st === 'active' && (!w.exp || w.exp > Date.now())); const wp = act.reduce((a, w) => a + (Number(w.p) || 0), 0);
    head.replaceChildren(
      h('div', { class: 'rp-score', dataset: { lv: v.lv } }, h('b', { id: 'rp-good', text: String(v.g) }), h('span', { text: `/ ${p.maxGood}` })),
      h('div', { class: 'rp-meta' },
        h('span', { class: 'rp-badge', dataset: { lv: v.lv }, id: 'rp-level', text: t(`trust.badge.${badgeKey(v.lv)}`) }),
        v.verified && h('span', { class: 'rp-badge ok', id: 'rp-verified', text: `✔ ${t('trust.verified')}` }),
        v.res && h('span', { class: 'rp-badge bad', id: 'rp-restricted', text: `⛔ ${t('trust.badge.restricted')}` })),
      h('dl', { class: 'rp-dl' },
        h('dt', { text: t('trust.good') }), h('dd', { text: `${v.g} / ${p.maxGood} · ${t(`trust.lv.${v.lv}`)}` }),
        h('dt', { text: t('trust.warnActive') }), h('dd', { id: 'rp-warnpts', class: wp ? 'bad' : '', text: `${wp} ${t('trust.pt')}` }),
        h('dt', { text: t('trust.verifyState') }), h('dd', { text: [v.vp && t('trust.verified.phone'), v.vh && t('trust.verified.photo')].filter(Boolean).join(' · ') || t('trust.verified.none') })),
      h('p', { class: 'muted small', text: t('trust.sep') }));
  }
  function paintRes(s) {
    const v = trustView(s.trust, s.trustPolicy); resBox.hidden = !v.res; if (!v.res) return;
    resBox.replaceChildren(h('h3', { text: `⛔ ${t('trust.resTitle')}` }), h('p', { id: 'rp-restext', text: restrictionText(v.res, t) }), h('p', { class: 'muted small', text: t('trust.resNote') }));
  }
  function paintWarns(s) {
    const list = s.trustWarns || []; const ap = s.trustAppeals || {}; const p = policyOf(s.trustPolicy);
    warnBox.replaceChildren(h('h3', { text: t('trust.warnsTitle') }), list.length ? h('div', { class: 'rp-list' }, list.map((w) => {
      const a = ap[w.id]; const open = w.st === 'active' && !a && (Date.now() - w.t < p.appealDays * 86400000);
      return h('div', { class: 'rp-row', dataset: { st: w.st, wid: w.id } },
        h('div', {}, h('b', { text: t(`tn.vt.${w.vt}`) }), h('span', { class: `rp-pill ${w.st}`, text: t(`trust.wst.${w.st}`) }), h('span', { class: 'rp-pts', text: `${w.p} ${t('trust.pt')}` })),
        h('p', { class: 'muted small', text: `${t('trust.issued')} ${day(w.t)} · ${w.st === 'active' ? `${t('trust.expires')} ${day(w.exp)}` : t(`trust.wst.${w.st}`)}${w.sev === 'severe' ? ` · ${t('trust.severe')}` : ''}` }),
        w.rs && h('p', { class: 'small', text: `${t('trust.reason')}: ${w.rs}` }),
        a ? h('p', { class: 'small rp-appeal', dataset: { s: a.s }, text: `${t('trust.appeal')}: ${t(`trust.ast.${a.s}`)}${a.cm ? ` — ${a.cm}` : ''}` })
          : open ? h('button', { class: 'btn btn-soft btn-sm', type: 'button', dataset: { act: 'appeal' }, text: t('trust.appealBtn'), onclick: () => openAppeal(w) }) : null);
    })) : h('p', { class: 'muted', id: 'rp-nowarn', text: t('trust.noWarns') }), h('p', { class: 'muted small', text: t('trust.appealNote', { d: p.appealDays }) }));
  }
  function openAppeal(w) {
    const why = h('textarea', { class: 'input', id: 'ap-why', rows: 4, maxlength: 500, placeholder: t('trust.appealWhy') });
    const ev = h('textarea', { class: 'input', id: 'ap-ev', rows: 2, maxlength: 500, placeholder: t('trust.appealEv') });
    const dlg = openSheet({ title: t('trust.appealBtn'), message: t('trust.appealMsg'), actions: [] });
    const body = dlg.querySelector('.sheet-actions'); body.before(why, ev);
    body.prepend(h('button', { class: 'btn btn-primary btn-block', type: 'button', id: 'ap-send', text: t('trust.appealSend'), onclick: async () => { if (await actions.submitAppeal(w.id, why.value, ev.value)) dlg.close(); } }));
  }
  function paintEarn(s) {
    const p = policyOf(s.trustPolicy); const r = p.rewards;
    const rows = [['phone', r.phone], ['photo', r.photo], ['profile', r.profile], ['friend', r.friend], ['fbMutual', r.fbMutual], ['fbMeet', r.fbMeet], ['t30', r.t30], ['t90', r.t90]];
    earnBox.replaceChildren(h('h3', { text: t('trust.earnTitle') }), h('ul', { class: 'rp-earn' }, rows.map(([k, v]) => h('li', {}, h('span', { text: t(`tn.kind.${k}`) }), h('b', { text: `+${v}` })))),
      h('p', { class: 'muted small', text: t('trust.earnNote', { d: p.limits.dailyCap, m: p.limits.monthlyCap }) }));
  }
  function paintTx(s) {
    const list = s.trustTx || [];
    txBox.replaceChildren(h('h3', { text: t('trust.txTitle') }), list.length ? h('div', { class: 'rp-list', id: 'rp-txlist' }, list.slice(0, 30).map((x) => h('div', { class: 'rp-row tx' }, h('span', { text: `${when(x.t)} · ${t(`trust.tx.${String(x.k).replace(/^r_/, '').replace(/\+|-/g, '')}`)}` }), h('b', { class: x.p < 0 ? 'bad' : 'good', text: `${x.p > 0 ? '+' : ''}${x.p}` }), h('span', { class: 'muted small', text: `→ ${x.a}` })))) : h('p', { class: 'muted', text: t('trust.noTx') }));
  }
  function paintNotes(s) {
    const list = s.trustNotes || [];
    noteBox.replaceChildren(h('h3', { text: t('trust.notesTitle') }), list.length ? h('ul', { class: 'rp-notes' }, list.slice(0, 15).map((n) => h('li', {}, h('span', { class: 'muted small', text: when(n.t) }), h('span', { text: ` ${noteText(n, t)}` })))) : h('p', { class: 'muted', text: t('trust.noNotes') }));
  }
  const paint = (s = store.get()) => { paintHead(s); paintRes(s); paintWarns(s); paintEarn(s); paintTx(s); paintNotes(s); };
  paint();
  const un = store.subscribe(['trust', 'trustWarns', 'trustTx', 'trustNotes', 'trustAppeals', 'trustPolicy'], () => paint());
  return { unmount() { un(); } };
}
