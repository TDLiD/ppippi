// 1:1 채팅. 최근 50개만 구독(onChildAdded), 화면에는 최대 200개 노드만 유지, 나갈 때 구독 해제.
import { h, setText } from '../../utils/dom.js';
import { store } from '../../core/state.js';
import { actions } from '../../core/actions.js';
import { LIMITS } from '../../config/constants.js';
import { formatClock } from '../../utils/geo.js';
import { rafOnce } from '../../utils/throttle.js';
import { confirmSheet, openSheet } from '../sheet.js';
import { REPORT_REASONS } from '../../config/constants.js';
import { t, getLang } from '../../i18n/index.js';
import { setAvatar, avatarText } from '../avatar.js';

const LOCALES = { ko: 'ko-KR', en: 'en-US', id: 'id-ID', ja: 'ja-JP', zh: 'zh-CN' };
const dayKey = (ts) => { const d = new Date(ts); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
function dayLabel(ts) {
  const now = Date.now();
  if (dayKey(ts) === dayKey(now)) return t('date.today');
  if (dayKey(ts) === dayKey(now - 86400000)) return t('date.yesterday');
  return new Intl.DateTimeFormat(LOCALES[getLang()] || 'en-US', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' }).format(ts);
}

export function mount(root, { id }) {
  const chatOf = () => store.get().chats.find((c) => c.id === id);
  const meUid = store.get().user.uid;

  const avatar = h('span', { class: 'avatar sm', 'aria-hidden': 'true' });
  const title = h('strong', { class: 'chat-title' });
  const moreBtn = h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('common.more'), text: '⋯' });
  const list = h('div', { class: 'msgs', role: 'log', 'aria-live': 'polite' });
  const input = h('input', { class: 'input', type: 'text', maxlength: LIMITS.MSG_MAX, placeholder: t('chat.ph'), autocomplete: 'off', 'aria-label': t('chat.msg') });
  const send = h('button', { class: 'btn btn-primary', type: 'submit', text: t('chat.send') });
  const form = h('form', { class: 'composer' }, input, send);
  const ice = h('div', { class: 'icebreakers', 'aria-label': t('ice.title') }, [1, 2, 3, 4].map((n) => h('button', { type: 'button', text: t(`ice.${n}`), onclick: () => { input.value = t(`ice.${n}`); input.focus(); } })));
  const notice = h('p', { class: 'chat-notice', text: t('chat.notice') });

  root.append(
    h('section', { class: 'chat' },
      h('header', { class: 'chat-head' },
        h('a', { class: 'icon-btn', href: '#/inbox', 'aria-label': t('common.back') , text: '←' }),
        avatar, title, h('span', { class: 'spacer' }), moreBtn),
      list, ice, notice, form,
    ),
  );

  const paintHead = () => {
    const c = chatOf();
    setAvatar(avatar, c?.e || '💬', c?.w);
    setText(title, c?.n || t('chat.default'));
    send.disabled = !c;
  };
  paintHead();
  const unsubStore = store.subscribe(['chats'], paintHead);

  // ── 메시지 수신: 한 프레임에 모아서 DOM 에 추가 ──
  const seen = new Set();
  const pending = []; // 낙관적으로 먼저 그린 내 메시지 [{el, text}] — 서버 에코가 오면 교체
  let lastDay = '';
  let queue = [];
  const flush = rafOnce(() => {
    if (!queue.length) return;
    const nearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 90;
    const lastMine = queue[queue.length - 1].u === meUid;
    const frag = document.createDocumentFragment();
    for (const m of queue) {
      if (m.u === meUid) { // 내 메시지 에코 → 대기 중이던 말풍선 제거(중복 방지)
        const k = pending.findIndex((p) => p.text === m.x && !p.failed);
        if (k >= 0) pending.splice(k, 1)[0].el.remove();
      }
      const dk = dayKey(m.t);
      if (dk !== lastDay) { lastDay = dk; frag.append(h('div', { class: 'date-sep', text: dayLabel(m.t) })); }
      frag.append(h('div', { class: `msg ${m.u === meUid ? 'mine' : 'theirs'}` },
        h('div', { class: 'bubble', text: m.x }),
        h('span', { class: 'time', text: formatClock(m.t) })));
    }
    ice.hidden = true;
    queue = [];
    list.append(frag);
    while (list.childElementCount > LIMITS.CHAT_DOM_MAX) list.firstElementChild.remove();
    if (nearBottom || lastMine) list.scrollTop = list.scrollHeight;
  });
  const unsubMsgs = actions.subscribeMessages(
    id,
    (m) => { if (seen.has(m.id)) return; seen.add(m.id); queue.push(m); flush(); },
    () => { notice.textContent = t('chat.cannotOpen'); send.disabled = true; },
  );

  async function deliver(text, entry) {
    if (!entry) {
      const state = h('span', { class: 'state', text: t('chat.sending') });
      const el = h('div', { class: 'msg mine pending' }, h('div', { class: 'bubble', text }), state);
      list.append(el);
      list.scrollTop = list.scrollHeight;
      ice.hidden = true;
      entry = { el, text, state, failed: false };
      pending.push(entry);
    } else {
      entry.failed = false; entry.el.className = 'msg mine pending'; entry.state.replaceChildren(t('chat.sending'));
    }
    const ok = await actions.sendMessage(id, text);
    if (ok) { // 성공: 서버 에코가 말풍선을 대체한다(정제된 텍스트가 달라 매칭 안 되면 4초 뒤 정리)
      setTimeout(() => { const k = pending.indexOf(entry); if (k >= 0 && !entry.failed) { pending.splice(k, 1); entry.el.remove(); } }, 4000);
      return;
    }
    entry.failed = true;
    entry.el.className = 'msg mine failed';
    entry.state.replaceChildren(t('chat.failed'), h('button', { type: 'button', text: t('chat.retry'), onclick: () => deliver(text, entry) }));
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    await deliver(text);
    input.focus();
  });

  moreBtn.addEventListener('click', () => {
    const c = chatOf();
    if (!c) return;
    openSheet({
      title: `${avatarText(c.e)} ${c.n}`.trim(),
      actions: [
        { label: t('common.report'), run: () => openSheet({ title: t('report.title'), actions: REPORT_REASONS.map((r) => ({ label: t(`rr.${r}`), run: () => actions.report(c.w, r) })) }) },
        { label: t('common.blockDo'), danger: true, run: async () => {
          if (await confirmSheet({ title: t('block.confirmTitle', { name: c.n }), message: t('block.msgChat'), confirmLabel: t('common.block'), danger: true })) { await actions.block(c.w); location.hash = '#/nearby'; }
        } },
      ],
    });
  });

  setTimeout(() => input.focus({ preventScroll: true }), 50);
  // 키보드가 열리거나 닫혀 보이는 영역이 바뀌면 최신 메시지가 보이도록 맨 아래로
  const vv = window.visualViewport;
  const toBottom = () => requestAnimationFrame(() => { list.scrollTop = list.scrollHeight; });
  vv?.addEventListener('resize', toBottom);
  input.addEventListener('focus', () => setTimeout(toBottom, 300));

  return {
    unmount() { vv?.removeEventListener('resize', toBottom); unsubStore(); unsubMsgs?.(); queue = []; seen.clear(); },
  };
}
