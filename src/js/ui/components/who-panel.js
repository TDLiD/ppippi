// 지도 접속자 패널(좌측 하단): "반경 내" 와 "국가별" 두 탭. 각 행에 프로필 정보를 모두 보여 준다.
//  · 반경 내: store.nearby(필터·반경이 이미 적용됨, 거리 있음) — 거리순
//  · 국가별: actions.loadOnlineAll() (위치와 무관, 모든 국가) — 국가별로 묶어서 표시, 상단 선택기로 한 나라만 보기
import { qlineEl } from '../qline.js';
import { parseQ } from '../../services/qcard.js';
import { h } from '../../utils/dom.js';
import { store } from '../../core/state.js';
import { actions } from '../../core/actions.js';
import { COUNTRY_CODES, COUNTRY_LIMITS, INTEREST_BY_ID, LANGUAGES, LIMITS, STATUS_BY_ID } from '../../config/constants.js';
import { flagOf } from '../../utils/country.js';
import { formatAgo, formatDistance } from '../../utils/geo.js';
import { t, interestLabel } from '../../i18n/index.js';
import { avatarEl } from '../avatar.js';
import { genderEl } from '../gender.js';
import { verifiedEl } from '../verified.js';

const LANG_LABEL = Object.fromEntries(LANGUAGES.map((l) => [l.id, l.label]));

function row(p, { onLocate }, ctx) {
  const s = store.get();
  const cur = Date.now();
  const hasChat = s.chats.some((c) => c.w === p.uid);
  const waved = Boolean(s.sentWaves[p.uid] && cur - s.sentWaves[p.uid] < LIMITS.WAVE_COOLDOWN_MS);
  const st = p.s && STATUS_BY_ID[p.s] && !(p.sx && p.sx <= cur) ? STATUS_BY_ID[p.s] : null;
  const interests = String(p.i || '').split(',').map((id) => INTEREST_BY_ID[id]).filter(Boolean);
  const langs = String(p.l || '').split(',').map((id) => LANG_LABEL[id]).filter(Boolean);
  const hasPos = typeof p.dist === 'number';
  const age = typeof p.t === 'number' ? cur - p.t : Infinity;
  const gdText = p.gd === 'm' || p.gd === 'f' ? t(`gender.${p.gd}`) : '';
  const chatBtn = h('button', {
    class: 'btn btn-primary btn-sm', type: 'button', dataset: { act: 'who-chat' }, disabled: !hasChat && waved,
    text: hasChat ? t('person.chat') : waved ? t('map.chatSent') : t('map.chatReq'),
    onclick: () => { if (hasChat) location.hash = `#/chat/${actions.chatIdWith(p.uid)}`; else actions.wave(p); },
  });
  return h('article', { class: 'who-row', dataset: { uid: p.uid, gd: p.gd || '', cc: p.cc || '' } },
    avatarEl(p.e, 'avatar who-av', p.uid),
    h('div', { class: 'who-main' },
      h('div', { class: 'who-top' },
        h('strong', { class: 'who-name', text: p.n || t('person.noName') }), genderEl(p.gd), verifiedEl(p.pv === true, { label: true }),
        gdText && h('span', { class: 'who-gd', text: gdText }),
        h('span', { class: `who-live ${age <= 2 * 60 * 1000 ? 'on' : ''}`, title: formatAgo(p.t) }),
        h('span', { class: 'spacer' }),
        h('span', { class: 'who-ago muted small', text: Number.isFinite(age) ? formatAgo(p.t) : '' })),
      h('div', { class: 'who-pills' },
        p.cc && h('span', { class: 'pill pill-cty', text: `${flagOf(p.cc)} ${t(`cty.${p.cc}`)}` }),
        h('span', { class: 'pill', text: hasPos ? `📍 ${formatDistance(p.dist)}` : `📍 ${t('who.noLoc')}` }),
        st && h('span', { class: 'pill pill-status', text: `${st.icon} ${t(`status.${p.s}`)}` })),
      langs.length > 0 && h('div', { class: 'who-langs small muted', text: `🗣 ${langs.join(' · ')}` }),
      interests.length > 0 && h('div', { class: 'tags' }, interests.map((x) => h('span', { class: 'tag', text: `${x.icon} ${interestLabel(x.id, x.label)}` }))),
      h('p', { class: `who-bio small${p.b ? '' : ' muted'}`, text: p.b || t('person.noBio') }),
      qlineEl(p.q),
      h('div', { class: 'who-acts' },
        hasPos && h('button', { class: 'btn btn-soft btn-sm', type: 'button', dataset: { act: 'who-locate' }, text: `🗺 ${t('who.locate')}`, onclick: () => { if (window.innerWidth < 700) ctx?.close?.(); onLocate?.(p.uid); } }),
        chatBtn)));
}

/** onLocate(uid): 지도에서 그 사용자를 보여 준다 */
export function createWhoPanel({ onLocate, onOnline } = {}) {
  let open = false;
  let tab = 'near'; // near | cty
  let ctyPick = ''; // '' = 모든 국가
  let online = []; // 국가별 접속자(전체)
  let loading = false;
  let failed = false;
  let timer = null;
  let dead = false;
  let self = null;
  let pendingPick = '';
  let query = ''; // v5.4.0: 검색어(닉네임·소개·관심사·언어·국가)

  const countNear = h('b', { class: 'who-n' });
  const countCty = h('b', { class: 'who-n' });
  const pill = h('button', { class: 'who-open', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'who-panel' }, h('span', { class: 'who-ico', text: '👥' }), h('span', { class: 'who-lbl', text: t('who.open') }), countNear, h('span', { class: 'who-sep', text: '·' }), countCty);
  const tabNear = h('button', { class: 'seg', type: 'button', role: 'tab', dataset: { whotab: 'near' } }, t('who.tabNear'), ' ', countNear.cloneNode());
  const tabCty = h('button', { class: 'seg', type: 'button', role: 'tab', dataset: { whotab: 'cty' } }, t('who.tabCty'), ' ', countCty.cloneNode());
  const closeBtn = h('button', { class: 'icon-btn who-close', type: 'button', 'aria-label': t('who.close'), text: '✕' });
  const ctyNames = COUNTRY_CODES.map((cc) => [cc, t(`cty.${cc}`)]).sort((a, b) => a[1].localeCompare(b[1]));
  const ctySel = h('select', { class: 'select select-sm', 'aria-label': t('ctry.pick'), id: 'who-country' }, [h('option', { value: '', text: `🌐 ${t('ctry.all')}` })]);
  ctySel.addEventListener('change', () => { ctyPick = ctySel.value; paintList(); });
  const list = h('div', { class: 'who-list', role: 'list' });
  const body = h('div', { class: 'who-body' });
  const panel = h('section', { class: 'who-panel', id: 'who-panel', hidden: true, 'aria-label': t('who.title') },
    h('header', { class: 'who-head' }, h('strong', { text: `👥 ${t('who.title')}` }), closeBtn),
    h('div', { class: 'segmented who-tabs', role: 'tablist' }, tabNear, tabCty),
    ctySel, list);
  const el = h('div', { class: 'map-who' }, panel, pill);

  function setOpen(v) {
    open = v;
    panel.hidden = !v;
    pill.hidden = v;
    pill.setAttribute('aria-expanded', String(v));
    if (v) { paintList(); loadOnline(); }
  }
  pill.addEventListener('click', () => setOpen(true));
  closeBtn.addEventListener('click', () => setOpen(false));
  for (const b of [tabNear, tabCty]) b.addEventListener('click', () => { tab = b.dataset.whotab; paintList(); });

  const norm = (x) => String(x ?? '').toLowerCase().normalize('NFC');
  function haystack(p) {
    const ints = String(p.i || '').split(',').map((id) => INTEREST_BY_ID[id]).filter(Boolean).map((x) => `${x.label} ${interestLabel(x.id, x.label)}`).join(' ');
    const langs = String(p.l || '').split(',').map((id) => LANG_LABEL[id]).filter(Boolean).join(' ');
    return norm(`${p.n || ''} ${p.b || ''} ${ints} ${langs} ${p.cc || ''} ${p.cc ? t(`cty.${p.cc}`) : ''} ${p.q || ''}`);
  }
  /** 검색어의 모든 단어가 들어 있어야 일치(공백 구분). 빈 검색어는 전부 통과 */
  const matches = (p) => { if (!query) return true; const hay = haystack(p); return query.split(/\s+/).every((w) => hay.includes(w)); };
  function nearList() {
    const st = store.get();
    const located = st.nearby.filter((p) => typeof p.dist === 'number' && matches(p)).slice().sort((a, b) => a.dist - b.dist);
    const seen = new Set(located.map((p) => p.uid));
    return located.concat(st.nearOnline.filter((p) => !seen.has(p.uid) && matches(p))); // v6.0.2: 위치 없이 접속 중인 같은 나라 사람도 함께(거리 표시 없음)
  }
  function ctyList() { return (ctyPick ? online.filter((p) => p.cc === ctyPick) : online).filter(matches); }

  function paintCounts() {
    const n = nearList().length, c = online.filter(matches).length;
    for (const node of el.querySelectorAll('.who-n')) node.textContent = node.closest('[data-whotab="cty"]') || node === countCty ? String(c) : String(n);
  }
  function paintList() {
    if (dead) return;
    paintCounts();
    for (const b of [tabNear, tabCty]) b.setAttribute('aria-selected', String(b.dataset.whotab === tab));
    ctySel.hidden = tab !== 'cty';
    if (!open) return;
    if (tab === 'near') {
      const rows = nearList();
      list.replaceChildren(...(rows.length ? rows.map((p) => row(p, { onLocate }, self)) : [h('p', { class: 'who-empty muted', text: query ? t('who.emptySearch', { q: query }) : t('who.emptyNear') })]));
      return;
    }
    // 국가별: 국가 선택기 옵션(인원) 갱신 + 국가별 그룹
    const counts = new Map();
    for (const p of online) if (matches(p)) counts.set(p.cc, (counts.get(p.cc) || 0) + 1);
    const want = pendingPick || ctySel.value; if (counts.size) pendingPick = '';
    ctySel.replaceChildren(h('option', { value: '', text: `🌐 ${t('ctry.all')} (${online.filter(matches).length})` }), ...ctyNames.filter(([cc]) => counts.has(cc)).map(([cc, n]) => h('option', { value: cc, text: `${flagOf(cc)} ${n} (${counts.get(cc)})` })));
    ctySel.value = counts.has(want) ? want : '';
    ctyPick = ctySel.value;
    const rows = ctyList();
    if (!rows.length) { list.replaceChildren(h('p', { class: 'who-empty muted', text: loading ? t('who.loading') : failed ? t('who.failed') : query ? t('who.emptySearch', { q: query }) : t('who.emptyCty') })); return; }
    const groups = new Map();
    for (const p of rows) { if (!groups.has(p.cc)) groups.set(p.cc, []); groups.get(p.cc).push(p); }
    const order = [...groups.keys()].sort((a, b) => groups.get(b).length - groups.get(a).length || (a < b ? -1 : 1));
    list.replaceChildren(...order.flatMap((cc) => [
      h('h3', { class: 'who-group', dataset: { cc }, text: `${flagOf(cc)} ${t(`cty.${cc}`)} · ${t('who.people', { n: groups.get(cc).length })}` }),
      ...groups.get(cc).map((p) => row(p, { onLocate }, self)),
    ]));
  }

  async function loadOnline() {
    if (dead || loading) return;
    loading = true; failed = false;
    try { online = await actions.loadOnlineAll(); onOnline?.(online); } catch (e) { failed = true; console.warn('[who] online load failed', e); }
    loading = false;
    paintList();
  }
  const unsub = store.subscribe(['nearby', 'nearOnline', 'chats', 'sentWaves', 'blocked'], () => { if (open && tab === 'near') paintList(); else paintCounts(); });
  let tickN = 0; // 열려 있으면 30초마다, 닫혀 있어도(지구본 핀 갱신용) 60초마다 새로 불러온다
  timer = setInterval(() => { tickN += 1; if (!document.hidden && (open || tickN % 2 === 0)) loadOnline(); }, COUNTRY_LIMITS.POLL_MS);
  loadOnline(); // 처음 한 번은 열기 전에도 불러 와서 버튼에 인원을 보여 준다
  paintList();

  self = {
    el,
    isOpen: () => open,
    close: () => setOpen(false),
    /** 검색어 설정(열려 있지 않으면 연다). 반환: 반경 내 일치 목록(거리순) */
    setQuery(q, { openPanel = true } = {}) { query = norm(q).trim(); if (openPanel && query && !open) setOpen(true); else paintList(); return nearList(); },
    /** 국가별 탭에서 한 나라만 보기 */
    showCountry(cc) { tab = 'cty'; pendingPick = cc || ''; setOpen(true); paintList(); },
    destroy() { dead = true; clearInterval(timer); unsub(); },
  };
  return self;
}
