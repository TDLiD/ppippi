// 오늘의 추천 패널 (v3.17.0): 하루 5명, 좋아요(=인사) / 패스. 상대가 이미 나에게 인사했다면 좋아요 즉시 연결(서로 좋아요).
import { qlineEl } from '../qline.js';
import { parseQ } from '../../services/qcard.js';
import { h, setText } from '../../utils/dom.js';
import { store } from '../../core/state.js';
import { actions } from '../../core/actions.js';
import { INTEREST_BY_ID } from '../../config/constants.js';
import { t, interestLabel } from '../../i18n/index.js';
import { setAvatar } from '../avatar.js';
import { genderEl } from '../gender.js';
import { verifiedEl } from '../verified.js';
import { openSheet } from '../sheet.js';

export function createDailyPicks() {
  const title = h('h2', { class: 'daily-title' });
  const sub = h('p', { class: 'muted small' });
  const row = h('div', { class: 'daily-row' });
  const empty = h('p', { class: 'muted small', id: 'daily-empty' });
  const el = h('section', { class: 'panel daily', id: 'daily-panel', hidden: true }, title, sub, row, empty);
  let sig = '';

  function matchSheet(card, chatId) {
    openSheet({
      title: `🎉 ${t('daily.matchTitle')}`,
      message: t('daily.matchMsg', { name: card.n }),
      actions: [{ label: t('daily.chat'), run: () => { location.hash = `#/chat/${chatId}`; } }],
    });
  }

  async function like(p, btns) {
    btns.forEach((b) => { b.disabled = true; });
    const r = await actions.dailyLike(p.uid);
    if (!r) { btns.forEach((b) => { b.disabled = false; }); return; }
    if (r.result === 'match') matchSheet(r.card, r.chatId);
  }

  function card(p) {
    const av = h('div', { class: 'avatar', 'aria-hidden': 'true' });
    setAvatar(av, p.e, p.uid);
    const tags = (p.i || '').split(',').map((id) => INTEREST_BY_ID[id]).filter(Boolean).slice(0, 3)
      .map((x) => h('span', { class: 'tag', text: `${x.icon} ${interestLabel(x.id, x.label)}` }));
    const vb = verifiedEl(p.pv);
    const likeB = h('button', { class: 'btn btn-primary btn-sm', type: 'button', dataset: { act: 'like' }, text: `♥ ${t('daily.like')}` });
    const passB = h('button', { class: 'btn btn-soft btn-sm', type: 'button', dataset: { act: 'pass' }, text: `✕ ${t('daily.pass')}` });
    likeB.addEventListener('click', () => like(p, [likeB, passB]));
    passB.addEventListener('click', () => actions.dailyPass(p.uid));
    const done = p.act ? h('p', { class: 'daily-done small', text: p.act === 'match' ? `💞 ${t('daily.matched')}` : p.act === 'like' ? `💌 ${t('daily.liked')}` : t('daily.passed') }) : null;
    return h('article', { class: `daily-card${p.act ? ' done' : ''}`, dataset: { uid: p.uid, act: p.act } },
      av,
      h('div', { class: 'daily-main' }, h('span', { class: 'name-row' }, h('strong', { class: 'person-name', text: p.n }), genderEl(p.gd), vb), p.sc ? h('span', { class: 'pill pill-score', text: `${p.sc}%` }) : '', p.b ? h('p', { class: 'bio small', text: p.b }) : '', qlineEl(p.q) || '', h('div', { class: 'tags' }, tags)),
      done || h('div', { class: 'daily-actions' }, likeB, passB));
  }

  function paint() {
    const { picks, left } = actions.dailyPicks();
    const key = JSON.stringify(picks.map((p) => [p.uid, p.act]));
    el.hidden = picks.length === 0;
    if (key === sig) return;
    sig = key;
    setText(title, `✨ ${t('daily.title')}`);
    setText(sub, left ? t('daily.sub', { n: left }) : t('daily.allDone'));
    row.replaceChildren(...picks.map(card));
  }

  actions.refreshDailyPool();
  const un = store.subscribe(['nearby', 'countryUsers', 'waves', 'blocked', 'friends', 'chats', 'dailyTick', 'phase', 'dailyPool'], paint);
  paint();
  return { el, destroy: un };
}
