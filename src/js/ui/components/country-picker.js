// 내 국가 검색·선택(v6.3.0): 250개 가까운 목록에서 스크롤로 찾는 대신 이름(현재 언어·영어)이나 국가 코드로 검색해 고른다.
// 값은 숨은 입력(#pf-country)에 국가 코드(없으면 '')로 보관 → 기존 저장 로직은 그대로 .value 를 읽는다. 외부 문자열은 textContent 로만 넣는다.
import { h } from '../../utils/dom.js';
import { t, getLang } from '../../i18n/index.js';
import { COUNTRY_CODES } from '../../config/constants.js';
import { flagOf } from '../../utils/country.js';

export const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** items: [{cc,name,en}] 에서 q 와 맞는 것만(이름 시작 → 이름 포함 → 영어명 → 코드 순). q 가 비면 전부 */
export function filterCountries(items, q) {
  const nq = norm(q);
  if (!nq) return items;
  const rank = (x) => {
    const n = norm(x.name); const e = norm(x.en);
    if (n.startsWith(nq)) return 0; if (e.startsWith(nq)) return 1; if (x.cc.toLowerCase() === nq) return 2;
    if (n.includes(nq)) return 3; if (e.includes(nq)) return 4; return -1;
  };
  return items.map((x) => [x, rank(x)]).filter(([, r]) => r >= 0).sort((a, b) => a[1] - b[1] || a[0].name.localeCompare(b[0].name)).map(([x]) => x);
}

export function buildCountryItems(lang = getLang()) {
  let en = null; try { en = new Intl.DisplayNames(['en'], { type: 'region' }); } catch { /* 미지원: 영어명 없이 */ }
  return COUNTRY_CODES.map((cc) => ({ cc, name: t(`cty.${cc}`), en: en?.of(cc) || '' })).sort((a, b) => a.name.localeCompare(b.name, lang));
}

export function createCountryPicker({ value = '', onChange } = {}) {
  const items = buildCountryItems(); const byCc = new Map(items.map((x) => [x.cc, x]));
  const label = (cc) => (cc && byCc.has(cc) ? `${flagOf(cc)} ${byCc.get(cc).name}` : '');
  const store = h('input', { type: 'hidden', id: 'pf-country', value });
  const input = h('input', { class: 'input cp-input', type: 'text', id: 'pf-country-q', role: 'combobox', 'aria-expanded': 'false', 'aria-controls': 'pf-country-list', 'aria-autocomplete': 'list', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: t('ctry.search'), 'aria-label': t('ctry.myc') });
  const list = h('ul', { class: 'cp-list', id: 'pf-country-list', role: 'listbox', hidden: true });
  const clear = h('button', { class: 'cp-clear', type: 'button', 'aria-label': t('ctry.none'), title: t('ctry.none'), text: '✕', hidden: true });
  const el = h('div', { class: 'cp' }, h('div', { class: 'cp-box' }, input, clear), list, store);
  let open = false; let cur = -1; let shown = [];

  const sync = () => { input.value = label(store.value); clear.hidden = !store.value; };
  const close = () => { open = false; list.hidden = true; input.setAttribute('aria-expanded', 'false'); cur = -1; sync(); };
  const choose = (cc) => { const changed = store.value !== cc; store.value = cc; close(); if (changed) onChange?.(cc); };
  function paint() {
    const q = input.value === label(store.value) ? '' : input.value; // 선택된 값을 그대로 보여 주는 중이면 전체 목록
    shown = filterCountries(items, q);
    const rows = [{ cc: '', name: t('ctry.none') }, ...shown];
    list.replaceChildren(...(shown.length || !q ? rows : [{ cc: '', name: t('ctry.none') }]).map((x, i) => h('li', { class: `cp-item${x.cc === store.value ? ' sel' : ''}`, role: 'option', 'aria-selected': String(x.cc === store.value), dataset: { cc: x.cc, i: String(i) }, text: x.cc ? `${flagOf(x.cc)} ${x.name}` : x.name })));
    if (!shown.length && q) list.append(h('li', { class: 'cp-empty muted', role: 'presentation', text: t('ctry.noMatch') }));
    cur = -1;
  }
  function show() { if (!open) { open = true; list.hidden = false; input.setAttribute('aria-expanded', 'true'); } paint(); }
  const move = (d) => { const its = [...list.querySelectorAll('.cp-item')]; if (!its.length) return; cur = (cur + d + its.length) % its.length; its.forEach((n, i) => n.classList.toggle('on', i === cur)); its[cur].scrollIntoView?.({ block: 'nearest' }); };

  input.addEventListener('focus', () => { input.select(); show(); });
  input.addEventListener('input', () => { open = false; show(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); if (!open) show(); move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (!open) show(); move(-1); }
    else if (e.key === 'Enter') { if (!open) return; e.preventDefault(); const n = list.querySelectorAll('.cp-item')[cur >= 0 ? cur : (norm(input.value) && shown.length ? 1 : -1)]; if (n) choose(n.dataset.cc); }
    else if (e.key === 'Escape') { if (open) { e.preventDefault(); close(); } }
  });
  // 목록 항목을 누르면 입력칸이 포커스를 잃기 전에 선택되도록 pointerdown 에서 처리(모바일 키보드·blur 경쟁 방지)
  list.addEventListener('pointerdown', (e) => { const li = e.target.closest?.('.cp-item'); if (li) { e.preventDefault(); choose(li.dataset.cc); } });
  clear.addEventListener('click', () => { choose(''); });
  input.addEventListener('blur', () => setTimeout(close, 120));
  sync();
  return { el, get value() { return store.value; }, set value(v) { store.value = v || ''; sync(); }, input, store };
}
