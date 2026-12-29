// 근처 목록 화면: 반경 선택 → 거리순 카드 리스트. 키 기반 DOM 재사용 + rAF 배치 렌더로 CPU 최소화.
import { h, reconcile, setText } from '../../utils/dom.js';
import { store } from '../../core/state.js';
import { actions } from '../../core/actions.js';
import { INTERESTS, LANGUAGES, LIMITS, PRESETS, RADII_M, COUNTRY_CODES, COUNTRY_ALL, STATUSES } from '../../config/constants.js';
import { flagOf } from '../../utils/country.js';
import { FRESH_FILTERS, isDefaultFilters, passesFilters } from '../../services/filters.js';
import { t, presetName, interestLabel } from '../../i18n/index.js';
import { formatAgo, formatRadius } from '../../utils/geo.js';
import { rafOnce } from '../../utils/throttle.js';
import { createPersonCard, updatePersonCard } from '../components/person-card.js';
import { confirmSheet, openSheet } from '../sheet.js';
import { openReportSheet } from '../report-sheet.js';
import { toast } from '../toast.js';
import { avatarText } from '../avatar.js';
import { createDailyPicks } from '../components/daily-picks.js';
import { pageHero } from '../components/page-hero.js';
import { createHeroDeck } from '../components/hero-deck.js';
import { load, save } from '../../utils/storage.js';

export function mount(root) {
  const cache = new Map();

  const chips = RADII_M.map((m) => h('button', { type: 'button', class: 'seg', role: 'radio', dataset: { radius: m }, text: formatRadius(m) }));
  // 정렬 선택지는 범위(내 주변/국가별)에 따라 다르다 — 국가별 목록에는 거리가 없다
  const SORT_BY_SCOPE = {
    nearby: [['closest', t('sort.closest')], ['recommended', t('sort.recommended')], ['interests', t('sort.interests')], ['recent', t('sort.recent')]],
    country: [['recommended', t('sort.recommended')], ['interests', t('sort.interests')], ['recent', t('ctry.sortRecent')], ['country', t('ctry.sortCountry')]],
  };
  const sortSel = h('select', { class: 'select select-sm', id: 'sort-select', 'aria-label': t('sort.label') });
  let sortScope = '';
  function paintSortOptions(scope) {
    if (sortScope === scope) return;
    sortScope = scope;
    sortSel.replaceChildren(...SORT_BY_SCOPE[scope].map(([v, label]) => h('option', { value: v, text: label })));
  }
  sortSel.addEventListener('change', () => actions.setSort(sortSel.value));
  // 범위 전환(내 주변 | 국가별 접속자) + 국가 선택(전체 포함)
  const scopeBtns = [['nearby', t('ctry.tab_near')], ['country', t('ctry.tab_cty')]].map(([k, label]) => h('button', { type: 'button', class: 'seg', role: 'radio', dataset: { scope: k }, text: label }));
  const scopeBar = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': t('ctry.scopeLabel') }, scopeBtns);
  const countryNames = COUNTRY_CODES.map((cc) => [cc, t(`cty.${cc}`)]).sort((a, b) => a[1].localeCompare(b[1]));
  const countryOptions = () => [h('option', { value: COUNTRY_ALL, text: `🌐 ${t('ctry.all')}` }), ...countryNames.map(([cc, n]) => h('option', { value: cc, text: `${flagOf(cc)} ${n}` }))];
  const countrySel = h('select', { class: 'select', id: 'country-select', 'aria-label': t('ctry.pick') }, countryOptions());
  countrySel.addEventListener('change', () => actions.setCountry(countrySel.value));
  const ctyChips = h('div', { class: 'cty-chips', role: 'group', 'aria-label': t('ctry.pick') });
  let chipSig = '';
  function paintChips(s) {
    const show = s.scope === 'country' && s.country === COUNTRY_ALL && s.countryCounts.length > 0;
    ctyChips.hidden = !show;
    if (!show) return;
    const total = s.countryCounts.reduce((a, [, n]) => a + n, 0);
    const sig = `${s.countryPick}|${s.countryCounts.join(',')}`;
    if (sig === chipSig) return;
    chipSig = sig;
    const chip = (cc, label, n) => h('button', { class: 'chip', type: 'button', dataset: { cty: cc }, 'aria-checked': String(s.countryPick === cc), text: `${label} ${n}`, onclick: () => actions.setCountryPick(cc) });
    ctyChips.replaceChildren(chip('', `🌐 ${t('ctry.all')}`, total), ...s.countryCounts.map(([cc, n]) => chip(cc, `${flagOf(cc)} ${t(`cty.${cc}`)}`, n)));
  }
  const countryBar = h('div', { class: 'countrybar', hidden: true }, countrySel, ctyChips);
  const fltCountry = h('select', { class: 'select select-sm', 'aria-label': t('ctry.filterCountry'), dataset: { flt: 'country' } }, [h('option', { value: '', text: `🌐 ${t('ctry.all')}` }), ...countryNames.map(([cc, n]) => h('option', { value: cc, text: `${flagOf(cc)} ${n}` }))]);
  const fresh = h('select', { class: 'select select-sm', 'aria-label': t('flt.fresh'), dataset: { flt: 'fresh' } }, FRESH_FILTERS.map((k) => h('option', { value: k, text: t(`flt.fresh.${k}`) })));
  const langSel = h('select', { class: 'select select-sm', 'aria-label': t('flt.lang'), dataset: { flt: 'lang' } }, [h('option', { value: '', text: t('flt.anyLang') }), ...LANGUAGES.map((l) => h('option', { value: l.id, text: l.label }))]);
  const intSel = h('select', { class: 'select select-sm', 'aria-label': t('flt.interest'), dataset: { flt: 'interest' } }, [h('option', { value: '', text: t('flt.anyInterest') }), ...INTERESTS.map((i) => h('option', { value: i.id, text: `${i.icon} ${interestLabel(i.id)}` }))]);
  const purposeSel = h('select', { class: 'select select-sm', 'aria-label': t('flt.purpose'), dataset: { flt: 'purpose' } }, [h('option', { value: '', text: `🎯 ${t('flt.anyPurpose')}` }), ...STATUSES.filter((x) => x.open).map((x) => h('option', { value: x.id, text: `${x.icon} ${t(`status.${x.id}`)}` }))]);
  const activeChk = h('input', { type: 'checkbox', dataset: { flt: 'active' } });
  const activeLbl = h('label', { class: 'chk-inline' }, activeChk, h('span', { text: t('flt.active') }));
  const verChk = h('input', { type: 'checkbox', dataset: { flt: 'verified' } });
  const verLbl = h('label', { class: 'chk-inline' }, verChk, h('span', { text: `✔ ${t('flt.verified')}` }));
  const resetBtn = h('button', { class: 'btn btn-soft btn-sm', type: 'button', dataset: { act: 'fltReset' }, text: t('flt.reset'), hidden: true });
  const filterBar = h('div', { class: 'filterbar', role: 'group', 'aria-label': t('flt.title') }, fresh, purposeSel, langSel, intSel, fltCountry, activeLbl, verLbl, resetBtn);
  for (const el of [fresh, purposeSel, langSel, intSel, fltCountry]) el.addEventListener('change', () => actions.setFilter({ [el.dataset.flt]: el.value }));
  activeChk.addEventListener('change', () => actions.setFilter({ active: activeChk.checked }));
  verChk.addEventListener('change', () => actions.setFilter({ verified: verChk.checked }));
  // v6.21.0: 휴대폰·태블릿에서는 필터를 접어 두고 사람 목록이 먼저 보이게 한다(PC 는 왼쪽 열에 항상 펼침)
  let fltOpen = false;
  const fltBtn = h('button', { class: 'btn btn-soft btn-sm flt-toggle', type: 'button', id: 'flt-toggle', 'aria-expanded': 'false', onclick: () => { fltOpen = !fltOpen; filterBar.classList.toggle('open', fltOpen); fltBtn.setAttribute('aria-expanded', String(fltOpen)); } });
  const countFilters = (f) => [f.fresh && f.fresh !== 'any', f.purpose, f.lang, f.interest, f.country, f.active, f.verified].filter(Boolean).length;
  const refreshBtn = h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('nb.refresh'), dataset: { act: 'refresh' }, text: '↻' });
  const statusText = h('span', { class: 'status-text' });
  const ghost = h('span', { class: 'pill pill-ghost', text: t('nb.hidden'), hidden: true });
  const gate = h('div', { class: 'panel gate', hidden: true });
  const skeleton = h('div', { class: 'list', hidden: true }, [1, 2, 3].map(() => h('div', { class: 'card skeleton', 'aria-hidden': 'true' })));
  const list = h('div', { class: 'list', hidden: true });
  // v6.0.0: 목록 | 카드(스와이프) 보기 전환 — 선택은 이 기기에 기억
  let viewMode = load('prefs', {}).nbView === 'cards' ? 'cards' : 'list';
  const modeBtns = [['list', t('nb.viewList')], ['cards', t('nb.viewCards')]].map(([k, label]) => h('button', { type: 'button', class: 'seg', role: 'radio', dataset: { view: k }, text: label, onclick: () => { viewMode = k; save('prefs', { ...load('prefs', {}), nbView: k }); render(); } }));
  const modeBar = h('div', { class: 'segmented seg-view', role: 'radiogroup', 'aria-label': t('nb.viewLabel') }, modeBtns);
  const deck = createHeroDeck({
    onWave: (p) => actions.wave(p),
    onChat: (p) => { location.hash = `#/chat/${actions.chatIdWith(p.uid)}`; },
    onMore: (p) => onMore(p),
  });
  // v6.21.0: 카드는 PAGE 장씩만 그린다. 끝에 가까워지면 자동으로, 또는 단추로 더 본다
  const PAGE = 20; let shown = PAGE; let shownKey = '';
  const moreBtn = h('button', { class: 'btn btn-soft btn-block nb-more', type: 'button', id: 'nb-more', hidden: true, onclick: () => { shown += PAGE; render(); } });
  const moreIo = typeof IntersectionObserver === 'function' ? new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting) && !moreBtn.hidden) { shown += PAGE; render(); } }, { rootMargin: '500px' }) : null;
  const empty = h('div', { class: 'empty', hidden: true });
  // v6.0.2: 같은 나라에서 접속 중이지만 위치를 올리지 않은 사람 + 내 위치 게시 상태 안내
  const onlineHead = h('h2', { class: 'nb-online-title', hidden: true });
  const onlineList = h('div', { class: 'list', hidden: true });
  const onlineCache = new Map();
  const pubBox = h('div', { class: 'note note-info pub-note', role: 'status', hidden: true });
  const errBox = h('div', { class: 'note note-error', hidden: true });
  const nudgeKey = 'ppippi.verNudge';
  const nudgeSeen = () => { try { return localStorage.getItem(nudgeKey) === '1'; } catch { return false; } };
  const nudge = h('div', { class: 'note note-info ver-nudge', hidden: true, role: 'note' },
    h('span', { text: `✔ ${t('nb.verifyNudge')}` }),
    h('a', { class: 'btn btn-soft btn-sm', href: '#/profile', text: t('nb.verifyGo') }),
    h('button', { class: 'btn btn-plain btn-sm', type: 'button', dataset: { act: 'nudgeOff' }, text: t('common.close') }));
  const autoBox = h('div', { class: 'note note-info auto-radius', hidden: true, role: 'status' });

  const daily = createDailyPicks();
  const radioBar = h('div', { class: 'toolbar radiobar' }, h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': t('nb.radius') }, chips));
  root.append(
    h('section', { class: 'page page-nearby' },
      pageHero('nearby'),
      // v6.14.0: PC(≥1000px)는 왼쪽 '오늘의 추천·필터' 열 + 오른쪽 목록 열의 2단. 모바일·태블릿 세로에서는 래퍼가 display:contents 라 예전과 똑같다
      h('div', { class: 'nb-side' },
        daily.el,
        h('a', { class: 'panel ev-link', id: 'ev-link', href: '#/events' }, h('strong', { text: `🗓️ ${t('ev.title')}` }), h('span', { class: 'muted small', text: t('ev.linkSub') })),
        h('div', { class: 'toolbar scopebar' }, scopeBar),
        radioBar,
        countryBar,
        fltBtn,
        filterBar),
      h('div', { class: 'nb-main' },
        h('div', { class: 'statusline' }, statusText, ghost, modeBar, sortSel, refreshBtn),
        errBox, pubBox, autoBox, nudge, gate, skeleton, deck.el, list, moreBtn, empty, onlineHead, onlineList),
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
    const denied = s.locStatus === 'denied';
    const ua = navigator.userAgent || '';
    const os = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1) ? 'Ios' : /Android/i.test(ua) ? 'Android' : 'Desktop';
    gate.replaceChildren(
      h('div', { class: 'gate-icon', 'aria-hidden': 'true', text: denied ? '🔒' : '📍' }),
      h('h2', { text: denied ? t('nb.deniedTitle') : t('nb.tellLoc') }),
      h('p', { class: 'muted', text: denied ? t('nb.deniedWhy') : msg }),
      denied && h('ol', { class: 'gate-steps' }, h('li', { text: t(`nb.how${os}`) })),
      h('button', { class: 'btn btn-primary', type: 'button', dataset: { act: 'locate' }, disabled: asking, text: asking ? t('nb.checking') : denied ? t('nb.retry') : t('nb.useLoc') }),
      denied && h('button', { class: 'btn btn-soft', type: 'button', dataset: { act: 'gate-country' }, text: t('nb.toCountry'), onclick: () => actions.setScope('country') }),
      h('p', { class: 'muted small', text: t('nb.orPick') }),
      h('div', { class: 'chips center-row' }, PRESETS.map((p) => h('button', { class: 'chip', type: 'button', dataset: { preset: p.id }, text: presetName(p) }))),
    );
  }

  const render = rafOnce(() => {
    const s = store.get();
    const inCty = s.scope === 'country';
    paintSortOptions(inCty ? 'country' : 'nearby');
    const shownSort = inCty ? (s.sort === 'closest' ? 'recent' : s.sort) : (s.sort === 'country' ? 'closest' : s.sort); // 범위에 없는 정렬은 가장 가까운 대응 항목으로 표시
    if (sortSel.value !== shownSort) sortSel.value = shownSort;
    scopeBtns.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.scope === s.scope)));
    radioBar.hidden = inCty;
    countryBar.hidden = !inCty;
    paintChips(s);
    fltCountry.hidden = inCty;
    if (countrySel.value !== s.country) countrySel.value = s.country;
    fltCountry.value = s.filters.country || '';
    chips.forEach((b) => b.setAttribute('aria-checked', String(Number(b.dataset.radius) === s.radius)));

    const locOk = inCty || s.locStatus === 'ok'; // 국가별 목록은 위치 권한이 필요 없다
    const items = inCty ? s.countryUsers : s.nearby;
    const status = inCty ? s.countryStatus : s.nearbyStatus;
    const errMsg = inCty ? s.countryError : s.nearbyError;
    gate.hidden = locOk;
    if (!locOk) renderGate(s);
    ghost.hidden = s.visible;
    fresh.value = s.filters.fresh; langSel.value = s.filters.lang; purposeSel.value = s.filters.purpose || ''; intSel.value = s.filters.interest; activeChk.checked = s.filters.active; verChk.checked = Boolean(s.filters.verified);
    resetBtn.hidden = isDefaultFilters(s.filters);
    const nf = countFilters(s.filters); setText(fltBtn, `⚙️ ${t('flt.title')}${nf ? ` · ${nf}` : ''}`);

    const loading = locOk && status === 'loading' && items.length === 0;
    skeleton.hidden = !loading;
    const cardsOn = viewMode === 'cards' && locOk;
    modeBtns.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.view === viewMode)));
    list.hidden = !locOk || cardsOn;
    if (cardsOn) deck.update(inCty ? items : [...items, ...s.nearOnline.filter((p) => passesFilters(p, s.filters)).slice(0, Math.max(0, LIMITS.MAX_RESULTS - items.length))], ctxOf); else deck.hide();
    errBox.hidden = !(locOk && status === 'error');
    if (!errBox.hidden) setText(errBox, t('nb.error', { e: errMsg }));

    const sk = `${s.scope}|${s.country}|${s.radius}|${s.sort}|${JSON.stringify(s.filters)}`; if (sk !== shownKey) { shownKey = sk; shown = PAGE; }
    const left = items.length - shown;
    moreBtn.hidden = !locOk || cardsOn || left <= 0;
    if (!moreBtn.hidden) { setText(moreBtn, t('nb.more', { n: left })); moreIo?.unobserve(moreBtn); moreIo?.observe(moreBtn); }
    if (locOk && !cardsOn) {
      reconcile(list, items.slice(0, shown), {
        key: (p) => p.uid,
        create: (p) => { const el = createPersonCard(); updatePersonCard(el, p, ctxOf(s, p)); return el; },
        update: (el, p) => updatePersonCard(el, p, ctxOf(s, p)),
      }, cache);
    }

    // 위치 없이 접속 중인 사람(내 주변 범위에서만) — 목록 아래에 함께
    const extras = !inCty && locOk && left <= 0 ? s.nearOnline.filter((p) => passesFilters(p, s.filters)).slice(0, Math.max(0, LIMITS.MAX_RESULTS - s.nearby.length)) : []; // 화면 카드 수 상한(성능) 안에서만
    onlineHead.hidden = !extras.length; onlineList.hidden = !extras.length;
    if (extras.length) {
      setText(onlineHead, t('nb.onlineT', { n: extras.length }));
      reconcile(onlineList, extras, { key: (p) => p.uid, create: (p) => { const el = createPersonCard(); updatePersonCard(el, p, ctxOf(s, p)); return el; }, update: (el, p) => updatePersonCard(el, p, ctxOf(s, p)) }, onlineCache);
    } else { onlineCache.clear(); if (onlineList.firstChild) onlineList.replaceChildren(); }
    // 내 위치 게시 상태: 정상이 아니면 이유와 해결 버튼을 보여 준다
    const lp = s.locPub; const bad = lp && lp.st !== 'ok' ? lp : null;
    pubBox.hidden = !bad;
    if (bad) {
      const k = `${bad.st}|${bad.err}`;
      if (pubBox.dataset.k !== k) {
        pubBox.dataset.k = k;
        pubBox.replaceChildren(h('span', { text: `📡 ${t(`pub.${bad.st}`)}${bad.err ? ` (${bad.err})` : ''}` }),
          bad.st === 'manual' || bad.st === 'nogps' || bad.st === 'error' ? h('button', { class: 'btn btn-soft btn-sm', type: 'button', dataset: { act: 'locate' }, text: t('pub.fix') }) : null);
      }
    }

    const expanded = !inCty && locOk && s.autoRadius && s.radiusAuto && s.radiusAuto > s.radius;
    autoBox.hidden = !(expanded || (!inCty && locOk && !s.autoRadius));
    if (!autoBox.hidden) {
      const k = expanded ? `e${s.radius}>${s.radiusAuto}` : 'off';
      if (autoBox.dataset.k !== k) {
        autoBox.dataset.k = k;
        const km = (m) => `${m / 1000}km`;
        autoBox.replaceChildren(
          h('span', { text: expanded ? t('nb.autoT', { from: km(s.radius), to: km(s.radiusAuto) }) : t('nb.autoOffMsg') }),
          h('button', { class: 'btn btn-soft btn-sm', type: 'button', dataset: { act: expanded ? 'autoOff' : 'autoOn' }, text: expanded ? t('nb.autoOff') : t('nb.autoOn') }),
        );
      }
    }
    nudge.hidden = !(locOk && !inCty && s.user && !s.user.phone && !s.user.anonymous && !nudgeSeen());
    const isEmpty = locOk && !loading && items.length === 0 && status !== 'error' && status !== 'idle';
    empty.hidden = !isEmpty;
    const emptyKey = inCty ? (s.country === COUNTRY_ALL ? 'cA' : 'c1') : 'n';
    if (isEmpty && empty.dataset.k !== emptyKey) { empty.replaceChildren(); empty.dataset.k = emptyKey; }
    if (isEmpty && !empty.firstChild) {
      if (inCty) empty.append(h('div', { class: 'empty-icon', 'aria-hidden': 'true', text: '🌍' }), h('p', { class: 'muted', text: t(s.country === COUNTRY_ALL ? 'ctry.emptyAll' : 'ctry.empty') }));
      else empty.append(
        h('div', { class: 'empty-icon', 'aria-hidden': 'true', text: '🌱' }),
        h('h3', { text: t('nb.emptyT') }),
        h('p', { class: 'muted', text: t('nb.emptyD') }),
        h('button', { class: 'btn btn-soft', type: 'button', dataset: { act: 'invite' }, text: t('nb.invite') }),
        h('h4', { class: 'empty-alt-t', text: t('nb.altT') }),
        h('div', { class: 'empty-alt' },
          h('a', { class: 'btn btn-soft', href: '#/events', text: t('nb.altEv') }),
          h('button', { class: 'btn btn-soft', type: 'button', dataset: { act: 'altCountry' }, text: t('nb.altInt') }),
        ),
        h('p', { class: 'muted small', text: t('nb.altCityD') }),
        h('div', { class: 'chips center-row' }, PRESETS.map((p) => h('button', { class: 'chip', type: 'button', dataset: { preset: p.id }, text: presetName(p) }))),
      );
    }

    if (locOk) {
      const at = inCty ? s.countryAt : s.updatedAt;
      const label = status === 'refreshing' || status === 'loading' ? t('nb.updating') : at ? t('nb.updated', { ago: formatAgo(at) }) : '';
      setText(statusText, `${inCty ? t('ctry.count', { n: items.length }) : t('nb.count', { n: items.length })}${label ? ` · ${label}` : ''}`);
    } else {
      setText(statusText, '');
    }
  });

  async function onMore(person) {
    openSheet({
      title: `${avatarText(person.e)} ${person.n}`.trim(),
      actions: [
        { label: t('common.report'), run: () => openReportSheet(person.uid, 'nearby') },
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
    if (btn.dataset.scope) return actions.setScope(btn.dataset.scope);
    if (btn.dataset.radius) return actions.setRadius(Number(btn.dataset.radius));
    if (btn.dataset.preset) return actions.useManualLocation(btn.dataset.preset);
    const act = btn.dataset.act;
    if (act === 'fltReset') return actions.setFilter({ fresh: 'any', lang: '', interest: '', active: false, country: '', verified: false });
    if (act === 'locate') return actions.locate();
    if (act === 'refresh' && store.get().scope === 'country') return actions.refreshCountry();
    if (act === 'refresh') return actions.refreshNearby().then((ok) => { if (ok === false) toast(t('nb.later')); });
    if (act === 'nudgeOff') { try { localStorage.setItem(nudgeKey, '1'); } catch { /* 무시 */ } nudge.hidden = true; return undefined; }
    if (act === 'invite') return invite();
    if (act === 'altCountry') return actions.setScope('country');
    if (act === 'autoOff') return actions.setAutoRadius(false);
    if (act === 'autoOn') return actions.setAutoRadius(true);
    const card = btn.closest('.person');
    if (!card) return;
    const cur = store.get();
    const person = (cur.scope === 'country' ? cur.countryUsers : [...cur.nearby, ...cur.nearOnline]).find((p) => p.uid === card.dataset.uid);
    if (!person) return;
    if (act === 'wave') actions.wave(person);
    else if (act === 'chat') location.hash = `#/chat/${actions.chatIdWith(person.uid)}`;
    else if (act === 'more') onMore(person);
  };
  root.addEventListener('click', onClick);

  const unsub = store.subscribe(['nearOnline', 'locPub', 'scope', 'country', 'countryUsers', 'countryCounts', 'countryPick', 'countryStatus', 'countryError', 'countryAt', 'nearby', 'nearbyStatus', 'nearbyError', 'radius', 'radiusAuto', 'autoRadius', 'locStatus', 'locError', 'visible', 'chats', 'sentWaves', 'updatedAt', 'sort', 'filters', 'user'], render);
  const tick = setInterval(render, 20000); // "N분 전" 갱신
  render();

  return {
    unmount() {
      moreIo?.disconnect(); daily.destroy(); deck.destroy();
      root.removeEventListener('click', onClick);
      unsub();
      clearInterval(tick);
      cache.clear(); onlineCache.clear();
    },
  };
}
