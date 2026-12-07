// 안전 (v3.20.0): 안전 연락처 · 안전 약속(도착/귀가 알림) · SOS
// 알림은 '내가 고른 친구'에게만 간다. 약속을 시작하지 않으면 아무 것도 보내지 않는다.
import { h, setText } from '../../utils/dom.js';
import { store } from '../../core/state.js';
import { actions } from '../../core/actions.js';
import { SAFETY } from '../../config/constants.js';
import { t } from '../../i18n/index.js';
import { confirmSheet } from '../sheet.js';
import { checkinState, daysAgo } from '../../services/checkin.js';

const pad = (n) => String(n).padStart(2, '0');
const local = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`;
const fmt = (ts) => { const d = new Date(ts); return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };

export function mount(root) {
  let prefill = null;
  try { prefill = JSON.parse(sessionStorage.getItem('ppippi.tripPrefill') || 'null'); sessionStorage.removeItem('ppippi.tripPrefill'); } catch { /* 무시 */ }

  const trustedBox = h('div', { class: 'sf-trusted', id: 'sf-trusted' });
  const tripBox = h('div', { id: 'sf-trip' });
  const sosBtn = h('button', { class: 'btn btn-danger btn-block sf-sos', type: 'button', id: 'sf-sos', text: `🆘 ${t('sf.sos')}`, onclick: async () => {
    if (await confirmSheet({ title: t('sf.sosTitle'), message: t('sf.sosMsg'), confirmLabel: t('sf.sosGo'), danger: true })) actions.sosSend();
  } });
  const ckBtn = h('button', { class: 'btn btn-primary btn-block', type: 'button', id: 'ck-btn', text: t('ck.btn'), onclick: () => actions.checkinNow() });
  const ckMine = h('p', { class: 'muted small', id: 'ck-mine' });
  const ckList = h('div', { class: 'ck-list', id: 'ck-list' });
  const when = (ts) => { const st = checkinState(ts); return st === 'none' ? t('ck.none') : st === 'today' ? t('ck.today') : t('ck.days', { d: daysAgo(ts) }); };
  function paintCk() {
    const s = store.get();
    ckMine.textContent = `${t('ck.mine')}: ${when(s.myCheckin)}`;
    ckList.replaceChildren(...s.friends.map((f) => {
      const ts = s.checkins[f.uid] || 0; const st = checkinState(ts);
      return h('div', { class: `ck-row ${st}`, dataset: { uid: f.uid, st } },
        h('strong', { class: 'person-name', text: f.n }), h('span', { class: 'muted small', text: when(ts) }),
        st === 'quiet' ? h('span', { class: 'ck-warn small', text: t('ck.quiet', { d: daysAgo(ts) }) }) : '');
    }));
  }
  root.append(h('section', { class: 'page page-safety' },
    h('h1', { class: 'page-title', text: `🛡️ ${t('sf.title')}` }),
    h('div', { class: 'panel', id: 'ck-panel' }, h('h2', { text: `😊 ${t('ck.title')}` }), h('p', { class: 'muted small', text: t('ck.desc') }), ckBtn, ckMine, ckList),
    h('div', { class: 'panel' }, h('h2', { text: t('sf.trustedTitle') }), h('p', { class: 'muted small', text: t('sf.trustedDesc', { n: SAFETY.MAX_TRUSTED }) }), trustedBox),
    h('div', { class: 'panel' }, h('h2', { text: t('sf.tripTitle') }), tripBox),
    h('div', { class: 'panel' }, h('h2', { text: t('sf.sosTitle') }), h('p', { class: 'muted small', text: t('sf.sosNote') }), sosBtn),
    h('a', { class: 'btn btn-plain btn-sm', href: '#/profile', text: `← ${t('adm.back')}` })));

  function paintTrusted() {
    const s = store.get();
    if (!s.friends.length) { trustedBox.replaceChildren(h('p', { class: 'muted', id: 'sf-nofriends', text: t('sf.noFriends') })); return; }
    const sel = new Set(s.safety.trusted);
    trustedBox.replaceChildren(...s.friends.map((f) => {
      const cb = h('input', { type: 'checkbox', checked: sel.has(f.uid), dataset: { uid: f.uid } });
      cb.addEventListener('change', () => {
        const cur = new Set(store.get().safety.trusted);
        if (cb.checked) { if (cur.size >= SAFETY.MAX_TRUSTED) { cb.checked = false; return; } cur.add(f.uid); } else cur.delete(f.uid);
        actions.safetySetTrusted([...cur]);
      });
      return h('label', { class: 'chk-inline sf-friend' }, cb, h('span', { class: 'person-name', text: f.n }));
    }));
  }

  function paintTrip() {
    const tr = store.get().safety.trip;
    if (!tr) {
      const place = h('input', { class: 'input', type: 'text', id: 'sf-place', maxlength: SAFETY.PLACE_MAX, placeholder: t('sf.place'), 'aria-label': t('sf.place'), value: prefill?.place || '' });
      const at = h('input', { class: 'input', type: 'datetime-local', id: 'sf-at', 'aria-label': t('sf.when'), value: local(new Date(prefill?.at || Date.now() + 3600000)) });
      tripBox.replaceChildren(
        h('p', { class: 'muted small', text: t('sf.tripDesc') }), place, at,
        prefill?.dest ? h('p', { class: 'muted small', text: `📍 ${t('sf.autoArrive')}` }) : '',
        h('button', { class: 'btn btn-primary btn-block', type: 'button', id: 'sf-start', text: t('sf.start'), onclick: async () => { const ok = await actions.tripStart({ place: place.value, at: new Date(at.value).getTime(), dest: prefill?.dest }); if (ok) prefill = null; } }));
      return;
    }
    tripBox.replaceChildren(
      h('div', { class: 'sf-trip', id: 'sf-active' }, h('strong', { text: `📍 ${tr.place}` }), h('span', { class: 'muted small', text: `🕒 ${fmt(tr.at)}` }),
        h('span', { class: 'pill', text: tr.home ? `🏠 ${t('sf.stHome')}` : tr.arrived ? `✅ ${t('sf.stArrived')}` : `⏳ ${t('sf.stGoing')}` })),
      h('div', { class: 'sf-actions' },
        h('button', { class: 'btn btn-primary', type: 'button', id: 'sf-arrive', disabled: Boolean(tr.arrived), text: `📍 ${t('sf.arrive')}`, onclick: () => actions.tripMark('arrive') }),
        h('button', { class: 'btn btn-primary', type: 'button', id: 'sf-home', disabled: Boolean(tr.home), text: `🏠 ${t('sf.home')}`, onclick: () => actions.tripMark('home') }),
        h('button', { class: 'btn btn-soft', type: 'button', id: 'sf-end', text: t('sf.end'), onclick: () => actions.tripEnd() })),
      h('p', { class: 'muted small', text: t('sf.lateNote', { h: SAFETY.LATE_MS / 3600000 }) }));
  }

  const un = store.subscribe(['friends', 'safety'], () => { paintTrusted(); paintTrip(); });
  const un2 = store.subscribe(['friends', 'checkins', 'myCheckin'], paintCk);
  paintTrusted(); paintTrip(); paintCk(); actions.checkinLoad();
  return { unmount() { un(); un2(); } };
}
