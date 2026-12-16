// v6.13.2: 대화방에서 상대 프로필(아바타·이름)을 누르면 뜨는 프로필 팝업 — 상대가 공개한 정보를 모두 보여 준다.
// 읽는 값은 users/{uid} 중 앱 안에서 이미 공개되는 항목뿐(이름·아바타·소개·관심사·언어·국가·성별·인증·상태·질문·시절·만남 계획·가입일).
import { h } from '../../utils/dom.js';
import { store } from '../../core/state.js';
import { actions } from '../../core/actions.js';
import { INTEREST_BY_ID, LANGUAGES, STATUS_BY_ID } from '../../config/constants.js';
import { t, interestLabel } from '../../i18n/index.js';
import { flagOf } from '../../utils/country.js';
import { formatDistance } from '../../utils/geo.js';
import { avatarEl } from '../avatar.js';
import { genderEl } from '../gender.js';
import { verifiedEl } from '../verified.js';
import { qlineEl } from '../qline.js';
import { parseM, GOALS, TIMES } from '../../services/plan.js';
import { parseR } from '../../services/era.js';
import { badgeKey } from '../../services/trust.js';
import { openReportSheet } from '../report-sheet.js';

const LANG_LABEL = Object.fromEntries(LANGUAGES.map((l) => [l.id, l.label]));
const langList = (s) => String(s || '').split(',').map((id) => LANG_LABEL[id]).filter(Boolean);
const section = (label, ...kids) => h('section', { class: 'pp-sec' }, h('h4', { class: 'pp-h', text: label }), ...kids);

/** 프로필 객체 p 로 팝업 본문(노드)을 만든다 — 테스트하기 쉽게 분리 */
export function profileBody(p, { dist, trustLv, now = Date.now() } = {}) {
  const st = p.s && STATUS_BY_ID[p.s] && !(p.sx && p.sx <= now) ? STATUS_BY_ID[p.s] : null;
  const interests = String(p.i || '').split(',').map((id) => INTEREST_BY_ID[id]).filter(Boolean);
  const speaks = langList(p.l); const learns = langList(p.w);
  const m = parseM(p.m); const era = parseR(p.r);
  const days = p.c ? Math.max(1, Math.floor((now - p.c) / 86400000) + 1) : 0;
  const goals = m.goals.map((g) => GOALS.find((x) => x.id === g)).filter(Boolean);
  const times = m.times.map((g) => TIMES.find((x) => x.id === g)).filter(Boolean);
  const gdText = p.gd === 'm' || p.gd === 'f' ? t(`gender.${p.gd}`) : '';
  return h('div', { class: 'pp-body' },
    h('div', { class: 'pp-head' },
      avatarEl(p.e, 'avatar pp-av', p.uid),
      h('div', { class: 'pp-who' },
        h('div', { class: 'pp-name-row' }, h('strong', { class: 'pp-name', text: p.n || t('person.noName') }), genderEl(p.gd), verifiedEl(p.pv === true, { label: true })),
        h('div', { class: 'pp-pills' },
          gdText && h('span', { class: 'pill', text: gdText }),
          p.cc && h('span', { class: 'pill pill-cty', text: `${flagOf(p.cc)} ${t(`cty.${p.cc}`)}` }),
          st && h('span', { class: 'pill pill-status', text: `${st.icon} ${t(`status.${p.s}`)}` }),
          typeof dist === 'number' && h('span', { class: 'pill', text: `📍 ${formatDistance(dist)}` }),
          trustLv && h('span', { class: 'tb', dataset: { lv: trustLv }, text: t(`trust.badge.${badgeKey(trustLv)}`) }),
          days > 0 && h('span', { class: 'pill', text: t('pp.joined', { n: days }) })))),
    section(t('pp.bio'), h('p', { class: `pp-bio${p.b ? '' : ' muted'}`, text: p.b || t('person.noBio') })),
    p.q && qlineEl(p.q) ? section(t('pp.q'), qlineEl(p.q)) : null,
    era ? section(t('pp.era'), h('p', { text: `🎞️ ${t(`era.show.${era.kind}`, { yy: era.yy })}${era.text ? ` · ${era.text}` : ''}` })) : null,
    interests.length ? section(t('pp.interests'), h('div', { class: 'tags' }, interests.map((x) => h('span', { class: 'tag', text: `${x.icon} ${interestLabel(x.id, x.label)}` })))) : null,
    speaks.length ? section(t('pp.langs'), h('p', { text: `🗣 ${speaks.join(' · ')}` })) : null,
    learns.length ? section(t('pp.learn'), h('p', { text: `📖 ${learns.join(' · ')}` })) : null,
    goals.length ? section(t('pp.goals'), h('div', { class: 'tags' }, goals.map((x) => h('span', { class: 'tag', text: `${x.icon} ${t(`goal.${x.id}`)}` })))) : null,
    times.length ? section(t('pp.times'), h('div', { class: 'tags' }, times.map((x) => h('span', { class: 'tag', text: `${x.icon} ${t(`time.${x.id}`)}` })))) : null);
}

export async function openProfilePopup(uid, fallback = {}) {
  const me = store.get().user?.uid;
  const slot = h('div', { class: 'pp-slot' }, h('p', { class: 'muted', text: t('pp.loading') }));
  const actionsBox = h('div', { class: 'sheet-actions' });
  const dlg = h('dialog', { class: 'sheet pp-dialog', 'aria-label': t('pp.title') }, h('div', { class: 'sheet-body' }, h('h3', { class: 'sheet-title', text: t('pp.title') }), slot, actionsBox));
  dlg.addEventListener('close', () => dlg.remove()); dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  document.body.append(dlg); dlg.showModal();
  const close = h('button', { class: 'btn btn-plain btn-block', type: 'button', text: t('common.close'), onclick: () => dlg.close() });
  actionsBox.append(close);
  if (fallback.n) slot.replaceChildren(profileBody({ uid, ...fallback }));
  const p = (await actions.getProfile(uid)) || (fallback.n ? { uid, ...fallback } : null); // 불러오기에 실패해도 이름·아바타가 있으면 대화/신고는 가능
  if (!p) { if (!fallback.n) slot.replaceChildren(h('p', { class: 'muted', text: t('pp.fail') })); return; }
  const s = store.get(); const near = [...s.nearby, ...s.countryUsers].find((u) => u.uid === uid);
  slot.replaceChildren(profileBody(p, { dist: near?.dist, trustLv: s.trustPub?.[uid]?.lv }));
  if (uid === me) { slot.prepend(h('p', { class: 'muted small', text: t('pp.me') })); return; }
  const hasChat = s.chats.some((c) => c.w === uid);
  actionsBox.prepend(
    h('button', { class: 'btn btn-primary btn-block', type: 'button', dataset: { act: 'pp-chat' }, text: hasChat ? t('person.chat') : t('map.chatReq'), onclick: () => { if (hasChat) { dlg.close(); location.hash = `#/chat/${actions.chatIdWith(uid)}`; } else actions.wave(p); } }),
    h('button', { class: 'btn btn-soft btn-block', type: 'button', dataset: { act: 'pp-report' }, text: `🚩 ${t('common.report')}`, onclick: () => { dlg.close(); openReportSheet(uid, 'chat'); } }));
}
