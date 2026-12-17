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
import { openSheet, confirmSheet, promptSheet } from '../sheet.js';

/** v6.13.0: 상대가 마지막으로 보냈고, 내가 마지막으로 읽은 시각(r)보다 새 글이면 '안 읽음'. 기능 도입 전의 옛 대화는 모두 안 읽음으로 뜨지 않게 기준일을 둔다 */
export const READS_SINCE = Date.UTC(2026, 11, 16);
export function isUnread(c, me) { return Boolean(c && c.lu && me && c.lu !== me && c.t > Math.max(Number(c.r) || 0, READS_SINCE)); }
/** v6.13.4: 안 읽은 메시지 개수. 서버가 세는 값(u)이 있으면 그것, 개수 기능 도입 전 글이면 '안 읽음'일 때 1 */
export function unreadCount(c, me) { const u = Math.max(0, Number(c?.u) || 0); return u > 0 && c.lu !== me ? u : isUnread(c, me) ? 1 : 0; }
export const badgeText = (n) => (n > 99 ? '99+' : String(n));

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
    const pin = h('span', { class: 'pin-mark', hidden: true, 'aria-hidden': 'true', text: '📌' });
    const more = h('button', { class: 'row-more', type: 'button', dataset: { act: 'more' }, 'aria-label': t('inbox.more'), title: t('inbox.more'), text: '⋮' });
    const el = h('a', { class: 'card row link' }, avatar, h('div', { class: 'row-main' }, h('div', { class: 'row-top' }, pin, name, time), h('div', { class: 'row-bot' }, last, dot)), more);
    el._r = { avatar, name, time, last, dot, pin };
    return el;
  }
  function updateChat(el, c) {
    el.href = `#/chat/${encodeURIComponent(c.id)}`;
    setAvatar(el._r.avatar, c.e, c.w);
    setText(el._r.name, c.n || '');
    setText(el._r.time, c.t ? formatAgo(c.t) : '');
    const n = unreadCount(c, store.get().user?.uid); const un = n > 0; el._r.dot.hidden = !un; el.classList.toggle('unread', un); // v6.13.0: 안 읽은 메시지 표시 → v6.13.4: 개수
    if (un) { setText(el._r.dot, badgeText(n)); el._r.dot.setAttribute('aria-label', t('inbox.unreadN', { n })); }
    el._r.pin.hidden = !(c.pin > 0); el.classList.toggle('pinned', c.pin > 0);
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

  /** v6.13.4: 채팅방 하나에 대한 설정(상단 고정·이름 바꾸기·나가기) */
  function openChatMenu(id) {
    const c = store.get().chats.find((x) => x.id === id);
    if (!c) return;
    const pinned = c.pin > 0;
    openSheet({
      title: c.n,
      actions: [
        { label: `📌 ${t(pinned ? 'inbox.unpin' : 'inbox.pin')}`, run: () => actions.setChatPin(id, !pinned) },
        { label: `✏️ ${t('inbox.rename')}`, run: async () => {
          const v = await promptSheet({ title: t('inbox.renameTitle'), message: c.pn ? t('inbox.renameOrig', { name: c.on || '' }) : '', value: c.pn || '', placeholder: c.on || c.n, max: 20 });
          if (v !== null) actions.setChatName(id, v); // 빈 값이면 원래 이름으로
        } },
        { label: `🚪 ${t(c.g ? 'grp.leave' : 'chat.leave')}`, danger: true, run: async () => {
          if (await confirmSheet({ title: t(c.g ? 'grp.leaveTitle' : 'chat.leaveTitle', { name: c.n }), message: t(c.g ? 'grp.leaveMsg' : 'chat.leaveMsg'), confirmLabel: t(c.g ? 'grp.leave' : 'chat.leave'), danger: true })) actions.leaveChat(id);
        } },
      ],
    });
  }
  const onCtx = (e) => { const a = e.target.closest?.('a.row[href^="#/chat/"]'); if (!a || !chatList.contains(a)) return; e.preventDefault(); openChatMenu(decodeURIComponent(a.getAttribute('href').split('/').pop())); };
  root.addEventListener('contextmenu', onCtx);

  const onClick = async (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.tab) { tab = t.dataset.tab; render(); return; }
    if (t.dataset.act === 'more') { e.preventDefault(); e.stopPropagation(); const a = t.closest('a.row'); if (a) openChatMenu(decodeURIComponent(a.getAttribute('href').split('/').pop())); return; }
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
    unmount() { root.removeEventListener('click', onClick); root.removeEventListener('contextmenu', onCtx); unsub(); clearInterval(tick); waveCache.clear(); chatCache.clear(); },
  };
}
