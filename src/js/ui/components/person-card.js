// 사람 카드: 노드를 한 번 만들고 값만 갱신(재사용)한다. 값이 같으면 DOM 을 건드리지 않는다.
import { qlineEl } from '../qline.js';
import { parseQ } from '../../services/qcard.js';
import { genderEl, setGender } from '../gender.js';
import { flagOf } from '../../utils/country.js';
import { h, setText } from '../../utils/dom.js';
import { formatDistance } from '../../utils/geo.js';
import { INTEREST_BY_ID, STATUS_BY_ID } from '../../config/constants.js';
import { t, interestLabel } from '../../i18n/index.js';
import { setAvatar } from '../avatar.js';
import { verifiedEl, setVerified } from '../verified.js';
import { store } from '../../core/state.js';
import { actions } from '../../core/actions.js';
import { badgeKey } from '../../services/trust.js';
import { parseR, sameEra } from '../../services/era.js';
import { pairKind } from '../../services/langpair.js';

export function createPersonCard() {
  const avatar = h('div', { class: 'avatar', 'aria-hidden': 'true' });
  const name = h('strong', { class: 'person-name' });
  const gender = genderEl('');
  const vb = verifiedEl(false, { label: true });
  const tb = h('span', { class: 'tb-row', hidden: true }); // v5.6.0 공개 신뢰 배지(등급 배지만. 정확한 점수·경고 정보는 공개되지 않는다)
  const dist = h('span', { class: 'dist' });
  const bio = h('p', { class: 'bio' });
  const qline = h('p', { class: 'qline small', hidden: true });
  const tags = h('div', { class: 'tags' });
  const cty = h('span', { class: 'pill pill-cty', hidden: true }); // v3.5.0: 국가 정보(국기+이름)를 별도 배지로
  const status = h('span', { class: 'pill pill-status', hidden: true });
  const score = h('span', { class: 'pill pill-score', hidden: true });
  const why = h('p', { class: 'why muted small', hidden: true });
  const action = h('button', { class: 'btn btn-primary btn-sm', type: 'button' });
  const more = h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('common.more'), dataset: { act: 'more' }, text: '⋯' });
  const el = h(
    'article',
    { class: 'card person' },
    avatar,
    h('div', { class: 'person-main' }, h('div', { class: 'person-top' }, h('span', { class: 'name-row' }, name, gender, vb, tb), dist), h('div', { class: 'person-pills' }, cty, score, status), bio, qline, why, tags),
    h('div', { class: 'person-actions' }, action, more),
  );
  el._r = { tb, vb, avatar, name, gender, dist, cty, bio, qline, eraLine: null, matchPills: null, tags, action, status, score, why, tagsKey: null };
  return el;
}

/** ctx: { chat: boolean, waved: boolean } */
export function updatePersonCard(el, p, ctx) {
  const r = el._r;
  el.dataset.uid = p.uid;
  paintTrustBadge(el); if (!(p.uid in store.get().trustPub)) pendingPub.add(p.uid); schedulePub();
  setAvatar(r.avatar, p.e, p.uid);
  setText(r.name, p.n || t('person.noName'));
  setGender(r.gender, p.gd);
  setVerified(r.vb, p.pv === true);
  // 국가(있으면 국기+이름) · 거리(있으면). 둘 다 없으면 "위치 비공개"
  const where = [p.cc ? `${flagOf(p.cc)} ${t(`cty.${p.cc}`)}` : '', typeof p.dist === 'number' ? formatDistance(p.dist) : ''].filter(Boolean).join(' · ');
  setText(r.dist, typeof p.dist === 'number' ? formatDistance(p.dist) : (where || t('ctry.noDist')));
  r.cty.hidden = !p.cc;
  if (p.cc) setText(r.cty, `${flagOf(p.cc)} ${t(`cty.${p.cc}`)}`);
  setText(r.bio, p.b || t('person.noBio'));
  r.bio.classList.toggle('muted', !p.b);
  qlineEl(p.q, r.qline);
  // v6.2.0: 그 시절 한 줄 + 같은 시절 / 언어 짝꿍 표시(내 프로필과 비교는 이 기기에서만)
  const era = parseR(p.r); const myP = store.get().profile || {};
  // 노드 수(성능 예산) 때문에 필요할 때만 만들고, 필요 없어지면 지운다
  if (era) {
    if (!r.eraLine) { r.eraLine = h('p', { class: 'eraline small' }); r.qline.after(r.eraLine); }
    setText(r.eraLine, `🎞️ ${t(`era.show.${era.kind}`, { yy: era.yy })}${era.text ? ` · ${era.text}` : ''}`);
  } else if (r.eraLine) { r.eraLine.remove(); r.eraLine = null; }
  const pills = [];
  if (sameEra(myP.r, p.r)) pills.push(['era', `🎞️ ${t('era.same')}`]);
  const pk = pairKind(myP, p); if (pk) pills.push(['pair', `🗣️ ${t(`lp.${pk}`)}`]);
  if (pills.length) {
    if (!r.matchPills) { r.matchPills = h('div', { class: 'match-pills' }); (r.eraLine || r.qline).after(r.matchPills); }
    const key = pills.map((x) => x[1]).join('|');
    if (r.matchKey !== key) { r.matchKey = key; r.matchPills.replaceChildren(...pills.map(([k, tx]) => h('span', { class: `pill pill-match pill-${k}`, text: tx }))); }
  } else if (r.matchPills) { r.matchPills.remove(); r.matchPills = null; r.matchKey = ''; }
  // v5.9.9: 관심사 태그는 최대 3개(+N) — 나와 겹치는 것을 먼저, 강조 색으로
  const mine = new Set(String(store.get().profile?.i || '').split(',').filter(Boolean));
  const tkey = `${p.i}|${[...mine].join(',')}`;
  if (r.tagsKey !== tkey) {
    r.tagsKey = tkey;
    const all = String(p.i || '').split(',').map((id) => INTEREST_BY_ID[id]).filter(Boolean); // 알려진 id 만 렌더 (원격 입력 신뢰 안 함)
    all.sort((a, b) => Number(mine.has(b.id)) - Number(mine.has(a.id)));
    const nodes = all.slice(0, 3).map((x) => h('span', { class: mine.has(x.id) ? 'tag tag-common' : 'tag', title: mine.has(x.id) ? t('person.common') : '', text: `${x.icon} ${interestLabel(x.id, x.label)}` }));
    if (all.length > 3) nodes.push(h('span', { class: 'tag tag-more', text: `+${all.length - 3}` }));
    r.tags.replaceChildren(...nodes);
  }
  // v3: 활동 상태(만료 전만), 호환성 점수와 "추천 이유" (양쪽이 공통으로 가진 것만)
  const st = p.s && STATUS_BY_ID[p.s] && !(p.sx && p.sx <= Date.now()) ? STATUS_BY_ID[p.s] : null;
  r.status.hidden = !st;
  if (st) setText(r.status, `${st.icon} ${t(`status.${p.s}`)}`);
  const c = p.compat;
  r.score.hidden = !c || c.confidence === 0;
  if (c) setText(r.score, t('compat.match', { n: c.score }));
  const reasons = c ? c.reasons.map((x) => t(`reason.${x.k}`, { n: x.n })) : [];
  r.why.hidden = reasons.length === 0;
  setText(r.why, reasons.length ? `${t('compat.why')}: ${reasons.join(' · ')}` : '');
  const mode = ctx.chat ? 'chat' : ctx.waved ? 'waved' : 'wave';
  r.action.dataset.act = mode;
  r.action.disabled = mode === 'waved';
  setText(r.action, mode === 'chat' ? t('person.chat') : mode === 'waved' ? t('person.waved') : t('person.wave'));
}

// v5.6.0: 신뢰 배지. 공개 노드(trustPub)의 등급만 표시하며, 조회가 끝나면 화면의 모든 카드에 반영한다.
const pendingPub = new Set(); let pubTimer = 0;
function schedulePub() { if (pubTimer || !pendingPub.size) return; pubTimer = setTimeout(() => { pubTimer = 0; const uids = [...pendingPub]; pendingPub.clear(); actions.loadTrustPub?.(uids); }, 250); }
function paintTrustBadge(el) {
  const pub = store.get().trustPub[el.dataset.uid]; const tb = el._r?.tb; if (!tb) return;
  el.dataset.trust = pub?.lv || '';
  if (!pub || !pub.lv) { tb.hidden = true; return; }
  const key = `${pub.lv}`; if (tb.dataset.k === key) { tb.hidden = false; return; } tb.dataset.k = key; tb.hidden = false;
  const b = h('span', { class: 'tb', dataset: { lv: pub.lv }, title: t('trust.pubTitle'), text: t(`trust.badge.${badgeKey(pub.lv)}`) }); tb.replaceChildren(b);
}
if (!globalThis.__ppippiTbSub) { globalThis.__ppippiTbSub = true; store.subscribe(['trustPub'], () => document.querySelectorAll('.card.person[data-uid]').forEach(paintTrustBadge)); }
