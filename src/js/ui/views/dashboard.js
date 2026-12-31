// 대시보드(v5.1.0): 로그인 후 첫 화면. "지금 내 주변·친구·메시지·안전 상태"를 한 화면에서 파악한다.
// 구성: 3D 레이더 히어로(Snap Map 의 '내 주변 실시간 존재감') · KPI 타일 5개 · 오늘의 추천(Tinder/Bumble 식 하루 5명)
//       · 활동(받은 인사/최근 대화) · 안전 서클(Life360 식 상태 요약) · 프로필 완성도 링(Apple 링 식) · 퀵 액션(Swarm 식 체크인).
// 성능: 노드를 한 번 만들고 값이 바뀐 곳만 갱신한다. 3D/애니메이션은 CSS transform·opacity 만 쓰고 prefers-reduced-motion 이면 멈춘다.
import { h, setText } from '../../utils/dom.js';
import { store } from '../../core/state.js';
import { fetchWeather } from '../../services/placeinfo.js';
import { mountWeatherFx } from '../weather-fx.js';
import { actions } from '../../core/actions.js';
import { rafOnce } from '../../utils/throttle.js';
import { t } from '../../i18n/index.js';
import { formatDistance, formatAgo, formatClock } from '../../utils/geo.js';
import { avatarEl } from '../avatar.js';
import { createDailyPicks } from '../components/daily-picks.js';
import { createPlaceInfo } from '../components/place-info.js';
import { buildTodo } from '../../services/todo.js';
import { boltPick, boltWhen } from '../../services/bolt.js';
import { createAttendCard } from '../components/attendance-card.js';
import { createDeck, deckAllowed } from '../deck.js';
import { createVerifyBanner } from '../components/verify-banner.js';
import { maskText, maskEnabled } from '../../services/profanity.js';
import { parseM } from '../../services/plan.js';

const MAX_PINS = 12;
const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

// uid → 0..1 (같은 사람은 항상 같은 방향에 찍힌다. 정확한 위치가 아니라 '거리 감각'만 보여 준다)
function hash01(s) { let x = 2166136261; for (let i = 0; i < s.length; i += 1) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return ((x >>> 0) % 10007) / 10007; }
/** 겹친 핀을 서로 밀어내 클릭 가능하게 한다(결정적: 같은 입력 → 같은 배치). 점 사이 최소 간격 MIN(단위원 기준), 원 안(0.94)에 가둔다 */
function spread(pts, MIN = 0.24) {
  const p = pts.map((x) => [x[0], x[1]]);
  for (let it = 0; it < 40; it += 1) {
    let moved = false;
    for (let i = 0; i < p.length; i += 1) for (let j = i + 1; j < p.length; j += 1) {
      let dx = p[j][0] - p[i][0]; let dy = p[j][1] - p[i][1]; let d = Math.hypot(dx, dy);
      if (d >= MIN) continue;
      if (d < 1e-6) { dx = Math.cos(i * 2.4 + j); dy = Math.sin(i * 2.4 + j); d = 1; }
      const push = (MIN - d) / 2 + 0.002; const ux = dx / d; const uy = dy / d;
      p[i][0] -= ux * push; p[i][1] -= uy * push; p[j][0] += ux * push; p[j][1] += uy * push; moved = true;
    }
    for (const q of p) { const r = Math.hypot(q[0], q[1]); if (r > 0.94) { q[0] *= 0.94 / r; q[1] *= 0.94 / r; } }
    if (!moved) break;
  }
  return p;
}
// v6.15.2: 히어로 배경 — 매일 바뀌는 무료 사진(Picsum = Unsplash 라이선스, 키 불필요). 날짜(현지)를 seed 로 쓰므로 하루 동안은 같은 사진, 다음 날 새 사진.
export const dailyBgUrl = (d = new Date()) => {
  const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return `https://picsum.photos/seed/ppippi-${ymd}/1200/600.webp`;
};
const greetKey = () => { const hr = new Date().getHours(); return hr < 5 ? 'night' : hr < 12 ? 'morning' : hr < 18 ? 'afternoon' : 'evening'; };

/** 숫자 카운트업(처음 한 번만). 모션 줄이기면 즉시 표시 */
function countTo(el, to) {
  const target = Number(to) || 0;
  const from = Number(el.dataset.v ?? 0);
  el.dataset.v = String(target);
  if (reduced() || from === target) { el.textContent = String(target); return; }
  const t0 = performance.now(); const dur = 650;
  const step = (now) => {
    const k = Math.min(1, (now - t0) / dur); const e = 1 - (1 - k) ** 3;
    el.textContent = String(Math.round(from + (target - from) * e));
    if (k < 1 && el.isConnected) requestAnimationFrame(step); else el.textContent = String(target);
  };
  requestAnimationFrame(step);
}

export function mount(root) {
  const unWx = mountWeatherFx(root, { getMe: () => store.get().me, fetchW: fetchWeather, fixed: true }); // v6.12.9: 위치 날씨 배경
  const page = h('section', { class: 'page page-dash', id: 'dash-page' });
  root.append(page);
  let dead = false;
  let eventsInfo = null; // { n, next } | 'err' | null
  let boltList = null; // v6.10.0 오늘의 번개: 앞으로 3시간 이내 시작하는 모임(null = 아직 못 읽음)

  // ───────── 히어로: 인사 + 상태 칩 + 3D 레이더 ─────────
  const greet = h('h1', { class: 'dh-title' });
  const sub = h('p', { class: 'dh-sub' });
  const chips = h('div', { class: 'dh-chips' });
  const cta = h('button', { class: 'btn btn-primary btn-sm dh-cta', type: 'button', hidden: true });
  const pins = h('div', { class: 'dr-pins' });
  const radarCount = h('strong', { class: 'dr-count' });
  const radarCap = h('span', { class: 'dr-cap' });
  const disc = h('div', { class: 'dr-disc', 'aria-hidden': 'true' },
    h('i', { class: 'dr-ring r1' }), h('i', { class: 'dr-ring r2' }), h('i', { class: 'dr-ring r3' }), h('i', { class: 'dr-axis' }), h('i', { class: 'dr-sweep' }), h('i', { class: 'dr-me' }));
  const radar = h('div', { class: 'dash-radar', role: 'group' }, h('div', { class: 'dr-stage' }, disc, pins), h('div', { class: 'dr-label' }, radarCount, radarCap));
  const bgImg = h('img', { class: 'dh-bg', alt: '', 'aria-hidden': 'true', decoding: 'async', referrerpolicy: 'no-referrer' });
  const saveData = !!(navigator.connection && navigator.connection.saveData); // 데이터 절약 모드면 사진을 받지 않는다
  if (!saveData) {
    bgImg.addEventListener('load', () => bgImg.classList.add('on'));
    bgImg.addEventListener('error', () => bgImg.remove()); // 오프라인·차단: 기존 그라데이션 그대로
    bgImg.src = dailyBgUrl();
  }
  const bgCredit = h('a', { class: 'dh-credit', href: 'https://picsum.photos', target: '_blank', rel: 'noopener noreferrer', text: 'Photo · Picsum/Unsplash', 'aria-label': 'Daily background photo credit' });
  const hero = h('header', { class: 'dash-hero', 'data-tilt': '' },
    saveData ? null : bgImg, saveData ? null : h('i', { class: 'dh-scrim', 'aria-hidden': 'true' }),
    h('div', { class: 'dh-text' }, h('span', { class: 'dh-kicker', text: 'PPIPPI · TODAY' }), greet, sub, chips, cta),
    radar, h('span', { class: 'ph-shine', 'aria-hidden': 'true' }), saveData ? null : bgCredit);

  // ───────── 지금 할 일 (v5.3.0): 통계보다 먼저 '다음 행동'을 보여 준다 ─────────
  const todoList = h('div', { class: 'dtd-list' });
  const todoCard = h('section', { class: 'panel dash-todo', id: 'dash-todo', 'aria-label': t('todo.title') }, h('h2', { text: `🎯 ${t('todo.title')}` }), todoList);
  // v6.10.0 ⚡ 오늘의 번개: 막연한 채팅보다 '지금 곧 열리는 짧은 모임'으로 실제 만남을 돕는다
  const boltBody = h('div', { class: 'dtd-list' });
  const attCard = createAttendCard();
  const boltCard = h('section', { class: 'panel dash-bolt', id: 'dash-bolt', 'aria-label': t('bolt.title'), hidden: true }, h('h2', { text: `⚡ ${t('bolt.title')}` }), h('p', { class: 'muted small', text: t('bolt.sub') }), boltBody);

  // ───────── KPI 타일 ─────────
  const TILES = [
    { k: 'nearby', ico: '📡', href: '#/nearby', tone: 'cyan' },
    { k: 'friends', ico: '👥', href: '#/friends', tone: 'rose' },
    { k: 'waves', ico: '👋', href: '#/inbox', tone: 'violet' },
    { k: 'reqs', ico: '💌', href: '#/friends', tone: 'gold' },
    { k: 'events', ico: '🎉', href: '#/events', tone: 'mint' },
  ];
  const tileEls = {};
  const tiles = h('nav', { class: 'dash-tiles', 'aria-label': t('dash.kpi') }, TILES.map((x) => {
    const num = h('strong', { class: 'dt-num', text: '0' }); const lab = h('span', { class: 'dt-lab' }); const note = h('small', { class: 'dt-note' });
    const el = h('a', { class: `dash-tile tone-${x.tone}`, href: x.href, 'data-tilt': '', dataset: { k: x.k } }, h('span', { class: 'dt-ico', 'aria-hidden': 'true', text: x.ico }), h('div', { class: 'dt-body' }, num, lab, note));
    tileEls[x.k] = { num, lab, note, el };
    return el;
  }));

  // ───────── 오늘의 추천(기존 컴포넌트 재사용) ─────────
  const picks = createDailyPicks();
  const picksBox = h('div', { class: 'dash-box dash-picks' }, picks.el);

  // ───────── 내 위치 정보(날씨·환율·뉴스) ─────────
  const place = createPlaceInfo();

  // ───────── 활동 ─────────
  const actList = h('div', { class: 'da-list' });
  const actCard = h('section', { class: 'panel dash-card dash-activity', 'data-tilt': '' }, h('h2', { text: t('dash.activity') }), actList);

  // ───────── 안전 서클 ─────────
  const safeRows = h('div', { class: 'ds-rows' });
  const safeCard = h('a', { class: 'panel dash-card dash-safe', href: '#/safety', 'data-tilt': '' }, h('h2', { text: `🛡️ ${t('dash.safety')}` }), safeRows, h('span', { class: 'ds-go', text: `${t('dash.safetyGo')} →` }));

  // ───────── 프로필 완성도 링 ─────────
  const ringNum = h('strong', { class: 'dp-num' }); const ringTip = h('p', { class: 'dp-tip small' });
  const ring = h('div', { class: 'dp-ring', role: 'img' }, h('div', { class: 'dp-in' }, ringNum));
  const profCard = h('a', { class: 'panel dash-card dash-prof', href: '#/profile', 'data-tilt': '' }, h('h2', { text: t('dash.profile') }), h('div', { class: 'dp-row' }, ring, h('div', { class: 'dp-txt' }, ringTip, h('span', { class: 'ds-go', text: `${t('dash.profileGo')} →` }))));

  // ───────── 퀵 액션 ─────────
  const qa = (ico, label, run, id) => h('button', { class: 'dq', type: 'button', id, onclick: run }, h('span', { class: 'dq-ico', 'aria-hidden': 'true', text: ico }), h('span', { class: 'dq-t', text: label }));
  const ghostBtn = qa('🕶️', '', () => { const s = store.get(); actions.setGhost(s.share.m !== 'ghost', 3600000); }, 'dq-ghost');
  const quick = h('section', { class: 'dash-quick', 'aria-label': t('dash.quick') },
    qa('📍', t('dash.qLocate'), () => actions.locate(), 'dq-locate'),
    qa('📌', t('dash.qCheckin'), () => actions.checkinNow(), 'dq-checkin'),
    qa('➕', t('dash.qEvent'), () => { location.hash = '#/events'; }, 'dq-event'),
    ghostBtn,
    qa('🗺️', t('dash.qMap'), () => { location.hash = '#/map'; }, 'dq-map'));

  // v6.15.0: 휴대폰(<640px)에서는 활동·안전 서클·프로필 완성도를 제목 한 줄로 접어 두고, 눌러서 펼친다(CSS 가 접힘을 처리)
  const mqPhone = matchMedia('(max-width: 639.98px)');
  const foldCards = [actCard, safeCard, profCard];
  const foldHeads = foldCards.map((c) => c.querySelector('h2'));
  foldHeads.forEach((hd, i) => {
    const toggle = (e) => { if (!mqPhone.matches) return; e.preventDefault(); const c = foldCards[i]; const on = c.classList.toggle('open'); hd.setAttribute('aria-expanded', String(on)); };
    hd.addEventListener('click', toggle);
    hd.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') toggle(e); });
  });
  const paintFold = () => foldHeads.forEach((hd, i) => {
    if (mqPhone.matches) { hd.tabIndex = 0; hd.setAttribute('role', 'button'); hd.setAttribute('aria-expanded', String(foldCards[i].classList.contains('open'))); }
    else { hd.removeAttribute('tabindex'); hd.removeAttribute('role'); hd.removeAttribute('aria-expanded'); }
  });
  paintFold(); mqPhone.addEventListener?.('change', paintFold);

  const verifyBar = createVerifyBanner(); // v6.12.0: 이메일 가입 후 인증 전에만 보이는 안내 띠
  // v6.23.0: 기능별 화면으로 나눠 자동으로 넘긴다(① 오늘·내 주변 ② 출석·번개 ③ 할 일·추천 ④ 활동·안전·프로필·위치 정보). 모션 줄이기·간단 모드면 예전처럼 한 페이지
  const picksRow = h('div', { class: 'dash-grid' }, picksBox); const trio = h('div', { class: 'dash-trio' }, actCard, safeCard, profCard);
  let deck = null;
  if (deckAllowed()) {
    page.className = 'page deck page-dash-deck'; const foot = h('div', { class: 'deck-foot' });
    deck = createDeck(page, { effect: 'cube', slideClass: 'page page-dash', groups: () => (mqPhone.matches ? [
      { items: [verifyBar.el, hero, tiles, quick, attCard.el] }, { items: [boltCard, todoCard] }, { items: [picksRow, trio] }, { items: [place.el, foot] }] : [
      { items: [verifyBar.el, hero, tiles, quick] }, { items: [attCard.el, boltCard] }, { items: [todoCard, picksRow] }, { items: [trio, place.el, foot] }]) });
  } else page.append(verifyBar.el, hero, attCard.el, todoCard, boltCard, tiles, quick, picksRow, trio, place.el); // v5.3.1: 날씨·뉴스 카드는 맨 아래

  // ───────── 렌더 ─────────
  const sigs = {};
  const once = (k, sig, fn) => { if (sigs[k] === sig) return; sigs[k] = sig; fn(); };

  function paintHero(s) {
    const name = s.profile?.n || '';
    once('greet', `${greetKey()}|${name}|${t('dash.greet.morning')}`, () => setText(greet, t(`dash.greet.${greetKey()}`, { name })));
    const located = s.me && s.locStatus === 'ok';
    const n = s.nearby.length + s.nearOnline.length;
    once('sub', `${located}|${n}|${s.radius}|${s.locStatus}|${s.locError || ''}|${getSig()}`, () => {
      if (located) setText(sub, n ? t('dash.subNear', { n, r: formatDistance(s.radius) }) : t('dash.subNone', { r: formatDistance(s.radius) }));
      else if (s.locStatus === 'asking') setText(sub, t('dash.locAsking'));
      else if (s.locStatus === 'denied') setText(sub, t('dash.locDenied'));
      else setText(sub, s.locStatus === 'unavailable' && s.locError ? `${t('dash.locOff')} (${s.locError})` : t('dash.locOff')); // v6.3.1: 실패 이유(시간 초과/신호 없음 등)를 보여 준다
      cta.hidden = Boolean(located) || s.locStatus === 'asking';
      cta.textContent = s.locStatus === 'denied' ? t('dash.locManual') : t('dash.locOn');
      cta.onclick = () => { if (s.locStatus === 'denied') location.hash = '#/nearby'; else actions.locate(); };
    });
    once('chips', [s.locStatus, s.share.m, s.share.x, s.ghostUntil, s.visible, s.online, s.backendKind, getSig()].join('|'), () => {
      const chip = (cls, text) => h('span', { class: `dh-chip ${cls}`, text });
      const ghost = s.share.m === 'ghost';
      chips.replaceChildren(...[
        chip(located ? 'ok' : s.locStatus === 'denied' ? 'bad' : 'warn', `📍 ${located ? t('dash.chipLocOn') : t('dash.chipLocOff')}`),
        chip(ghost ? 'warn' : s.visible ? 'ok' : 'warn', ghost ? `🕶️ ${t('dash.chipGhost')}` : s.visible ? `👁 ${t('dash.chipVisible')}` : `🙈 ${t('dash.chipHidden')}`),
        chip(s.share.m === 'on' ? 'ok' : s.share.m === 'paused' ? 'warn' : '', s.share.m === 'on' ? `🔗 ${t('dash.chipShareOn')}` : s.share.m === 'paused' ? `⏸ ${t('dash.chipSharePaused')}` : `🔗 ${t('dash.chipShareOff')}`),
        !s.online && chip('bad', `⚠ ${t('common.offline')}`)].filter(Boolean));
    });
    // 레이더
    // 가까운 순으로 정렬한 뒤 거리 전 구간에서 고르게 MAX_PINS 명을 뽑는다(가까운 사람만 한곳에 몰리지 않게)
    const sorted = located ? [...s.nearby].sort((a, b) => a.dist - b.dist) : [];
    const list = sorted.length <= MAX_PINS ? sorted : Array.from({ length: MAX_PINS }, (_, i) => sorted[Math.round((i * (sorted.length - 1)) / (MAX_PINS - 1))]);
    const psig = `${located}|${s.radius}|${list.map((p) => `${p.uid}:${Math.round(p.dist / 100)}:${p.e}`).join(',')}|${n}`;
    once('pins', psig, () => {
      const pos = spread(list.map((p) => { const ang = hash01(p.uid) * Math.PI * 2; const rr = 0.16 + 0.76 * Math.sqrt(Math.min(1, p.dist / Math.max(1, s.radius))); return [Math.cos(ang) * rr, Math.sin(ang) * rr]; }));
      pins.replaceChildren(...list.map((p, i) => {
        const b = h('button', { class: 'dr-pin', type: 'button', 'aria-label': `${p.n || t('person.noName')} · ${formatDistance(p.dist)}`, style: `--x:${(50 + pos[i][0] * 46).toFixed(2)}%;--y:${(50 + pos[i][1] * 46).toFixed(2)}%;--d:${(i * 0.17).toFixed(2)}s`, onclick: () => { location.hash = '#/nearby'; } },
          avatarEl(p.e, 'avatar sm', p.uid), h('i', { class: 'dr-stem', 'aria-hidden': 'true' }));
        return b;
      }));
      radar.dataset.state = located ? (n ? 'live' : 'empty') : 'off';
      setText(radarCount, located ? String(n) : '–');
      setText(radarCap, located ? t('dash.radarCap', { r: formatDistance(s.radius) }) : t('dash.radarOff'));
      radar.setAttribute('aria-label', located ? t('dash.subNear', { n, r: formatDistance(s.radius) }) : t('dash.radarOff'));
    });
  }
  const getSig = () => String(store.get().user?.uid || '') + getLangSig();
  const getLangSig = () => t('dash.kpi');

  function paintTiles(s) {
    const located = Boolean(s.me && s.locStatus === 'ok');
    const sharing = Object.keys(s.friendShares || {}).length;
    const ev = eventsInfo && eventsInfo !== 'err' ? eventsInfo : null;
    const data = {
      nearby: { v: located ? s.nearby.length + s.nearOnline.length : null, lab: t('dash.kNearby'), note: located ? t('dash.kNearbyN', { r: formatDistance(s.radius) }) : t('dash.radarOff') },
      friends: { v: s.friends.length, lab: t('dash.kFriends'), note: sharing ? t('dash.kFriendsN', { n: sharing }) : t('dash.kFriendsZ') },
      waves: { v: s.waves.length, lab: t('dash.kWaves'), note: s.chats.length ? t('dash.kWavesN', { n: s.chats.length }) : t('dash.kWavesZ') },
      reqs: { v: s.friendRequests.length, lab: t('dash.kReqs'), note: s.friendRequests.length ? t('dash.kReqsN') : t('dash.kReqsZ') },
      events: { v: ev ? ev.n : eventsInfo === 'err' ? null : null, lab: t('dash.kEvents'), note: ev?.next ? t('dash.kEventsNext', { t: ev.next }) : (eventsInfo === 'err' || !s.me) ? t('dash.kEventsOff') : t('dash.kEventsZ') },
    };
    for (const [k, d] of Object.entries(data)) {
      const el = tileEls[k];
      once(`tile-${k}`, `${d.v}|${d.lab}|${d.note}`, () => {
        if (d.v == null) { el.num.textContent = '–'; el.num.dataset.v = ''; } else countTo(el.num, d.v);
        setText(el.lab, d.lab); setText(el.note, d.note);
        el.el.classList.toggle('hot', typeof d.v === 'number' && d.v > 0 && (k === 'waves' || k === 'reqs'));
      });
      el.el.hidden = (k === 'friends' || k === 'waves' || k === 'reqs') && d.v === 0; // v5.3.0: 0 이 연달아 보이던 타일은 값이 생길 때만 보인다
    }
    const shown = TILES.filter((x) => !tileEls[x.k].el.hidden);
    tiles.dataset.n = String(shown.length);
    for (const x of TILES) tileEls[x.k].el.classList.toggle('last-odd', shown.length % 2 === 1 && shown.at(-1)?.k === x.k);
  }

  function paintBolt(s) {
    boltCard.hidden = boltList === null;
    if (boltList === null) return;
    const now = Date.now(); const near = boltPick(boltList, s.me, now);
    once('bolt', `${near.map((x) => `${x.id}:${x.at}:${x.m}`).join(',')}|${Math.floor(now / 60000)}|${getSig()}`, () => {
      if (!near.length) { boltBody.replaceChildren(h('a', { class: 'dtd-row', href: '#/events', dataset: { bolt: 'none' } }, h('span', { class: 'dtd-ico', 'aria-hidden': 'true', text: '➕' }), h('span', { class: 'dtd-t', text: t('bolt.none') }), h('span', { class: 'dtd-go', 'aria-hidden': 'true', text: '›' }))); return; }
      boltBody.replaceChildren(...near.map((e) => {
        const w = boltWhen(e.at, now);
        const sub = [e.p, e.dist != null ? formatDistance(e.dist) : '', t('bolt.seats', { n: e.going, m: e.cap })].filter(Boolean).join(' · ');
        return h('a', { class: 'dtd-row', href: '#/events', dataset: { bolt: e.id } }, h('span', { class: 'dtd-ico', 'aria-hidden': 'true', text: '⚡' }),
          h('span', { class: 'dtd-t' }, h('strong', { text: `${w.now ? t('bolt.now') : t(w.h ? 'bolt.inHour' : 'bolt.inMin', { n: w.h || w.m })} · ${String(e.t || '').slice(0, 24)}` }), h('small', { class: 'muted', text: sub })),
          h('span', { class: 'dtd-go', 'aria-hidden': 'true', text: '›' }));
      }));
    });
  }

  function paintTodo(s) {
    const ev = eventsInfo && eventsInfo !== 'err' ? eventsInfo : null;
    const items = buildTodo({ located: Boolean(s.me && s.locStatus === 'ok'), waves: s.waves.length, reqs: s.friendRequests.length, eventsN: ev ? ev.n : null, hasPlan: parseM(s.profile?.m).goals.length > 0, trusted: s.safety?.trusted?.length || 0, friends: s.friends.length });
    once('todo', `${items.map((x) => `${x.id}:${x.n ?? ''}`).join(',')}|${getSig()}`, () => {
      todoList.replaceChildren(...items.map((x) => {
        const body = [h('span', { class: 'dtd-ico', 'aria-hidden': 'true', text: x.ico }), h('span', { class: 'dtd-t', text: t(x.key, { n: x.n }) }), h('span', { class: 'dtd-go', 'aria-hidden': 'true', text: '›' })];
        return x.act ? h('button', { class: 'dtd-row', type: 'button', dataset: { todo: x.id }, onclick: () => actions[x.act]?.() }, body) : h('a', { class: 'dtd-row', href: x.href, dataset: { todo: x.id } }, body);
      }));
    });
  }

  function paintActivity(s) {
    const w = s.waves.slice(0, 3); const c = [...s.chats].sort((a, b) => (b.t || 0) - (a.t || 0)).slice(0, 3);
    once('act', JSON.stringify([w.map((x) => [x.from, x.t]), c.map((x) => [x.id, x.t, x.l]), getSig()]), () => {
      const rows = [];
      for (const x of w) {
        rows.push(h('div', { class: 'da-row' }, avatarEl(x.e, 'avatar sm', x.from), h('div', { class: 'da-main' }, h('strong', { class: 'person-name', text: x.n || t('person.noName') }), h('small', { text: `👋 ${t('dash.waveFrom')} · ${formatAgo(x.t)}` })),
          h('button', { class: 'btn btn-primary btn-sm', type: 'button', text: t('dash.accept'), onclick: (e) => { e.currentTarget.disabled = true; actions.acceptWave(x); } })));
      }
      for (const x of c) {
        rows.push(h('a', { class: 'da-row link', href: `#/chat/${x.id}` }, avatarEl(x.e, 'avatar sm', x.w), h('div', { class: 'da-main' }, h('strong', { class: 'person-name', text: x.n || t('person.noName') }), h('small', { text: x.l ? (maskEnabled() ? maskText(String(x.l)) : String(x.l)).slice(0, 40) : t('dash.chatEmpty') })), h('small', { class: 'da-time', text: x.t ? formatAgo(x.t) : '' })));
      }
      if (!rows.length) rows.push(h('p', { class: 'muted small da-empty', text: t('dash.activityEmpty') }));
      actList.replaceChildren(...rows);
    });
  }

  function paintSafety(s) {
    const tr = s.safety?.trusted?.length || 0; const trip = s.safety?.trip;
    once('safe', [tr, trip?.eta, trip?.to, s.share.m, s.share.x, s.myCheckin, s.ghostUntil, getSig()].join('|'), () => {
      const row = (ico, text, ok) => h('div', { class: `ds-row${ok ? ' ok' : ''}` }, h('span', { 'aria-hidden': 'true', text: ico }), h('span', { text }));
      safeRows.replaceChildren(
        row(tr ? '✅' : '⚠️', tr ? t('dash.safeTrusted', { n: tr }) : t('dash.safeNoTrusted'), tr > 0),
        row(trip ? '🧭' : '•', trip ? t('dash.safeTrip', { t: trip.eta ? formatClock(trip.eta) : '' }) : t('dash.safeNoTrip'), Boolean(trip)),
        row(s.share.m === 'on' ? '🔗' : '•', s.share.m === 'on' ? t('dash.chipShareOn') : s.share.m === 'ghost' ? t('dash.chipGhost') : t('dash.chipShareOff'), s.share.m === 'on'),
        row(s.myCheckin ? '📌' : '•', s.myCheckin ? t('dash.safeCheckin', { t: formatAgo(s.myCheckin) }) : t('dash.safeNoCheckin'), Boolean(s.myCheckin)));
    });
  }

  function paintProfile(s) {
    const p = s.profile || {};
    const fields = [['n', p.n], ['e', p.e], ['b', p.b], ['i', p.i], ['q', p.q], ['l', p.l], ['gd', p.gd], ['cc', p.cc]];
    const done = fields.filter(([, v]) => v).length; const pct = Math.round((done / fields.length) * 100);
    once('prof', `${pct}|${getSig()}`, () => {
      ring.style.setProperty('--p', String(pct)); ring.setAttribute('aria-label', `${t('dash.profile')} ${pct}%`);
      setText(ringNum, `${pct}%`);
      const miss = fields.find(([, v]) => !v);
      const hint = { b: 'dash.tipBio', i: 'dash.tipInterest', q: 'dash.tipQ', l: 'dash.tipLang', gd: 'dash.tipGender', cc: 'dash.tipCountry', e: 'dash.tipAvatar', n: 'dash.tipName' }[miss?.[0]];
      setText(ringTip, hint ? t(hint) : t('dash.tipDone'));
    });
  }

  function paintQuick(s) {
    const ghost = s.share.m === 'ghost';
    once('ghost', `${ghost}|${getSig()}`, () => { setText(ghostBtn.querySelector('.dq-t'), ghost ? t('dash.qGhostOff') : t('dash.qGhostOn')); ghostBtn.classList.toggle('on', ghost); ghostBtn.setAttribute('aria-pressed', String(ghost)); });
  }

  // v6.14.2: 처음에는 인사 영역(히어로)만 먼저 그리고, 나머지 패널은 다음 프레임에 이어서 그린다(첫 화면이 더 빨리 뜸)
  let restOk = false;
  const paintRest = (s) => { attCard.update(s); paintTodo(s); paintBolt(s); paintTiles(s); paintActivity(s); paintSafety(s); paintProfile(s); paintQuick(s); place.update(s); };
  const paint = rafOnce(() => {
    if (dead) return;
    const s = store.get(); paintHero(s);
    if (restOk) { paintRest(s); return; }
    setTimeout(() => { if (dead) return; restOk = true; paintRest(store.get()); }, 0);
  });

  async function loadEvents() {
    try {
      const r = await actions.eventsLoad(); if (dead) return;
      const now = Date.now();
      const list = (r.list || []).filter((e) => e.at >= now - 3600000);
      const next = list.find((e) => e.at >= now);
      boltList = r.list || [];
      eventsInfo = { n: list.length, next: next ? `${formatClock(next.at)} ${String(next.t || '').slice(0, 14)}`.trim() : '' };
    } catch { eventsInfo = 'err'; boltList = null; }
    paint();
  }

  const unAtt = store.subscribe(['attend', 'user'], () => paint());
  const un = store.subscribe(['profile', 'me', 'locStatus', 'nearby', 'nearOnline', 'radius', 'friends', 'friendShares', 'waves', 'chats', 'friendRequests', 'safety', 'share', 'ghostUntil', 'visible', 'online', 'myCheckin', 'backendKind', 'user'], paint);
  paint(); loadEvents(); actions.attendLoad();
  const tick = setInterval(() => { sigs.greet = ''; sigs.act = ''; paint(); }, 60000); // 인사말(시간대)·'n분 전' 표기 갱신
  const unLoc = store.subscribe(['me'], () => loadEvents());
  return { unmount() { deck?.destroy(); unWx(); mqPhone.removeEventListener?.('change', paintFold); dead = true; clearInterval(tick); un(); unAtt(); verifyBar.destroy(); unLoc(); picks.destroy?.(); place.destroy(); } };
}
