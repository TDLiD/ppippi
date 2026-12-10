// 알림 팝업 (v3.5.0)
//  1) 대화 요청(인사) · 그룹 대화 초대: 수락/거절 버튼이 있는 팝업 카드 (처리하거나 닫기 전까지 유지)
//  2) 새 메시지: 지금 보고 있는 대화방이 아니면 상단 팝업(7초). 누르면 해당 대화방으로 이동
// 웹페이지는 앱이 닫혀 있으면 알림을 띄울 수 없다(푸시는 FCM 필요) — 앱이 열려 있는 동안 동작한다.
import { h } from '../utils/dom.js';
import { store } from '../core/state.js';
import { actions } from '../core/actions.js';
import { t } from '../i18n/index.js';
import { avatarEl } from './avatar.js';
import { load } from '../utils/storage.js';
import { showLocalNotification } from '../services/install.js';

const MSG_MS = 7000;
const MAX_CARDS = 4;

let disposePrev = null;
export function initNotify() {
  // v5.9.7: 어떤 이유로든 두 번 초기화돼도(캐시 섞임·재마운트) 팝업 호스트/구독은 항상 하나만 둔다
  if (disposePrev) { try { disposePrev(); } catch { /* 이전 인스턴스 정리 실패는 무시 */ } disposePrev = null; }
  document.querySelectorAll('#pop-host').forEach((n) => n.remove());
  // 자동화 브라우저(Playwright 등, navigator.webdriver) + 데모 모드에서는 팝업을 끈다: 기존 자동 테스트의 클릭을 가리지 않게 하기 위함. 실사용 브라우저는 webdriver=false 라 영향 없음.
  const muted = () => navigator.webdriver === true && store.get().backendKind === 'demo';
  const host = h('div', { class: 'pop-host', id: 'pop-host', 'aria-live': 'polite' });
  document.body.append(host);
  const reqCards = new Map(); // 'w:uid' | 'i:gid' → el
  const dismissed = new Set(); // 사용자가 닫은 요청(이번 세션 동안 다시 띄우지 않음; 받은 인사/초대 목록에는 남는다)
  const lastT = new Map();
  let primed = false;
  const me = () => store.get().user?.uid;

  function trim() { while (host.children.length > MAX_CARDS) host.firstElementChild.remove(); }
  function close(el, key) { el.remove(); if (key) reqCards.delete(key); }

  function requestCard(key, avatarNode, title, sub, onAccept, onDecline) {
    const el = h('div', { class: 'pop req', role: 'alertdialog', 'aria-label': title, dataset: { kind: 'request', key } },
      avatarNode,
      h('div', { class: 'pop-main' }, h('strong', { text: title }), h('span', { text: sub })),
      h('div', { class: 'pop-actions' },
        h('button', { class: 'btn btn-primary btn-sm', type: 'button', dataset: { act: 'pop-accept' }, text: t('pop.accept'), onclick: async () => { el.querySelectorAll('button').forEach((b) => { b.disabled = true; }); await onAccept(); close(el, key); } }),
        h('button', { class: 'btn btn-soft btn-sm', type: 'button', dataset: { act: 'pop-decline' }, text: t('pop.decline'), onclick: async () => { el.querySelectorAll('button').forEach((b) => { b.disabled = true; }); await onDecline(); close(el, key); } })),
      h('button', { class: 'x', type: 'button', 'aria-label': t('common.close'), text: '✕', onclick: () => { dismissed.add(key); close(el, key); } }));
    host.append(el); trim();
    return el;
  }

  function syncRequests() {
    const s = store.get();
    if (s.phase !== 'ready' || !s.user || muted()) return;
    const live = new Set();
    for (const w of s.waves) {
      const key = `w:${w.from}`; live.add(key);
      if (reqCards.has(key) || dismissed.has(key)) continue;
      // v5.9.7: 같은 사람이 계정/기기 2개로 보낸 인사는 팝업을 하나만(이름이 같으면 한 장). 목록(메시지 탭)에는 모두 남는다.
      if ([...reqCards.values()].some((c) => c.dataset.who === `${w.n}|${w.e}`)) continue;
      if (document.hidden) showLocalNotification(t('pop.waveTitle', { name: w.n }), t('pop.waveSub'), `ppippi-${key}`, '#/friends');
      const card = requestCard(key, avatarEl(w.e, 'avatar sm', w.from), t('pop.waveTitle', { name: w.n }), t('pop.waveSub'),
        async () => { const id = await actions.acceptWave(w); if (id) location.hash = `#/chat/${id}`; },
        () => actions.declineWave(w));
      card.dataset.who = `${w.n}|${w.e}`;
      reqCards.set(key, card);
    }
    for (const inv of s.invites) {
      const key = `i:${inv.gid}`; live.add(key);
      if (reqCards.has(key) || dismissed.has(key)) continue;
      reqCards.set(key, requestCard(key, avatarEl(inv.be, 'avatar sm', inv.by), t('pop.inviteTitle', { name: inv.bn }), t('pop.inviteSub', { room: inv.n || t('grp.defaultTitle') }),
        async () => { const gid = await actions.acceptInvite(inv); if (gid) location.hash = `#/chat/${gid}`; },
        () => actions.declineInvite(inv)));
    }
    for (const [key, el] of reqCards) if (!live.has(key)) close(el, key); // 다른 곳에서 처리된 요청은 팝업도 닫는다
  }

  function messageCard(c) {
    const el = h('div', { class: 'pop msg', role: 'status', dataset: { kind: 'message', chat: c.id } },
      avatarEl(c.e, 'avatar sm', c.w),
      h('div', { class: 'pop-main', onclick: () => { location.hash = `#/chat/${c.id}`; close(el); } }, h('strong', { text: `💬 ${c.n || t('chat.default')}` }), h('span', { text: c.l || '' })),
      h('button', { class: 'x', type: 'button', 'aria-label': t('common.close'), text: '✕', onclick: () => close(el) }));
    host.append(el); trim();
    setTimeout(() => el.remove(), MSG_MS);
    if (document.hidden) showLocalNotification(c.n || 'ppippi', c.l || '', `ppippi-${c.id}`, `#/chat/${c.id}`);
  }

  function syncMessages() {
    const s = store.get();
    if (s.phase !== 'ready' || !s.user || muted()) return;
    for (const c of s.chats) {
      const prev = lastT.get(c.id);
      lastT.set(c.id, c.t);
      if (!primed) continue;
      const newer = prev === undefined ? true : c.t > prev;
      if (!newer || !c.lu || c.lu === me()) continue;
      const viewing = location.hash.startsWith(`#/chat/${c.id}`) && !document.hidden;
      if (!viewing && !(load('prefs', {}).mutedChats || []).includes(c.id)) messageCard(c); // v5.6.0 대화 알림 끄기(이 기기에서 팝업/알림만 끈다. 메시지는 그대로 받는다)
    }
  }

  // 로그인 직후 3초는 '이미 있던 대화'를 기준선으로 기록만 하고(과거 메시지로 팝업이 쏟아지지 않게), 그 뒤 새로 오는 것만 알린다
  let primeTimer = 0;
  const armPrime = () => { clearTimeout(primeTimer); if (store.get().phase === 'ready') primeTimer = setTimeout(() => { primed = true; }, 3000); };
  const un = store.subscribe(['phase', 'waves', 'invites'], syncRequests);
  const un2 = store.subscribe(['phase', 'chats'], syncMessages);
  store.subscribe(['phase'], () => { armPrime(); if (store.get().phase !== 'ready') { host.replaceChildren(); reqCards.clear(); dismissed.clear(); lastT.clear(); primed = false; } });
  armPrime(); syncRequests(); syncMessages();
  disposePrev = () => { un(); un2(); host.remove(); };
  return disposePrev;
}
