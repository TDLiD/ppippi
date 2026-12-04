// 근처 목록 화면: 반경 선택 → 거리순 카드 리스트. 키 기반 DOM 재사용 + rAF 배치 렌더로 CPU 최소화.
import { h, reconcile, setText } from '../../utils/dom.js';
import { store } from '../../core/state.js';
import { actions } from '../../core/actions.js';
import { INTERESTS, LANGUAGES, LIMITS, PRESETS, RADII_M, REPORT_REASONS, SORTS } from '../../config/constants.js';
import { FRESH_FILTERS, isDefaultFilters } from '../../services/filters.js';
import { t, presetName, interestLabel } from '../../i18n/index.js';
import { formatAgo, formatRadius } from '../../utils/geo.js';
import { rafOnce } from '../../utils/throttle.js';
import { createPersonCard, updatePersonCard } from '../components/person-card.js';
import { confirmSheet, openSheet } from '../sheet.js';
import { toast } from '../toast.js';
import { avatarText } from '../avatar.js';

export function mount(root) {
  const cache = new Map();

  const chips = RADII_M.map((m) => h('button', { type: 'button', class: 'seg', role: 'radio', dataset: { radius: m }, text: formatRadius(m) }));
  const sortSel = h('select', { class: 'select select-sm', id: 'sort-select', 'aria-label': t('sort.label') }, SORTS.map((k) => h('option', { value: k, text: t(`sort.${k}`) })));
  sortSel.addEventListener('change', () => actions.setSort(sortSel.value));
  const fresh = h('select', { class: 'select select-sm', 'aria-label': t('flt.fresh'), dataset: { flt: 'fresh' } }, FRESH_FILTERS.map((k) => h('option', { value: k, text: t(`flt.fresh.${k}`) })));
  const langSel = h('select', { class: 'select select-sm', 'aria-label': t('flt.lang'), dataset: { flt: 'lang' } }, [h('option', { value: '', text: t('flt.anyLang') }), ...LANGUAGES.map((l) => h('option', { value: l.id, text: l.label }))]);
  const intSel = h('select', { class: 'select select-sm', 'aria-label': t('flt.interest'), dataset: { flt: 'interest' } }, [h('option', { value: '', text: t('flt.anyInterest') }), ...INTERESTS.map((i) => h('option', { value: i.id, text: `${i.icon} ${interestLabel(i.id)}` }))]);
  const activeChk = h('input', { type: 'checkbox', dataset: { flt: 'active' } });
  const activeLbl = h('label', { class: 'chk-inline' }, activeChk, h('span', { text: t('flt.active') }));
  const resetBtn = h('button', { class: 'btn btn-soft btn-sm', type: 'button', dataset: { act: 'fltReset' }, text: t('flt.reset'), hidden: true });
  const filterBar = h('div', { class: 'filterbar', role: 'group', 'aria-label': t('flt.title') }, fresh, langSel, intSel, activeLbl, resetBtn);
  for (const el of [fresh, langSel, intSel]) el.addEventListener('change', () => actions.setFilter({ [el.dataset.flt]: el.value }));
  activeChk.addEventListener('change', () => actions.setFilter({ active: activeChk.checked }));
  const refreshBtn = h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('nb.refresh'), dataset: { act: 'refresh' }, text: '↻' });
  const statusText = h('span', { class: 'status-text' });
  const ghost = h('span', { class: 'pill pill-ghost', text: t('nb.hidden'), hidden: true });
  const gate = h('div', { class: 'panel gate', hidden: true });
  const skeleton = h('div', { class: 'list', hidden: true }, [1, 2, 3].map(() => h('div', { class: 'card skeleton', 'aria-hidden': 'true' })));
  const list = h('div', { class: 'list', hidden: true });
  const empty = h('div', { class: 'empty', hidden: true });
  const errBox = h('div', { class: 'note note-error', hidden: true });

  root.append(
    h('section', { class: 'page' },
      h('div', { class: 'toolbar' },
        h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': t('nb.radius') }, chips),
      ),
      filterBar,
      h('div', { class: 'statusline' }, statusText, ghost, sortSel, refreshBtn),
      errBox, gate, skeleton, list, empty,
    ),
  );

  const ctxOf = (s, p) => ({
    chat: s.chats.some((c) => c.w === p.uid),
    waved: Boolean(s.sentWaves[p.uid] && Date.now() - s.sentWaves[p.uid] < LIMITS.WAVE_COOLDOWN_MS),
  });

  function renderGate(s) {
    const key = `${s.locStatus}|${s.locError}`;
    if (gate.dataset.key === key) return;
    gate.dataset.key = key;
    const asking = s.locStatus === 'asking';
    const msg = {
      idle: t('nb.idle'),
      asking: t('nb.asking'),
      denied: t('nb.denied'),
      unavailable: s.locError || t('nb.unavailable'),
    }[s.locStatus] ?? '';
    gate.replaceChildren(
      h('div', { class: 'gate-icon', 'aria-hidden': 'true', text: '📍' }),
      h('h2', { text: t('nb.tellLoc') }),
      h('p', { class: 'muted', text: msg }),
      h('button', { class: 'btn btn-primary', type: 'button', dataset: { act: 'locate' }, disabled: asking, text: asking ? t('nb.checking') : t('nb.useLoc') }),
      h('p', { class: 'muted small', text: t('nb.orPick') }),
      h('div', { class: 'chips center-row' }, PRESETS.map((p) => h('button', { class: 'chip', type: 'button', dataset: { preset: p.id }, text: presetName(p) }))),
    );
  }

  const render = rafOnce(() => {
    const s = store.get();
    if (sortSel.value !== s.sort) sortSel.value = s.sort;
    chips.forEach((b) => b.setAttribute('aria-checked', String(Number(b.dataset.radius) === s.radius)));

    const locOk = s.locStatus === 'ok';
    gate.hidden = locOk;
    if (!locOk) renderGate(s);
    ghost.hidden = s.visible;
    fresh.value = s.filters.fresh; langSel.value = s.filters.lang; intSel.value = s.filters.interest; activeChk.checked = s.filters.active;
    resetBtn.hidden = isDefaultFilters(s.filters);

    const loading = locOk && s.nearbyStatus === 'loading' && s.nearby.length === 0;
    skeleton.hidden = !loading;
    list.hidden = !locOk;
    errBox.hidden = !(locOk && s.nearbyStatus === 'error');
    if (!errBox.hidden) setText(errBox, t('nb.error', { e: s.nearbyError }));

    if (locOk) {
      reconcile(list, s.nearby, {
        key: (p) => p.uid,
        create: (p) => { const el = createPersonCard(); updatePersonCard(el, p, ctxOf(s, p)); return el; },
        update: (el, p) => updatePersonCard(el, p, ctxOf(s, p)),
      }, cache);
    }

    const isEmpty = locOk && !loading && s.nearby.length === 0 && s.nearbyStatus !== 'error' && s.nearbyStatus !== 'idle';
    empty.hidden = !isEmpty;
    if (isEmpty && !empty.firstChild) {
      empty.append(
        h('div', { class: 'empty-icon', 'aria-hidden': 'true', text: '🌱' }),
        h('h3', { text: t('nb.emptyT') }),
        h('p', { class: 'muted', text: t('nb.emptyD') }),
        h('button', { class: 'btn btn-soft', type: 'button', dataset: { act: 'invite' }, text: t('nb.invite') }),
      );
    }

    if (locOk) {
      const label = s.nearbyStatus === 'refreshing' || s.nearbyStatus === 'loading' ? t('nb.updating') : s.updatedAt ? t('nb.updated', { ago: formatAgo(s.updatedAt) }) : '';
      setText(statusText, `${t('nb.count', { n: s.nearby.length })}${label ? ` · ${label}` : ''}`);
    } else {
      setText(statusText, '');
    }
  });

  async function onMore(person) {
    openSheet({
      title: `${avatarText(person.e)} ${person.n}`.trim(),
      actions: [
        { label: t('common.report'), run: () => openSheet({ title: t('report.title'), actions: REPORT_REASONS.map((r) => ({ label: t(`rr.${r}`), run: () => actions.report(person.uid, r) })) }) },
        { label: t('common.blockDo'), danger: true, run: async () => {
          if (await confirmSheet({ title: t('block.confirmTitle', { name: person.n }), message: t('block.msgList'), confirmLabel: t('common.block'), danger: true })) actions.block(person.uid);
        } },
      ],
    });
  }

  async function invite() {
    const url = location.origin + location.pathname;
    try {
      if (navigator.share) await navigator.share({ title: 'ppippi', text: t('app.tagline'), url });
      else { await navigator.clipboard.writeText(url); toast(t('nb.copied'), 'ok'); }
    } catch { /* 사용자가 취소 */ }
  }

  const onClick = (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.dataset.radius) return actions.setRadius(Number(btn.dataset.radius));
    if (btn.dataset.preset) return actions.useManualLocation(btn.dataset.preset);
    const act = btn.dataset.act;
    if (act === 'fltReset') return actions.setFilter({ fresh: 'any', lang: '', interest: '', active: false });
    if (act === 'locate') return actions.locate();
    if (act === 'refresh') return actions.refreshNearby().then((ok) => { if (ok === false) toast(t('nb.later')); });
    if (act === 'invite') return invite();
    const card = btn.closest('.person');
    if (!card) return;
    const person = store.get().nearby.find((p) => p.uid === card.dataset.uid);
    if (!person) return;
    if (act === 'wave') actions.wave(person);
    else if (act === 'chat') location.hash = `#/chat/${actions.chatIdWith(person.uid)}`;
    else if (act === 'more') onMore(person);
  };
  root.addEventListener('click', onClick);

  const unsub = store.subscribe(['nearby', 'nearbyStatus', 'nearbyError', 'radius', 'locStatus', 'locError', 'visible', 'chats', 'sentWaves', 'updatedAt', 'sort', 'filters'], render);
  const tick = setInterval(render, 20000); // "N분 전" 갱신
  render();

  return {
    unmount() {
      root.removeEventListener('click', onClick);
      unsub();
      clearInterval(tick);
      cache.clear();
    },
  };
}
