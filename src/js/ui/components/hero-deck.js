// v6.0.0 발견 탭 '카드' 보기: 큰 히어로 카드 1장 + 좌우 스와이프(왼쪽=넘기기, 오른쪽=인사). 버튼/키보드 대체 수단을 항상 제공한다.
import { h, setText } from '../../utils/dom.js';
import { store } from '../../core/state.js';
import { flagOf } from '../../utils/country.js';
import { formatDistance } from '../../utils/geo.js';
import { INTEREST_BY_ID, STATUS_BY_ID } from '../../config/constants.js';
import { t, interestLabel } from '../../i18n/index.js';
import { setAvatar } from '../avatar.js';
import { badgeKey } from '../../services/trust.js';

const THRESHOLD = 90; // px
/** 순수: 건너뛴 uid 를 뺀 앞쪽 목록 */
export function remaining(items, skipped) { return items.filter((p) => !skipped.has(p.uid)); }
/** 순수: 드래그 거리 → 'wave' | 'skip' | '' */
export function swipeResult(dx, th = THRESHOLD) { return dx >= th ? 'wave' : dx <= -th ? 'skip' : ''; }

export function createHeroDeck({ onWave, onChat, onMore }) {
  const skipped = new Set();
  let items = []; let ctxOf = () => ({}); let cur = null; let bioOpen = false;
  const el = h('section', { class: 'deck', 'aria-label': t('deck.label'), hidden: true });
  const stage = h('div', { class: 'deck-stage' });
  const counter = h('p', { class: 'deck-count muted small', 'aria-live': 'polite' });
  const hint = h('p', { class: 'deck-hint muted small', text: t('deck.hint') });
  el.append(counter, stage, hint);

  function chip(cls, text, title) { return h('span', { class: cls, text, title: title || '' }); }

  function build(p, ctx) {
    const st = store.get();
    const mine = new Set(String(st.profile?.i || '').split(',').filter(Boolean));
    const avatar = h('div', { class: 'avatar deck-avatar', 'aria-hidden': 'true' });
    setAvatar(avatar, p.e, p.uid);
    const pub = st.trustPub?.[p.uid];
    const common = String(p.i || '').split(',').map((id) => INTEREST_BY_ID[id]).filter((x) => x && mine.has(x.id));
    const rest = String(p.i || '').split(',').map((id) => INTEREST_BY_ID[id]).filter((x) => x && !mine.has(x.id));
    const tagNodes = [...common.map((x) => chip('tag tag-common', `${x.icon} ${interestLabel(x.id, x.label)}`, t('person.common'))), ...rest.map((x) => chip('tag', `${x.icon} ${interestLabel(x.id, x.label)}`))];
    const shown = tagNodes.slice(0, 3); if (tagNodes.length > 3) shown.push(chip('tag tag-more', `+${tagNodes.length - 3}`));
    const c = p.compat;
    const stt = p.s && STATUS_BY_ID[p.s] && !(p.sx && p.sx <= Date.now()) ? STATUS_BY_ID[p.s] : null;
    const chips = [
      c && c.confidence !== 0 && chip('pill pill-score', t('compat.match', { n: c.score })),
      typeof p.dist === 'number' && chip('pill pill-dist', `📍 ${formatDistance(p.dist)}`),
      p.cc && chip('pill pill-cty', `${flagOf(p.cc)} ${t(`cty.${p.cc}`)}`),
      stt && chip('pill pill-status', `${stt.icon} ${t(`status.${p.s}`)}`),
    ].filter(Boolean);
    const reasons = c ? c.reasons.map((x) => t(`reason.${x.k}`, { n: x.n })) : [];
    const bio = h('p', { class: `deck-bio${bioOpen ? ' open' : ''}${p.b ? '' : ' muted'}`, text: p.b || t('person.noBio') });
    const more = p.b && p.b.length > 60 ? h('button', { class: 'btn btn-plain btn-sm', type: 'button', text: bioOpen ? t('deck.less') : t('deck.more'), onclick: () => { bioOpen = !bioOpen; paint(true); } }) : null;
    const act = ctx.chat ? 'chat' : ctx.waved ? 'waved' : 'wave';
    const card = h('article', { class: 'deck-card', dataset: { uid: p.uid, trust: pub?.lv || '', pv: p.pv ? '1' : '0' } },
      h('div', { class: 'deck-hero' }, avatar,
        h('div', { class: 'deck-badges' }, p.pv && chip('vbadge vbadge-label', `✔ ${t('phone.badgeShort')}`, t('phone.badge')), pub?.lv && h('span', { class: 'tb', dataset: { lv: pub.lv }, title: t('trust.pubTitle'), text: t(`trust.badge.${badgeKey(pub.lv)}`) }))),
      h('div', { class: 'deck-body' },
        h('h3', { class: 'deck-name', text: p.n || t('person.noName') }),
        chips.length ? h('div', { class: 'deck-chips' }, chips) : null,
        reasons.length ? h('p', { class: 'why muted small', text: `${t('compat.why')}: ${reasons.join(' · ')}` }) : null,
        bio, more,
        shown.length ? h('div', { class: 'tags' }, shown) : null),
      h('div', { class: 'deck-cta' },
        h('button', { class: 'btn btn-soft deck-skip', type: 'button', 'aria-label': t('deck.skip'), dataset: { act: 'skip' }, text: `✕ ${t('deck.skip')}`, onclick: () => skip(p) }),
        h('button', { class: 'btn btn-primary deck-wave', type: 'button', dataset: { act: act === 'chat' ? 'chat' : 'wave' }, disabled: act === 'waved', text: act === 'chat' ? t('person.chat') : act === 'waved' ? t('person.waved') : t("person.wave"), onclick: () => (act === 'chat' ? onChat(p) : doWave(p)) }),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('common.more'), dataset: { act: 'more' }, text: '⋯', onclick: () => onMore(p) })));
    attachSwipe(card, p);
    return card;
  }

  function skip(p) { skipped.add(p.uid); bioOpen = false; paint(true); }
  function doWave(p) { onWave(p); bioOpen = false; skipped.add(p.uid); paint(true); } // 인사 후엔 다음 카드로
  function fly(card, dir, done) {
    card.style.transition = 'transform .22s ease-out, opacity .22s'; card.style.transform = `translateX(${dir * 120}%) rotate(${dir * 14}deg)`; card.style.opacity = '0';
    setTimeout(done, 200);
  }
  function attachSwipe(card, p) {
    let x0 = 0; let y0 = 0; let dx = 0; let drag = false; let lock = '';
    const label = h('span', { class: 'deck-stamp' }); card.append(label);
    card.addEventListener('pointerdown', (e) => { if (e.target.closest('button,a')) return; drag = true; lock = ''; x0 = e.clientX; y0 = e.clientY; dx = 0; card.style.transition = 'none'; });
    card.addEventListener('pointermove', (e) => {
      if (!drag) return;
      dx = e.clientX - x0; const dy = e.clientY - y0;
      if (!lock) { if (Math.abs(dx) > 8 || Math.abs(dy) > 8) lock = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; if (lock === 'y') { drag = false; return; } }
      if (lock !== 'x') return;
      try { card.setPointerCapture(e.pointerId); } catch { /* 무시 */ }
      card.style.transform = `translateX(${dx}px) rotate(${dx / 18}deg)`;
      const r = swipeResult(dx); label.textContent = r === 'wave' ? t("person.wave") : r === 'skip' ? `✕ ${t('deck.skip')}` : ''; label.dataset.k = r;
    });
    const end = () => {
      if (!drag) return; drag = false;
      const r = lock === 'x' ? swipeResult(dx) : '';
      if (r === 'wave' && !ctxOf(store.get(), p).waved && !ctxOf(store.get(), p).chat) fly(card, 1, () => doWave(p));
      else if (r === 'skip') fly(card, -1, () => skip(p));
      else { card.style.transition = 'transform .2s'; card.style.transform = ''; label.textContent = ''; }
    };
    card.addEventListener('pointerup', end); card.addEventListener('pointercancel', end);
    card.tabIndex = 0;
    card.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') { e.preventDefault(); skip(p); } else if (e.key === 'ArrowRight') { e.preventDefault(); const c = ctxOf(store.get(), p); if (!c.waved && !c.chat) doWave(p); } });
  }

  function paint(force) {
    const left = remaining(items, skipped);
    el.hidden = false;
    const top = left[0] || null;
    const key = top ? `${top.uid}|${ctxOf(store.get(), top).waved}|${ctxOf(store.get(), top).chat}|${bioOpen}` : 'done';
    setText(counter, left.length ? t('deck.left', { n: left.length }) : '');
    if (!force && stage.dataset.k === key) return;
    stage.dataset.k = key; cur = top;
    if (!top) {
      stage.replaceChildren(h('div', { class: 'deck-done' }, h('div', { class: 'empty-icon', 'aria-hidden': 'true', text: items.length ? '🎉' : '🌱' }), h('p', { class: 'muted', text: items.length ? t('deck.done') : t('nb.emptyD') }),
        items.length ? h('button', { class: 'btn btn-soft', type: 'button', text: t('deck.again'), onclick: () => { skipped.clear(); paint(true); } }) : null));
      return;
    }
    const nxt = left[1];
    stage.replaceChildren(...(nxt ? [h('div', { class: 'deck-card deck-back', 'aria-hidden': 'true' })] : []), build(top, ctxOf(store.get(), top)));
  }

  return {
    el,
    update(list, ctx) { items = list; ctxOf = ctx; paint(false); },
    hide() { el.hidden = true; },
    reset() { skipped.clear(); },
    destroy() { el.remove(); },
    get current() { return cur; },
  };
}
