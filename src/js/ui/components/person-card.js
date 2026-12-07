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

export function createPersonCard() {
  const avatar = h('div', { class: 'avatar', 'aria-hidden': 'true' });
  const name = h('strong', { class: 'person-name' });
  const gender = genderEl('');
  const vb = verifiedEl(false);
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
    h('div', { class: 'person-main' }, h('div', { class: 'person-top' }, h('span', { class: 'name-row' }, name, gender, vb), dist), h('div', { class: 'person-pills' }, cty, score, status), bio, qline, why, tags),
    h('div', { class: 'person-actions' }, action, more),
  );
  el._r = { vb, avatar, name, gender, dist, cty, bio, qline, tags, action, status, score, why, tagsKey: null };
  return el;
}

/** ctx: { chat: boolean, waved: boolean } */
export function updatePersonCard(el, p, ctx) {
  const r = el._r;
  el.dataset.uid = p.uid;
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
  if (r.tagsKey !== p.i) {
    r.tagsKey = p.i;
    const nodes = p.i
      .split(',')
      .map((id) => INTEREST_BY_ID[id]) // 알려진 id 만 렌더 (원격 입력 신뢰 안 함)
      .filter(Boolean)
      .map((x) => h('span', { class: 'tag', text: `${x.icon} ${interestLabel(x.id, x.label)}` }));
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
