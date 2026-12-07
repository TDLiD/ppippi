// 운영자 화면 (v3.16.0): 신고 검토 · 사진 검수 · 제한 목록
// 접근 제어의 최종 방어선은 Firebase 규칙(auth.token.admin === true). 이 화면은 클레임이 없으면 아무것도 읽지 못한다.
import { h, setText } from '../../utils/dom.js';
import { store } from '../../core/state.js';
import { actions } from '../../core/actions.js';
import { formatAgo } from '../../utils/geo.js';
import { t } from '../../i18n/index.js';

export function mount(root) {
  let tab = 'reports';
  let data = null;
  let alive = true;
  const body = h('div', { class: 'adm-body' });
  const tabs = ['reports', 'photos', 'limited'].map((k) => h('button', { type: 'button', class: 'seg', role: 'tab', dataset: { tab: k }, onclick: () => { tab = k; paint(); } }));
  const bar = h('div', { class: 'toolbar' }, h('div', { class: 'segmented', role: 'tablist' }, tabs));
  const wrap = h('section', { class: 'page page-admin' },
    h('h1', { class: 'page-title', text: `🛡️ ${t('adm.title')}` }),
    h('a', { class: 'btn btn-plain btn-sm', href: '#/profile', text: `← ${t('adm.back')}` }),
    bar, body);
  root.append(wrap);

  const short = (uid) => String(uid).slice(0, 8);
  const pending = () => (data?.reports || []).filter((r) => !data.reviews[r.id]);
  const reporterCount = (target) => new Set((data?.reports || []).filter((r) => r.target === target).map((r) => r.by)).size;

  async function load() {
    const d = await actions.adminLoad();
    if (!alive) return;
    if (d) data = d;
    paint();
  }
  async function act(fn) { await fn(); await load(); }

  function reportCard(r) {
    const c = r.c || {};
    const mod = data.moderation[r.target]?.state || '';
    const n = reporterCount(r.target);
    return h('div', { class: 'panel adm-card adm-report', dataset: { id: r.id, target: r.target } },
      h('div', { class: 'adm-head' },
        h('strong', { text: `${c.n || t('adm.unknown')} · ${short(r.target)}` }),
        h('span', { class: 'chip', text: t('adm.reporters', { n }) }),
        mod ? h('span', { class: `chip adm-mod ${mod}`, text: t(`adm.state.${mod}`) }) : ''),
      h('p', { class: 'adm-why', text: `“${r.why}” · ${formatAgo(r.t)} · ${c.src || ''}` }),
      c.b ? h('p', { class: 'muted small', text: c.b }) : '',
      c.ph ? h('p', { class: 'muted small', text: `📷 ${t('adm.usesPhoto')}` }) : '',
      (r.m || []).length ? h('div', { class: 'adm-msgs' }, (r.m || []).map((m) => h('p', { class: 'small', text: `💬 ${m.x}` }))) : '',
      h('div', { class: 'adm-actions' },
        h('button', { class: 'btn btn-soft btn-sm', type: 'button', dataset: { act: 'dismiss' }, text: t('adm.dismiss'), onclick: () => act(() => actions.adminResolveReport(r.id, 'dismissed')) }),
        h('button', { class: 'btn btn-soft btn-sm', type: 'button', dataset: { act: 'review' }, text: t('adm.limit'), onclick: () => act(async () => { await actions.adminSetModeration(r.target, 'review'); await actions.adminResolveReport(r.id, 'actioned'); }) }),
        h('button', { class: 'btn btn-danger btn-sm', type: 'button', dataset: { act: 'suspend' }, text: t('adm.suspend'), onclick: () => act(async () => { await actions.adminSetModeration(r.target, 'suspended'); await actions.adminResolveReport(r.id, 'actioned'); }) })));
  }

  function photoCard(p) {
    const img = h('img', { class: 'adm-photo', alt: '', width: 96, height: 96 });
    actions.getPhoto(p.uid).then((d) => { if (d) img.src = d; else img.alt = t('adm.noPhoto'); }).catch(() => {});
    return h('div', { class: 'panel adm-card adm-photo-card', dataset: { uid: p.uid } },
      img,
      h('div', { class: 'adm-main' }, h('strong', { text: short(p.uid) }), h('span', { class: 'muted small', text: formatAgo(p.t) })),
      h('div', { class: 'adm-actions' },
        h('button', { class: 'btn btn-primary btn-sm', type: 'button', dataset: { act: 'photo-ok' }, text: t('adm.approve'), onclick: () => act(() => actions.adminPhoto(p.uid, 'approve')) }),
        h('button', { class: 'btn btn-danger btn-sm', type: 'button', dataset: { act: 'photo-rm' }, text: t('adm.removePhoto'), onclick: () => act(() => actions.adminPhoto(p.uid, 'remove')) })));
  }

  function limitedCard([uid, m]) {
    return h('div', { class: 'panel adm-card adm-limited', dataset: { uid } },
      h('div', { class: 'adm-main' }, h('strong', { text: short(uid) }), h('span', { class: `chip adm-mod ${m.state}`, text: t(`adm.state.${m.state}`) })),
      h('div', { class: 'adm-actions' },
        h('button', { class: 'btn btn-soft btn-sm', type: 'button', dataset: { act: 'clear' }, text: t('adm.clear'), onclick: () => act(() => actions.adminSetModeration(uid, 'clear')) })));
  }

  function paint() {
    if (!store.get().isAdmin) { body.replaceChildren(h('div', { class: 'empty', id: 'admin-denied', text: t('adm.denied') })); bar.hidden = true; return; }
    bar.hidden = false;
    const rp = pending(); const lim = Object.entries(data?.moderation || {});
    const counts = { reports: rp.length, photos: data?.photos.length || 0, limited: lim.length };
    tabs.forEach((b) => { const k = b.dataset.tab; setText(b, `${t(`adm.tab.${k}`)} ${counts[k]}`); b.setAttribute('aria-selected', String(k === tab)); b.classList.toggle('on', k === tab); });
    const list = tab === 'reports' ? rp.map(reportCard) : tab === 'photos' ? (data?.photos || []).map(photoCard) : lim.map(limitedCard);
    body.replaceChildren(...(list.length ? list : [h('div', { class: 'empty', id: 'admin-empty', text: t('adm.empty') })]));
  }

  const unsub = store.subscribe(['isAdmin'], () => { if (store.get().isAdmin && !data) load(); else paint(); });
  paint();
  if (store.get().isAdmin) load();
  return { unmount() { alive = false; unsub(); } };
}
