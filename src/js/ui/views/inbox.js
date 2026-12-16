// 받은 인사 + 채팅 목록
import { h, reconcile, setText } from '../../utils/dom.js';
import { previewText } from '../emoticons.js';
import { maskText, maskEnabled } from '../../services/profanity.js';
import { store } from '../../core/state.js';
import { actions } from '../../core/actions.js';
import { formatAgo } from '../../utils/geo.js';
import { rafOnce } from '../../utils/throttle.js';
import { t } from '../../i18n/index.js';
import { setAvatar } from '../avatar.js';
import { pageHero } from '../components/page-hero.js';

/** v6.13.0: 상대가 마지막으로 보냈고, 내가 마지막으로 읽은 시각(r)보다 새 글이면 '안 읽음'. 기능 도입 전의 옛 대화는 모두 안 읽음으로 뜨지 않게 기준일을 둔다 */
export const READS_SINCE = Date.UTC(2026, 11, 16);
export function isUnread(c, me) { return Boolean(c && c.lu && me && c.lu !== me && c.t > Math.max(Number(c.r) || 0, READS_SINCE)); }

export function mount(root) {
  let tab = 'waves';
  const waveCache = new Map();
  const chatCache = new Map();

  const tabWaves = h('button', { type: 'button', class: 'seg', role: 'tab', dataset: { tab: 'waves' } });
  const tabChats = h('button', { type: 'button', class: 'seg', role: 'tab', dataset: { tab: 'chats' } });
  const waveList = h('div', { class: 'list' });
  const chatList = h('div', { class: 'list' });
  const waveEmpty = h('div', { class: 'empty', text: t('inbox.waveEmpty') });
  const chatEmpty = h('div', { class: 'empty', text: t('inbox.chatEmpty') });

  root.append(
    h('section', { class: 'page page-inbox' },
      pageHero('inbox'),
      h('div', { class: 'toolbar' }, h('div', { class: 'segmented', role: 'tablist' }, tabWaves, tabChats), h('a', { class: 'btn btn-soft btn-sm', id: 'inbox-friends', href: '#/friends', text: `👥 ${t('inbox.friends')}` })),
      waveList, waveEmpty, chatList, chatEmpty,
    ),
  );

  function createWave() {
    const avatar = h('div', { class: 'avatar', 'aria-hidden': 'true' });
    const name = h('strong');
    const sub = h('span', { class: 'muted small' });
    const accept = h('button', { class: 'btn btn-primary btn-sm', type: 'button', dataset: { act: 'accept' }, text: t('friends.accept') });
    const decline = h('button', { class: 'btn btn-plain btn-sm', type: 'button', dataset: { act: 'decline' }, text: t('friends.decline') });
    const el = h('article', { class: 'card row' }, avatar, h('div', { class: 'row-main' }, name, sub), h('div', { class: 'row-actions' }, accept, decline));
    el._r = { avatar, name, sub };
    return el;
  }
  function updateWave(el, w) {
    el.dataset.from = w.from;
    setAvatar(el._r.avatar, w.e, w.from);
    setText(el._r.name, w.n || '');
    setText(el._r.sub, t('inbox.waved', { ago: formatAgo(w.t) }));
  }

  function createChat() {
    const avatar = h('div', { class: 'avatar', 'aria-hidden': 'true' });
    const name = h('strong');
    const time = h('span', { class: 'muted small' });
    const last = h('p', { class: 'muted ellipsis' });
    const dot = h('span', { class: 'unread-dot', hidden: true, role: 'img', 'aria-label': t('inbox.unread'), title: t('inbox.unread') });
    const el = h('a', { class: 'card row link' }, avatar, h('div', { class: 'row-main' }, h('div', { class: 'row-top' }, name, dot, time), last));
    el._r = { avatar, name, time, last, dot };
    return el;
  }
  function updateChat(el, c) {
    el.href = `#/chat/${encodeURIComponent(c.id)}`;
    setAvatar(el._r.avatar, c.e, c.w);
    setText(el._r.name, c.n || '');
    setText(el._r.time, c.t ? formatAgo(c.t) : '');
    const un = isUnread(c, store.get().user?.uid); el._r.dot.hidden = !un; el.classList.toggle('unread', un); // v6.13.0: 안 읽은 메시지 표시
    setText(el._r.last, c.l ? previewText(maskEnabled() ? maskText(c.l) : c.l) : t('inbox.start'));
  }

  const render = rafOnce(() => {
    const s = store.get();
    setText(tabWaves, t('inbox.tabWaves', { n: s.waves.length }));
    setText(tabChats, t('inbox.tabChats', { n: s.chats.length }));
    tabWaves.setAttribute('aria-selected', String(tab === 'waves'));
    tabChats.setAttribute('aria-selected', String(tab === 'chats'));
    tabWaves.setAttribute('aria-checked', String(tab === 'waves'));
    tabChats.setAttribute('aria-checked', String(tab === 'chats'));

    waveList.hidden = tab !== 'waves';
    waveEmpty.hidden = !(tab === 'waves' && s.waves.length === 0);
    chatList.hidden = tab !== 'chats';
    chatEmpty.hidden = !(tab === 'chats' && s.chats.length === 0);

    if (tab === 'waves') reconcile(waveList, s.waves, { key: (w) => w.from, create: (w) => { const el = createWave(); updateWave(el, w); return el; }, update: updateWave }, waveCache);
    else reconcile(chatList, s.chats, { key: (c) => c.id, create: (c) => { const el = createChat(); updateChat(el, c); return el; }, update: updateChat }, chatCache);
  });

  const onClick = async (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.tab) { tab = t.dataset.tab; render(); return; }
    const row = t.closest('[data-from]');
    if (!row) return;
    const w = store.get().waves.find((x) => x.from === row.dataset.from);
    if (!w) return;
    if (t.dataset.act === 'accept') {
      t.disabled = true;
      const id = await actions.acceptWave(w);
      if (id) location.hash = `#/chat/${encodeURIComponent(id)}`;
      else t.disabled = false;
    } else if (t.dataset.act === 'decline') actions.declineWave(w);
  };
  root.addEventListener('click', onClick);
  const unsub = store.subscribe(['waves', 'chats'], render);
  const tick = setInterval(render, 30000);

  // 인사가 있으면 인사 탭, 없고 채팅이 있으면 채팅 탭으로 시작
  const s0 = store.get();
  tab = s0.waves.length === 0 && s0.chats.length > 0 ? 'chats' : 'waves';
  render();

  return {
    unmount() { root.removeEventListener('click', onClick); unsub(); clearInterval(tick); waveCache.clear(); chatCache.clear(); },
  };
}
