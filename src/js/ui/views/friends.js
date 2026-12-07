// 친구 탭: 위치 공유 컨트롤 + 사용자명 + 검색 + 받은/보낸 요청 + 친구 목록(신선도/거리/즐겨찾기).
import { h } from '../../utils/dom.js';
import { store } from '../../core/state.js';
import { actions } from '../../core/actions.js';
import { rafOnce } from '../../utils/throttle.js';
import { t } from '../../i18n/index.js';
import { freshness } from '../../utils/freshness.js';
import { haversine, formatDistance, formatAgo, formatClock } from '../../utils/geo.js';
import { openSheet, confirmSheet } from '../sheet.js';
import { avatarEl } from '../avatar.js';
import { pageHero } from '../components/page-hero.js';

const DURATIONS = [['15m', 'share.d15m'], ['1h', 'share.d1h'], ['8h', 'share.d8h'], ['until', 'share.until']];

export function mount(root) {
  const page = h('section', { class: 'page page-friends', id: 'friends-page' });
  const hero = pageHero('friends');
  const settle = setTimeout(() => page.classList.add('settled'), 900); // 첫 등장 애니메이션만 재생(상태가 바뀔 때마다 다시 깜빡이지 않게)
  root.append(page);
  let searchState = null; // { user?, error? }
  let searchValue = '';
  let nameValue = null;

  const shareCard = () => {
    const s = store.get();
    const { m, x } = s.share;
    const title = m === 'on' ? t('share.on') : m === 'paused' ? t('share.paused') : m === 'ghost' ? t('share.ghost') : t('share.off');
    const sub = m === 'ghost' && s.ghostUntil > Date.now() ? t('share.ghostUntil', { time: formatClock(s.ghostUntil) }) : (m === 'on' || m === 'paused') ? (x === -1 ? t('share.until') : t('share.expires', { time: formatClock(x) })) : '';
    const btns = [];
    if (m === 'off') for (const [k, label] of DURATIONS) btns.push(h('button', { class: 'btn btn-soft btn-sm', type: 'button', dataset: { share: k }, text: t(label), onclick: () => actions.shareBegin(k) }));
    if (m === 'on') btns.push(h('button', { class: 'btn btn-soft btn-sm', type: 'button', dataset: { act: 'pause' }, text: t('share.pause'), onclick: () => actions.sharePause() }));
    if (m === 'paused') btns.push(h('button', { class: 'btn btn-primary btn-sm', type: 'button', dataset: { act: 'resume' }, text: t('share.resume'), onclick: () => actions.shareResume() }));
    if (m === 'on' || m === 'paused') btns.push(h('button', { class: 'btn btn-danger btn-sm', type: 'button', dataset: { act: 'stop' }, text: t('share.stop'), onclick: () => actions.shareStop() }));
    if (m !== 'ghost') for (const [k, ms] of [['1h', 3600000], ['8h', 8 * 3600000], ['', 0]]) btns.push(h('button', { class: 'btn btn-plain btn-sm', type: 'button', dataset: { act: 'ghost', for: k || 'manual' }, text: k ? t('share.ghostFor', { h: k }) : t('share.ghostOn'), onclick: () => actions.setGhost(true, ms) }));
    else btns.push(h('button', { class: 'btn btn-primary btn-sm', type: 'button', dataset: { act: 'unghost' }, text: t('share.ghostOff'), onclick: () => actions.setGhost(false) }));
    return h('div', { class: 'panel', id: 'share-card' },
      h('h2', { text: t('share.title') }),
      h('p', { class: 'share-status', dataset: { mode: m }, text: sub ? `${title} · ${sub}` : title }),
      h('div', { class: 'chips' }, btns),
      s.me?.source !== 'gps' && m === 'off' && h('p', { class: 'muted small', text: t('share.needGps') }),
      !s.friends.length && h('p', { class: 'muted small', text: t('share.noFriends') }),
    );
  };

  const nameCard = () => {
    const s = store.get();
    const input = h('input', { class: 'input', id: 'username-input', type: 'text', maxlength: 20, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', value: nameValue ?? s.profile?.u ?? '', placeholder: 'my_name' });
    input.addEventListener('input', () => { nameValue = input.value; });
    return h('div', { class: 'panel' },
      h('h2', { text: t('friends.myName') }),
      h('div', { class: 'form-row' }, input, h('button', { class: 'btn btn-soft', type: 'button', id: 'username-save', text: t('friends.save'), onclick: async () => { if (await actions.setUsername(input.value)) nameValue = null; } })),
      h('p', { class: 'muted small', text: t('friends.nameHint') }),
    );
  };

  const searchCard = () => {
    const s = store.get();
    const input = h('input', { class: 'input', id: 'search-input', type: 'search', maxlength: 21, autocomplete: 'off', autocapitalize: 'none', value: searchValue, placeholder: t('friends.search') });
    input.addEventListener('input', () => { searchValue = input.value; });
    const go = async () => { searchState = await actions.searchUser(input.value); renderNow(); };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    let result = null;
    if (searchState?.error) result = h('p', { class: 'muted small', id: 'search-msg', text: searchState.error });
    else if (searchState?.user) {
      const u = searchState.user;
      const pending = Boolean(s.outgoingReq[u.uid]);
      result = h('div', { class: 'friend-row', id: 'search-result' },
        avatarEl(u.e, 'avatar sm', u.uid),
        h('div', { class: 'friend-main' }, h('strong', { text: u.n }), h('span', { class: 'muted small', text: `@${u.u}` })),
        pending
          ? h('button', { class: 'btn btn-plain btn-sm', type: 'button', text: t('friends.cancel'), onclick: async () => { await actions.cancelFriendRequest(u.uid); renderNow(); } })
          : h('button', { class: 'btn btn-primary btn-sm', type: 'button', id: 'send-request', text: t('friends.add'), onclick: async () => { await actions.sendFriendRequest(u); renderNow(); } }),
      );
    }
    return h('div', { class: 'panel' },
      h('h2', { text: t('friends.search') }),
      h('div', { class: 'form-row' }, input, h('button', { class: 'btn btn-soft', type: 'button', id: 'search-go', text: t('friends.searchBtn'), onclick: go })),
      result,
    );
  };

  const requestsCard = () => {
    const { friendRequests, outgoingReq } = store.get();
    const out = Object.entries(outgoingReq);
    if (!friendRequests.length && !out.length) return null;
    return h('div', { class: 'panel', id: 'requests-card' },
      friendRequests.length > 0 && h('h2', { text: `${t('friends.requests')} (${friendRequests.length})` }),
      friendRequests.map((r) => h('div', { class: 'friend-row', dataset: { req: r.from } },
        avatarEl(r.e, 'avatar sm', r.from),
        h('div', { class: 'friend-main' }, h('strong', { text: r.n || '' })),
        h('button', { class: 'btn btn-primary btn-sm', type: 'button', dataset: { act: 'accept' }, text: t('friends.accept'), onclick: () => actions.acceptFriend(r) }),
        h('button', { class: 'btn btn-plain btn-sm', type: 'button', dataset: { act: 'decline' }, text: t('friends.decline'), onclick: () => actions.declineFriend(r) }),
      )),
      out.length > 0 && h('h3', { class: 'sub', text: t('friends.pending') }),
      out.map(([uid, v]) => h('div', { class: 'friend-row', dataset: { out: uid } },
        avatarEl(v.e, 'avatar sm', uid),
        h('div', { class: 'friend-main' }, h('strong', { text: v.n || '' })),
        h('button', { class: 'btn btn-plain btn-sm', type: 'button', text: t('friends.cancel'), onclick: () => actions.cancelFriendRequest(uid) }),
      )),
    );
  };

  const listCard = () => {
    const s = store.get();
    const now = Date.now();
    const rows = [...s.friends].sort((a, b) => Number(Boolean(b.f)) - Number(Boolean(a.f)) || String(a.n).localeCompare(String(b.n)));
    return h('div', { class: 'panel', id: 'friend-list' },
      h('h2', { text: `${t('friends.title')} (${rows.length})` }),
      !rows.length && h('p', { class: 'muted', text: t('friends.empty') }),
      rows.map((f) => {
        const node = s.friendShares[f.uid];
        const fr = freshness(node, now);
        let meta = t(`fresh.${fr}`);
        if (node && fr !== 'unavailable') {
          meta += ` · ${formatAgo(node.t, now)}`;
          if (s.me) meta += ` · ${formatDistance(haversine(s.me.lat, s.me.lng, node.la, node.lo))}`;
        }
        return h('div', { class: 'friend-row', dataset: { friend: f.uid } },
          avatarEl(f.e, 'avatar sm', f.uid),
          h('div', { class: 'friend-main' },
            h('strong', { text: f.n || '' }),
            h('span', { class: `fresh fresh-${fr}`, text: meta }),
          ),
          h('button', { class: 'icon-btn', type: 'button', 'aria-pressed': String(Boolean(f.f)), 'aria-label': t('friends.fav'), dataset: { act: 'fav' }, text: f.f ? '⭐' : '☆', onclick: () => actions.toggleFavorite(f) }),
          h('button', { class: 'icon-btn', type: 'button', 'aria-label': '⋯', dataset: { act: 'more' }, text: '⋯', onclick: () => openSheet({
            title: f.n,
            actions: [
              { label: t('friends.remove'), run: async () => { if (await confirmSheet({ title: t('friends.remove'), message: f.n, confirmLabel: t('friends.remove'), danger: true })) actions.removeFriend(f.uid); } },
              { label: t('friends.block'), danger: true, run: async () => { if (await confirmSheet({ title: t('friends.block'), message: f.n, confirmLabel: t('friends.block'), danger: true })) actions.block(f.uid); } },
            ],
          }) }),
        );
      }),
    );
  };

  function renderNow() {
    const active = document.activeElement;
    const keepId = active && page.contains(active) ? active.id : '';
    const caret = keepId && 'selectionStart' in active ? active.selectionStart : null;
    page.replaceChildren(...[hero, shareCard(), listCard(), requestsCard(), searchCard(), nameCard()].filter(Boolean));
    if (keepId) { const el = page.querySelector(`#${keepId}`); if (el) { el.focus(); if (caret != null) try { el.setSelectionRange(caret, caret); } catch { /* 일부 입력 타입 */ } } }
  }
  const render = rafOnce(renderNow);
  const unsub = store.subscribe(['friends', 'friendRequests', 'outgoingReq', 'friendShares', 'share', 'ghostUntil', 'me', 'profile'], render);
  renderNow();
  const tick = setInterval(render, 30 * 1000); // 신선도 문구 갱신
  return { unmount() { unsub(); clearInterval(tick); clearTimeout(settle); } };
}
