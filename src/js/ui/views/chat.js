// 1:1 채팅. 최근 50개만 구독(onChildAdded), 화면에는 최대 200개 노드만 유지, 나갈 때 구독 해제.
import { h, setText } from '../../utils/dom.js';
import { store } from '../../core/state.js';
import { actions } from '../../core/actions.js';
import { LIMITS, MEET, MAX_GROUP_INVITES } from '../../config/constants.js';
import { formatClock } from '../../utils/geo.js';
import { rafOnce } from '../../utils/throttle.js';
import { confirmSheet, openSheet } from '../sheet.js';
import { openReportSheet } from '../report-sheet.js';
import { toast } from '../toast.js';
import { activeRes, canMessage, restrictionText } from '../../services/trust.js';
import { FEEDBACK_CATS } from '../../config/trust-defaults.js';
import { load, save } from '../../utils/storage.js';
import { t, getLang } from '../../i18n/index.js';
import { setAvatar, avatarText, avatarEl } from '../avatar.js';
import { scan, needsSendConfirm, hasContactInfo } from '../../services/msgguard.js';
import { isNewAccount } from '../../services/newaccount.js';
import { segments, stars, maskEnabled } from '../../services/profanity.js';
import { parseM } from '../../services/plan.js';
import { INTEREST_BY_ID } from '../../config/constants.js';
import { interestLabel } from '../../i18n/index.js';
import { emoPanel, parseSticker, stickerEl, stickerToken, caption as stickerCaption } from '../emoticons.js';
import { suggest } from '../../services/quicksuggest.js';
import { mountWeatherFx, wxAllowed, setWxPref } from '../weather-fx.js';
import { fetchWeather } from '../../services/placeinfo.js';
import { openProfilePopup } from '../components/profile-popup.js';
import { parsePager, encodePager, pagerAlert } from '../../services/pager.js';
import { pagerBubble, openPagerSheet } from '../components/pager-sheet.js';
import { translateNative, webTranslateUrl, nativeSupported, detectScript } from '../../services/translate.js';

const LOCALES = { ko: 'ko-KR', en: 'en-US', id: 'id-ID', ja: 'ja-JP', zh: 'zh-CN' };
const dayKey = (ts) => { const d = new Date(ts); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
function dayLabel(ts) {
  const now = Date.now();
  if (dayKey(ts) === dayKey(now)) return t('date.today');
  if (dayKey(ts) === dayKey(now - 86400000)) return t('date.yesterday');
  return new Intl.DateTimeFormat(LOCALES[getLang()] || 'en-US', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' }).format(ts);
}

/** 일반 말풍선 — 스티커 토큰이면 그림으로 */
function bubbleOf(text, { mask = false } = {}) {
  const pg = parsePager(text);
  if (pg) return pagerBubble(pg); // v6.10.0 삐삐 메시지
  const i = parseSticker(text);
  if (i >= 0) return h('div', { class: 'bubble sticker-bubble', dataset: { kind: 'sticker' } }, stickerEl(i));
  // v5.5.0: 받은 메시지의 비속어는 별표로 가리고, 별표를 누르면 원문을 보여 준다(다시 누르면 가림). 설정에서 끌 수 있다.
  const segs = mask && maskEnabled() ? segments(text) : null;
  if (!segs || !segs.some((p) => p.bad)) return h('div', { class: 'bubble', text });
  return h('div', { class: 'bubble has-mask' }, segs.map((p) => {
    if (!p.bad) return p.s;
    const b = h('button', { type: 'button', class: 'masked', title: t('mask.tap'), 'aria-label': t('mask.tap'), 'aria-pressed': 'false', text: stars(p.s) });
    b.addEventListener('click', () => { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on)); b.classList.toggle('shown', on); b.textContent = on ? p.s : stars(p.s); });
    return b;
  }));
}

/** v6.14.7: 번역 도착 언어를 고를 수 있다(한국어 · English · Bahasa Indonesia, 내 화면 언어가 일본어·중국어면 그것도).
 *  처음엔 지난번에 고른 언어(없으면 내 화면 언어)로 번역하고, 원문이 이미 그 언어면 다른 언어로 자동 전환한다. */
const TR_NAMES = { ko: '한국어', en: 'English', id: 'Bahasa Indonesia', ja: '日本語', zh: '中文' };
const trLangs = () => { const mine = getLang(); return ['ko', 'en', 'id', ...(TR_NAMES[mine] && !['ko', 'en', 'id'].includes(mine) ? [mine] : [])]; };
function trFirstTarget(text) {
  const pref = load('prefs', {}).trTo; const langs = trLangs();
  const to = langs.includes(pref) ? pref : getLang(); const src = detectScript(text);
  if (src && src === to) return langs.find((l) => l !== src && l !== to) || to;
  return to;
}
/** v6.2.0: 받은 말풍선에 '번역' 버튼 — 기기 안 번역(지원 시) 또는 눌렀을 때만 Google 번역 새 탭 */
function withTranslate(bubble, text, hint) {
  if (bubble.dataset.kind || !String(text || '').trim()) return bubble;
  const res = h('div', { class: 'tr-res' });
  const bar = h('div', { class: 'tr-langs', role: 'group', 'aria-label': t('tr.to') });
  const out = h('div', { class: 'tr-out', hidden: true }, res, bar);
  const btn = h('button', { type: 'button', class: 'tr-btn', dataset: { act: 'translate' }, text: `🌐 ${t('tr.btn')}`, title: nativeSupported() ? t('tr.noteNative') : t('tr.noteWeb') });
  const chips = trLangs().map((l) => { const c = h('button', { type: 'button', class: 'tr-lang', dataset: { to: l }, 'aria-pressed': 'false', text: TR_NAMES[l] }); c.addEventListener('click', () => run(l, false)); bar.append(c); return c; });
  let seq = 0;
  async function run(to, auto) {
    const my = ++seq;
    for (const c of chips) { const on = c.dataset.to === to; c.setAttribute('aria-pressed', String(on)); c.classList.toggle('on', on); }
    setText(res, t('tr.busy'));
    const r = await translateNative(text, to, { hint });
    if (my !== seq) return; // 그 사이 다른 언어를 눌렀다
    if (r.ok) { setText(res, r.text); save('prefs', { ...load('prefs', {}), trTo: to }); return; }
    if (r.reason === 'same') {
      const alt = auto ? trLangs().find((l) => l !== to && l !== r.from) : null; // 처음 열 때만 자동으로 다른 언어로
      if (alt) { run(alt, false); return; }
      setText(res, t('tr.sameLang', { lang: TR_NAMES[to] })); return;
    }
    res.replaceChildren(h('a', { href: webTranslateUrl(text, to), target: '_blank', rel: 'noopener noreferrer', text: `${t('tr.web')} (${TR_NAMES[to]})` }), h('small', { class: 'muted', text: ` ${t('tr.noteWeb')}` }));
  }
  btn.addEventListener('click', () => {
    if (!out.hidden) { out.hidden = true; return; }
    out.hidden = false; run(trFirstTarget(text), true);
  });
  bubble.append(btn, out);
  return bubble;
}

/** v6.12.8: 사진 말풍선(누르면 크게 보기) */
function imgBubble(m) {
  const img = h('img', { class: 'chat-img', src: m.im, alt: t('chat.img.alt'), loading: 'lazy', draggable: 'false' });
  const b = h('div', { class: 'bubble img-bubble', dataset: { kind: 'img' }, role: 'button', tabindex: '0', 'aria-label': t('chat.img.alt') }, img);
  const open = () => {
    const dlg = h('dialog', { class: 'img-zoom' }, h('img', { src: m.im, alt: t('chat.img.alt') }), h('button', { class: 'btn btn-soft btn-sm', type: 'button', text: t('common.close'), onclick: () => dlg.close() }));
    dlg.addEventListener('close', () => dlg.remove()); dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }); document.body.append(dlg); dlg.showModal();
  };
  b.addEventListener('click', open); b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  return b;
}

/** 만남 제안 카드(시간·장소·메모·지도 링크). 지도 링크는 좌표/장소명만 인코딩해 만든 https 주소 */
function meetCard(m) {
  const when = new Intl.DateTimeFormat(LOCALES[getLang()] || 'en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(m.mt);
  const url = Number.isFinite(m.mla) && Number.isFinite(m.mlo)
    ? `https://www.google.com/maps?q=${m.mla},${m.mlo}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(m.mp)}`;
  return h('div', { class: 'bubble meet-card', dataset: { kind: 'meet' } },
    h('strong', { class: 'meet-head', text: `📅 ${t('meet.card')}` }),
    h('div', { class: 'meet-row', text: `🕒 ${when}` }),
    h('div', { class: 'meet-row', text: `📍 ${m.mp}${Number.isFinite(m.mla) ? ' ≈' : ''}` }),
    m.mn && h('div', { class: 'meet-row muted', text: m.mn }),
    h('button', { class: 'btn btn-soft btn-sm meet-safe', type: 'button', dataset: { act: 'meet-safe' }, text: `🛡️ ${t('sf.fromMeet')}`, onclick: () => { actions.tripPrefill({ place: m.mp, at: m.mt, dest: Number.isFinite(m.mla) ? { lat: m.mla, lng: m.mlo } : null }); location.hash = '#/safety'; } }),
    h('a', { class: 'meet-link', href: url, target: '_blank', rel: 'noopener noreferrer', text: t('meet.map') }));
}

export function mount(root, { id }) {
  const chatOf = () => store.get().chats.find((c) => c.id === id);
  const meUid = store.get().user.uid;
  // v6.2.0: 받은 말풍선(번역 버튼 포함). 로마자 문장의 원문 언어 힌트 = 상대가 할 수 있는 언어 중 내 언어가 아닌 첫 번째
  const hintLang = () => { const c = store.get().chats.find((x) => x.id === id); if (!c || c.g) return ''; const s0 = store.get(); const o = [...s0.nearby, ...s0.countryUsers, ...s0.friends, ...s0.dailyPool].find((u) => u.uid === c.w); return String(o?.l || '').split(',').find((x) => x && x !== getLang() && (x === 'id' || x === 'en')) || ''; };
  const rxBubble = (m) => (m.u === meUid ? bubbleOf(m.x, { mask: false }) : withTranslate(bubbleOf(m.x, { mask: true }), m.x, hintLang()));

  const avatar = h('span', { class: 'avatar sm', 'aria-hidden': 'true' });
  const title = h('strong', { class: 'chat-title' });
  const stack = h('div', { class: 'member-stack', role: 'list', 'aria-label': t('grp.members'), hidden: true }); // v6.12.7: 그룹 참여자 프로필
  const titleBox = h('div', { class: 'chat-titlebox' }, title, stack);
  const addBtn = h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('grp.add'), title: t('grp.add'), dataset: { act: 'add-people' }, text: '👥＋' });
  const callBtn = h('button', { class: 'icon-btn', type: 'button', id: 'call-btn', 'aria-label': t('call.start'), title: t('call.start'), dataset: { act: 'call' }, text: '📞', onclick: () => actions.callStart(id) });
  const reportBtn = h('button', { class: 'icon-btn chat-safe-btn', type: 'button', id: 'chat-report', 'aria-label': t('common.report'), title: t('common.report'), text: '🚩', onclick: () => { const c = chatOf(); if (c && !c.g) openReportSheet(c.w, 'chat', { withContext: true }); } });
  const blockBtn = h('button', { class: 'icon-btn chat-safe-btn', type: 'button', id: 'chat-block', 'aria-label': t('common.blockDo'), title: t('common.blockDo'), text: '🚫', onclick: async () => {
    const c = chatOf(); if (!c || c.g) return;
    if (await confirmSheet({ title: t('block.confirmTitle', { name: c.n }), message: t('block.msgChat'), confirmLabel: t('common.block'), danger: true })) { await actions.block(c.w); location.hash = '#/inbox'; }
  } });
  const moreBtn = h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('common.more'), text: '⋯' });
  const list = h('div', { class: 'msgs', role: 'log', 'aria-live': 'polite' });
  const msgsWrap = h('div', { class: 'msgs-wrap' }, list);
  const input = h('input', { class: 'input', type: 'text', maxlength: LIMITS.MSG_MAX, placeholder: t('chat.ph'), autocomplete: 'off', 'aria-label': t('chat.msg') });
  const send = h('button', { class: 'btn btn-primary', type: 'submit', text: t('chat.send') });
  const meetBtn = h('button', { class: 'icon-btn meet-btn', type: 'button', 'aria-label': t('meet.btn'), title: t('meet.btn'), dataset: { act: 'meet' }, text: '📅' });
  const emoBtn = h('button', { class: 'icon-btn emo-btn', type: 'button', 'aria-label': t('emo.btn'), title: t('emo.btn'), 'aria-expanded': 'false', dataset: { act: 'emo' }, text: '😊' });
  // v6.0.7: 카카오톡식 — 이모티콘 패널을 열면 키보드를 닫고(입력줄 바로 아래 패널), 입력창을 누르면 패널을 닫고 키보드로 돌아간다.
  // 문구·스티커를 고를 때 입력창에 포커스를 주지 않아 키보드가 다시 올라오지 않는다(전송 버튼만 보임).
  let caret = null; // 입력창이 포커스를 잃기 전의 커서 위치
  input.addEventListener('blur', () => { try { caret = input.selectionStart; } catch { caret = null; } });
  const insertText = (x) => { // 커서 위치에 끼워 넣기(길이 제한 안에서)
    const focused = document.activeElement === input;
    const len = input.value.length;
    const a = Math.min(len, (focused ? input.selectionStart : caret) ?? len); const b = Math.min(len, Math.max(a, (focused ? input.selectionEnd : a) ?? a));
    const v = input.value.slice(0, a) + x + input.value.slice(b);
    if (v.length > LIMITS.MSG_MAX) return;
    input.value = v; const pos = a + x.length; caret = pos;
    if (focused) { try { input.setSelectionRange(pos, pos); } catch { /* 일부 브라우저 */ } }
  };
  const panel = emoPanel({
    onText: insertText,
    onSticker: async (token) => { if (actions.guestGate('chat')) return; await deliver(token); }, // 스티커는 바로 전송, 패널은 열어 둔 채(연속 전송)
  });
  const pagerBtn = h('button', { class: 'icon-btn pager-btn', type: 'button', id: 'pager-btn', 'aria-label': t('pager.btn'), title: t('pager.btn'), dataset: { act: 'pager' }, text: '📟' });
  const form = h('form', { class: 'composer' }, meetBtn, emoBtn, pagerBtn, input, send);
  // v6.12.8: 자주 쓰는 말(안녕·밥·날씨·보고싶어 …)을 치면 어울리는 스티커·이모지를 입력창 위에 띄운다. 스티커는 누르면 바로 전송, 이모지는 입력창 글 뒤에 붙인다.
  const sugg = h('div', { class: 'sugg-bar', role: 'group', 'aria-label': t('sugg.label'), hidden: true });
  let suggT = 0;
  const paintSugg = () => {
    const found = suggest(input.value.slice(-80), 3);
    if (!found.length) { sugg.hidden = true; sugg.replaceChildren(); return; }
    const stickers = found.filter((x) => x.st >= 0);
    const emojis = [...new Set(found.map((x) => x.emoji))];
    sugg.replaceChildren(
      ...stickers.map((x) => h('button', { class: 'sugg-chip sugg-st', type: 'button', dataset: { st: String(x.st) }, 'aria-label': `${t('sugg.send')} ${stickerCaption(x.st)}`,
        onclick: async () => { if (actions.guestGate('chat')) return; sugg.hidden = true; await deliver(stickerToken(x.st)); } }, stickerEl(x.st))),
      ...emojis.map((e) => h('button', { class: 'sugg-chip sugg-em', type: 'button', dataset: { em: e }, 'aria-label': `${t('sugg.add')} ${e}`, text: e,
        onclick: () => { insertText(e); input.focus(); paintSugg(); } })));
    sugg.hidden = false;
  };
  input.addEventListener('input', () => { clearTimeout(suggT); suggT = setTimeout(paintSugg, 120); });
  form.addEventListener('submit', () => { clearTimeout(suggT); sugg.hidden = true; });
  const toBottomSoon = () => requestAnimationFrame(() => { list.scrollTop = list.scrollHeight; });
  function setPanel(on) {
    if (panel.hidden === !on) return;
    panel.hidden = !on; emoBtn.setAttribute('aria-expanded', String(on)); form.classList.toggle('emo-on', on); form.closest('.chat')?.classList.toggle('emo-open', on);
    if (on) { if (document.activeElement === input) input.blur(); setTimeout(toBottomSoon, 60); setTimeout(toBottomSoon, 300); } // 키보드 닫기 + 최신 대화가 보이게
  }
  pagerBtn.addEventListener('click', () => { if (actions.guestGate('chat')) return; openPagerSheet({ onSend: (d) => { save('ach.pager', true); deliver(encodePager(d)); } }); });
  emoBtn.addEventListener('pointerdown', (e) => e.preventDefault()); // 버튼을 눌러도 입력창 포커스(키보드)가 흔들리지 않게
  emoBtn.addEventListener('click', () => { if (panel.hidden) setPanel(true); else { setPanel(false); input.focus(); } });
  input.addEventListener('focus', () => setPanel(false));
  const resBar = h('p', { class: 'chat-res small', id: 'chat-res', role: 'status', hidden: true }); // v5.6.0 메시지 제한 안내(실제 차단은 서버 규칙)
  // v4.0.0: 공통 관심사·목적이 있으면 그것을 소재로 한 첫 마디를 앞에 추천한다(정해진 4개는 뒤에 그대로)
  const iceTexts = () => {
    const c = chatOf(); const s = store.get(); const out = [];
    const other = c && !c.g ? [...s.nearby, ...s.countryUsers, ...s.friends, ...s.dailyPool].find((u) => u.uid === c.w) : null;
    if (other) {
      const mine = new Set(String(s.profile?.i || '').split(',').filter(Boolean));
      const common = String(other.i || '').split(',').filter((x) => mine.has(x) && INTEREST_BY_ID[x]);
      if (common[0]) out.push(t('ice.common', { x: interestLabel(common[0], INTEREST_BY_ID[common[0]].label) }));
      const mg = new Set(parseM(s.profile?.m).goals); const og = parseM(other.m).goals.find((g) => mg.has(g));
      if (og) out.push(t('ice.goal', { x: t(`goal.${og}`) }));
    }
    return [...out, ...[1, 2, 3, 4].map((n) => t(`ice.${n}`))].slice(0, 4);
  };
  const ice = h('div', { class: 'icebreakers', 'aria-label': t('ice.title') });
  const paintIce = () => ice.replaceChildren(...iceTexts().map((x) => h('button', { type: 'button', text: x, onclick: () => { input.value = x; input.focus(); } })), h('button', { type: 'button', class: 'ice-pager', text: `📟 ${t('pager.btn')}`, onclick: () => pagerBtn.click() })); // v6.10.0: 첫 인사로 삐삐도
  paintIce();
  // v5.7.0 안전 배너: 1:1 대화에서 돈·개인정보 요구 주의를 한 번 안내(닫으면 이 대화에서는 다시 안 보임)
  const seenKey = `ppippi.chatSafe.${id}`;
  const bannerSeen = () => { try { return localStorage.getItem(seenKey) === '1'; } catch { return false; } };
  const safeBanner = h('div', { class: 'chat-safe-banner', id: 'chat-safe-banner', role: 'note', hidden: true },
    h('span', { 'aria-hidden': 'true', text: '🛡️' }),
    h('p', { class: 'small', text: t('chat.safeBanner') }),
    h('button', { class: 'btn btn-soft btn-sm', type: 'button', id: 'chat-safe-ok', text: t('chat.safeOk'), onclick: () => { try { localStorage.setItem(seenKey, '1'); } catch { /* 무시 */ } safeBanner.hidden = true; } }));
  const notice = h('p', { class: 'chat-notice', text: t('chat.notice') });
  const replyBar = h('div', { class: 'reply-bar', hidden: true }); let replyTo = null; // v6.13.0: 답장 대상 {id,q}

  root.append(
    h('section', { class: 'chat' },
      h('header', { class: 'chat-head' },
        h('a', { class: 'icon-btn', href: '#/inbox', 'aria-label': t('common.back') , text: '←' }),
        avatar, titleBox, h('span', { class: 'spacer' }), callBtn, addBtn, reportBtn, blockBtn, moreBtn),
      safeBanner, msgsWrap, ice, notice, resBar, replyBar, sugg, form, panel,
    ),
  );

  const paintHead = () => {
    const c = chatOf();
    setAvatar(avatar, c?.e || '💬', c?.w);
    setText(title, c?.n || t('chat.default'));
    callBtn.hidden = Boolean(c?.g); // 음성 통화는 1:1 대화방만
    reportBtn.hidden = blockBtn.hidden = !c || Boolean(c.g);
    safeBanner.hidden = !c || Boolean(c.g) || bannerSeen();
    send.disabled = !c;
    if (c?.g) loadMembers(); else stack.hidden = true;
  };
  // v6.12.7: 참여자 카드(이름·아바타) — 그룹 상단 표시와 말풍선 옆 프로필에 쓴다
  const cards = {}; const avFill = new Set();
  const memberAv = (uid, cls = 'avatar xs msg-av') => { const el = h('span', { class: cls, 'aria-hidden': 'true', dataset: { uid } }); const c0 = cards[uid]; if (c0) setAvatar(el, c0.e || '🙂', uid); else { setAvatar(el, '🙂'); avFill.add(el); } return el; };
  const fillAvs = () => { for (const el of avFill) { const c0 = cards[el.dataset.uid]; if (c0) { setAvatar(el, c0.e || '🙂', el.dataset.uid); avFill.delete(el); } else if (!el.isConnected) avFill.delete(el); } };
  let membersAt = 0; let loadingMembers = false;
  async function loadMembers(force) {
    if (loadingMembers || (!force && Date.now() - membersAt < 20000)) return;
    loadingMembers = true;
    try {
      const ids = await actions.getMembers(id); const got = await actions.memberCards(ids);
      Object.assign(cards, got); membersAt = Date.now();
      stack.replaceChildren(...ids.slice(0, 12).map((u) => { const el = memberAv(u, 'avatar xs stack-av'); el.setAttribute('role', 'listitem'); el.title = u === meUid ? t('grp.me') : (cards[u]?.n || ''); if (u !== meUid) wireProfile(el, u); return el; }), ...(ids.length > 12 ? [h('span', { class: 'stack-more', text: `+${ids.length - 12}` })] : []));
      stack.hidden = !ids.length; fillAvs();
    } catch { /* 참여자 표시는 부가 기능 */ } finally { loadingMembers = false; }
  }
  paintHead();
  const unsubStore = store.subscribe(['chats'], paintHead);
  const paintRes = () => { const res = activeRes(store.get().trust?.res); const bad = !canMessage(res); resBar.hidden = !bad; if (bad) resBar.textContent = `⛔ ${restrictionText(res, t)}`; send.disabled = bad; };
  const unsubRes = store.subscribe(['trust'], paintRes); paintRes();

  // ── v6.13.0: 말풍선 메뉴(답장·복사·삭제·신고) · 읽음 표시 · 글자 크기/고대비 ──
  const snippetOf = (m) => {
    if (m.d) return '';
    if (m.k === 'img') return `🖼 ${t('chat.img.alt')}`;
    if (m.k === 'meet') return `📅 ${t('meet.card')}`;
    if (parsePager(m.x)) return `📟 ${t('pager.btn')}`;
    const si = parseSticker(m.x); if (si >= 0) return stickerCaption(si) || '🙂';
    return String(m.x || '');
  };
  const whoOf = (m) => (m.u === meUid ? t('grp.me') : (m.un || cards[m.u]?.n || chatOf()?.n || ''));
  const replyQuote = (m) => `${whoOf(m)}: ${snippetOf(m)}`.replace(/\s+/g, ' ').slice(0, 60);
  function setReply(r) {
    replyTo = r; replyBar.hidden = !r; replyBar.replaceChildren();
    if (!r) return;
    replyBar.append(h('span', { class: 'rb-q', text: `↩ ${r.q}` }), h('button', { type: 'button', class: 'rb-x', 'aria-label': t('common.cancel'), text: '✕', onclick: () => setReply(null) }));
    input.focus();
  }
  function jumpTo(mid) {
    const el = mid ? list.querySelector(`.msg[data-mid="${CSS.escape(mid)}"]`) : null;
    if (!el) { toast(t('msg.gone'), 'info'); return; }
    el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1400);
  }
  async function copyText(x) {
    try { await navigator.clipboard.writeText(x); } catch { const ta = document.createElement('textarea'); ta.value = x; document.body.append(ta); ta.select(); try { document.execCommand('copy'); } catch { /* 무시 */ } ta.remove(); }
    toast(t('msg.copied'), 'ok');
  }
  let menuAt = 0;
  function openMsgMenu(m) {
    if (m.d || Date.now() - menuAt < 800) return; menuAt = Date.now();
    const c = chatOf(); const mine = m.u === meUid; const acts = [{ label: `↩ ${t('msg.reply')}`, run: () => setReply({ id: m.id, q: replyQuote(m) }) }, { label: `☺ ${t('react.add')}`, run: () => openReactPicker(m.id) }];
    if (!m.k && parseSticker(m.x) < 0 && !parsePager(m.x)) acts.push({ label: `📋 ${t('msg.copy')}`, run: () => copyText(m.x) });
    if (mine) acts.push({ label: `🗑 ${t('msg.delete')}`, danger: true, run: async () => { if (await confirmSheet({ title: t('msg.delTitle'), message: t('msg.delMsg'), confirmLabel: t('msg.delete'), danger: true })) actions.deleteMessage(id, m); } });
    else acts.push({ label: `🚩 ${t('common.report')}`, run: () => openReportSheet(c?.g ? m.u : c?.w, 'chat', { withContext: !c?.g }) });
    openSheet({ title: t('msg.menu'), message: snippetOf(m).slice(0, 60), actions: acts });
  }
  function attachLongPress(el, m) {
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); openMsgMenu(m); });
    let tm = 0; let sx = 0; let sy = 0; const cancel = () => { clearTimeout(tm); tm = 0; };
    el.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') return; sx = e.clientX; sy = e.clientY; tm = setTimeout(() => { tm = 0; navigator.vibrate?.(8); openMsgMenu(m); }, 500); });
    el.addEventListener('pointermove', (e) => { if (tm && Math.hypot(e.clientX - sx, e.clientY - sy) > 10) cancel(); });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(ev, cancel);
  }
  function buildMsg(m, theirAv) {
    const mine = m.u === meUid; const cg = chatOf();
    const bub = m.d ? h('div', { class: 'bubble deleted', text: `🚫 ${t('msg.deletedText')}` }) : (m.k === 'meet' ? meetCard(m) : m.k === 'img' ? imgBubble(m) : rxBubble(m));
    if (m.rq && !m.d && bub.classList?.contains('bubble')) bub.prepend(h('button', { type: 'button', class: 'quote', dataset: { act: 'quote' }, onclick: () => jumpTo(m.rp), text: m.rq }));
    const who = cg?.g && !mine && m.un ? h('span', { class: 'msg-who', text: m.un }) : null;
    const body = who ? h('div', { class: 'bwrap' }, who, bub) : bub;
    if (!mine) { if (theirAv) wireProfile(theirAv, m.u); if (who) wireProfile(who, m.u); }
    const rbox = h('div', { class: 'reacts', hidden: true });
    const col = h('div', { class: 'bcol' }, body, m.d ? null : rbox);
    const addBtn = !mine && !m.d ? h('button', { type: 'button', class: 'react-add', 'aria-label': t('react.add'), title: t('react.add'), dataset: { act: 'react-add' }, onclick: () => openReactPicker(m.id) }, h('span', { class: 'ra-ico', text: '☺' }), h('span', { class: 'ra-plus', text: '+' })) : null;
    const el = h('div', { class: `msg ${mine ? 'mine' : 'theirs'}${m.k === 'meet' ? ' meet' : ''}${theirAv ? ' has-av' : ''}${m.d ? ' is-del' : ''}`, dataset: { mid: m.id, t: String(m.t), u: m.u } },
      theirAv, col, addBtn, h('span', { class: 'time', text: formatClock(m.t) }),
      mine && !m.d ? h('button', { type: 'button', class: 'rcpt', hidden: true, onclick: showReaders }) : null,
      m.d ? null : h('button', { type: 'button', class: 'msg-more', 'aria-label': t('msg.menu'), title: t('msg.menu'), dataset: { act: 'msg-more' }, text: '⋮', onclick: () => openMsgMenu(m) }));
    if (!m.d) attachLongPress(el, m);
    el._m = m; paintReactsOne(el);
    return el;
  }
  function applyDeleted(m) {
    const el = list.querySelector(`.msg[data-mid="${CSS.escape(m.id)}"]`); if (!el) return;
    const theirAv = el.querySelector(':scope > .msg-av');
    el.replaceWith(buildMsg({ ...el._m, d: true, k: undefined, im: undefined, rq: undefined, rp: undefined }, theirAv));
    paintRcpts();
  }
  let reads = {};
  function paintRcpts() {
    const c = chatOf(); if (!c) return;
    const btns = [...list.querySelectorAll('.msg.mine[data-mid] .rcpt')];
    for (const b of btns) { b.hidden = true; b.textContent = ''; }
    const last = btns[btns.length - 1]; if (!last) return;
    const tt = Number(last.closest('.msg').dataset.t);
    const n = c.g ? Object.entries(reads).filter(([u, v]) => u !== meUid && v >= tt).length : (reads[c.w] >= tt ? 1 : 0);
    if (!n) return;
    last.hidden = false; last.textContent = c.g ? t('rcpt.n', { n }) : t('rcpt.read'); last.disabled = !c.g;
  }
  async function showReaders() {
    const c = chatOf(); if (!c?.g) return;
    const btns = [...list.querySelectorAll('.msg.mine[data-mid] .rcpt')]; const last = btns[btns.length - 1]; if (!last) return;
    const tt = Number(last.closest('.msg').dataset.t);
    const ids = await actions.getMembers(id); await loadMembers(true);
    const read = []; const unread = [];
    for (const u of ids) { if (u === meUid) continue; (reads[u] >= tt ? read : unread).push(cards[u]?.n || '…'); }
    openSheet({ title: t('rcpt.title'), message: `✓ ${t('rcpt.read')}: ${read.join(', ') || '-'}\n${t('rcpt.unread')}: ${unread.join(', ') || '-'}`, actions: [] });
  }
  let markAt = 0; let markTm = 0;
  function markSoon() {
    if (document.hidden) return; clearTimeout(markTm);
    markTm = setTimeout(() => { markAt = Date.now(); actions.markRead(id); }, Math.max(0, markAt + 2500 - Date.now()));
  }
  const onVis = () => { if (!document.hidden) markSoon(); };
  document.addEventListener('visibilitychange', onVis);
  const FS = [1, 1.15, 1.3, 1.5];
  const prefsNow = () => load('prefs', {});
  function applyView() {
    const el = root.querySelector('.chat'); if (!el) return; const p = prefsNow();
    el.style.setProperty('--chat-fs', String(FS[Math.min(3, Math.max(0, Number(p.chatFs) || 0))])); el.classList.toggle('hc', p.chatHc === true);
  }
  const setPref = (k, v) => save('prefs', { ...prefsNow(), [k]: v });
  const viewItems = () => [
    { label: `🔠 ${t('chat.fs')} (${(Number(prefsNow().chatFs) || 0) + 1}/4)`, run: () => { const lv = ((Number(prefsNow().chatFs) || 0) + 1) % 4; setPref('chatFs', lv); applyView(); toast(t('chat.fs.set', { n: lv + 1 }), 'ok'); toBottomSoon(); } },
    { label: `◐ ${prefsNow().chatHc ? t('chat.hc.off') : t('chat.hc.on')}`, run: () => { setPref('chatHc', !prefsNow().chatHc); applyView(); } },
    { label: `👁 ${prefsNow().noReadRcpt ? t('rcpt.sendOn') : t('rcpt.sendOff')}`, run: () => { const off = !prefsNow().noReadRcpt; setPref('noReadRcpt', off); toast(t(off ? 'rcpt.offDone' : 'rcpt.onDone'), 'ok'); } },
  ];

  // ── v6.13.2: 프로필 팝업 · 공감(이모티콘 반응, 1인당 메시지당 최대 3개) ──
  function wireProfile(el, uid) {
    if (el._pp) return; el._pp = true; el.classList.add('pp-click'); el.setAttribute('role', 'button'); el.tabIndex = 0; el.setAttribute('aria-label', t('pp.title'));
    const open = () => { const c0 = chatOf(); openProfilePopup(uid, cards[uid] || (c0 && !c0.g ? { n: c0.n, e: c0.e } : {})); };
    el.addEventListener('click', (e) => { e.stopPropagation(); open(); });
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  }
  const REACTS = ['❤️', '👍', '✅', '😄', '😮', '😢', '😍', '😆', '🥹', '🥰', '😘', '😎', '🙏', '👏', '👌', '🔥', '🎉', '💪', '😂', '🤣', '😭', '😡', '🤔', '😴', '🥳', '💯', '🙌', '🤝', '🍚', '☕', '🌧️', '☀️', '🌸', '🎶', '💖', '😅', '😉', '🤗', '😱', '🤩', '👀', '👋', '😇', '🥲'];
  const REACT_MAX = 3;
  let reactions = {}; // mid → { 이모지: [uid…] }
  const myReacts = (mid) => Object.entries(reactions[mid] || {}).filter(([, us]) => us.includes(meUid)).map(([e]) => e);
  function paintReactsOne(el) {
    const box = el.querySelector(':scope .reacts'); if (!box) return;
    const ents = Object.entries(reactions[el.dataset.mid] || {}).filter(([, us]) => us.length);
    box.hidden = !ents.length;
    box.replaceChildren(...ents.map(([em, us]) => h('button', { type: 'button', class: `rchip${us.includes(meUid) ? ' mine' : ''}`, dataset: { em }, 'aria-pressed': String(us.includes(meUid)), 'aria-label': `${em} ${us.length}`, onclick: () => toggleReact(el.dataset.mid, em) }, h('span', { text: em }), h('span', { class: 'rn', text: String(us.length) }))),
      ...(ents.length ? [h('button', { type: 'button', class: 'rwho', 'aria-label': t('react.who'), title: t('react.who'), onclick: () => showReactors(el.dataset.mid), text: '👤' })] : []));
  }
  const paintReactsAll = () => { for (const el of list.querySelectorAll('.msg[data-mid]')) paintReactsOne(el); };
  async function toggleReact(mid, em) {
    const mine = (reactions[mid]?.[em] || []).includes(meUid);
    if (!mine && myReacts(mid).length >= REACT_MAX) { toast(t('react.max', { n: REACT_MAX }), 'error'); return false; }
    const before = JSON.parse(JSON.stringify(reactions)); // 낙관적 반영, 실패하면 되돌림
    const byE = (reactions[mid] ??= {}); const us = (byE[em] ??= []);
    if (mine) us.splice(us.indexOf(meUid), 1); else us.push(meUid);
    if (!us.length) delete byE[em]; if (!Object.keys(byE).length) delete reactions[mid];
    paintReactsAll();
    const ok = await actions.setReaction(id, mid, em, !mine);
    if (!ok) { reactions = before; paintReactsAll(); } else if (!mine) { const p0 = load('prefs', {}); save('prefs', { ...p0, recentReacts: [em, ...(p0.recentReacts || []).filter((x) => x !== em)].slice(0, 9) }); }
    return ok;
  }
  function openReactPicker(mid) {
    const mineNow = () => new Set(myReacts(mid));
    const info = h('p', { class: 'muted small react-info' });
    const grid = h('div', { class: 'react-grid', role: 'group' });
    const recent = h('div', { class: 'react-grid react-recent', role: 'group' });
    const dlg = h('dialog', { class: 'sheet react-pick', 'aria-label': t('react.add') },
      h('div', { class: 'sheet-body' }, h('h3', { class: 'sheet-title', text: t('react.title') }), info,
        h('h4', { class: 'pp-h', text: t('react.recent') }), recent, h('h4', { class: 'pp-h', text: t('react.basic') }), grid,
        h('div', { class: 'sheet-actions' }, h('button', { class: 'btn btn-plain btn-block', type: 'button', text: t('common.close'), onclick: () => dlg.close() }))));
    const btn = (em) => { const b = h('button', { type: 'button', class: 'react-em', dataset: { em }, text: em, 'aria-label': em }); b.addEventListener('click', async () => { await toggleReact(mid, em); dlg.close(); }); return b; };
    const paint = () => { const set = mineNow(); info.textContent = t('react.count', { n: set.size, max: REACT_MAX }); for (const b of dlg.querySelectorAll('.react-em')) b.setAttribute('aria-pressed', String(set.has(b.dataset.em))); };
    recent.replaceChildren(...(load('prefs', {}).recentReacts || []).filter((e) => REACTS.includes(e)).map(btn)); recent.previousElementSibling.hidden = recent.hidden = !recent.childElementCount;
    grid.replaceChildren(...REACTS.map(btn)); paint();
    dlg.addEventListener('close', () => dlg.remove()); dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    document.body.append(dlg); dlg.showModal();
  }
  async function showReactors(mid) {
    const byE = reactions[mid] || {}; await loadMembers(true);
    const line = (u) => (u === meUid ? t('grp.me') : (cards[u]?.n || (chatOf() && !chatOf().g ? chatOf().n : '…')));
    openSheet({ title: t('react.who'), message: Object.entries(byE).map(([em, us]) => `${em}  ${us.map(line).join(', ')}`).join('\n'), actions: [] });
  }

  // ── 메시지 수신: 한 프레임에 모아서 DOM 에 추가 ──
  const seen = new Set();
  const pending = []; // 낙관적으로 먼저 그린 내 메시지 [{el, text}] — 서버 에코가 오면 교체
  let lastDay = '';
  let queue = [];
  const flush = rafOnce(() => {
    if (!queue.length) return;
    const nearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 90;
    const lastMine = queue[queue.length - 1].u === meUid; // (아래에서 queue 를 batch 로 옮긴다)
    const frag = document.createDocumentFragment();
    const batch = queue; queue = []; // v6.14.6: 한 건이 오류를 내도 큐가 막혀 이후 메시지가 전부 안 보이는 일이 없게 먼저 비운다
    for (const m of batch) {
     try {
      if (m.upd) { applyDeleted(m); continue; } // v6.13.0: 삭제 반영
      if (m.u === meUid) { // 내 메시지 에코 → 대기 중이던 말풍선 제거(중복 방지)
        const k = pending.findIndex((p) => p.text === m.x && !p.failed);
        if (k >= 0) pending.splice(k, 1)[0].el.remove();
      }
      const dk = dayKey(m.t);
      if (dk !== lastDay) { lastDay = dk; frag.append(h('div', { class: 'date-sep', text: dayLabel(m.t) })); }
      const cg = chatOf(); if (cg?.g && m.u !== meUid && !cards[m.u]) loadMembers(true); // 새 참여자의 글이면 카드를 다시 읽는다
      const theirAv = m.u === meUid ? null : cg?.g ? memberAv(m.u) : (() => { const el = h('span', { class: 'avatar xs msg-av', 'aria-hidden': 'true' }); setAvatar(el, cg?.e || '🙂', cg?.w); return el; })();
      frag.append(buildMsg(m, theirAv));
      const risk = m.u !== meUid && m.k !== 'meet' && m.k !== 'img' ? scan(m.x) : '';
      if (risk) frag.append(h('div', { class: 'msg-warn', role: 'note', dataset: { risk } },
        h('span', { text: `⚠️ ${t(`mg.in.${risk}`)}` }),
        !chatOf()?.g && h('button', { type: 'button', class: 'btn btn-soft btn-sm', dataset: { act: 'mg-report' }, text: t('common.report'), onclick: () => actions.report(chatOf().w, risk === 'abuse' ? 'harass' : 'scam', 'chat') })));
     } catch (e) { console.warn('[chat] message render failed', e); }
    }
    ice.hidden = true;
    const incoming = batch.some((m) => !m.upd && m.u !== meUid);
    list.append(frag);
    paintRcpts(); if (incoming) markSoon();
    while (list.childElementCount > LIMITS.CHAT_DOM_MAX) list.firstElementChild.remove();
    if (nearBottom || lastMine) list.scrollTop = list.scrollHeight;
  });
  let unWx = mountWeatherFx(msgsWrap, { getMe: () => store.get().me, fetchW: fetchWeather });
  const toggleWx = () => { const on = wxAllowed(); setWxPref(on ? 'off' : 'on'); unWx(); unWx = mountWeatherFx(msgsWrap, { getMe: () => store.get().me, fetchW: fetchWeather }); toast(t(on ? 'wx.offDone' : 'wx.onDone'), 'ok'); }; // v6.12.7: 내 위치 날씨 배경
  // v6.14.6: 구독이 거절·끊기면(방금 만든 대화방의 참여 정보가 아직 반영 전, 일시적 망 오류 등) 바로 포기하지 않고 두 번 다시 붙여 본다.
  const onMsg = (m) => { if (m.upd) { queue.push(m); flush(); return; } if (seen.has(m.id)) return; seen.add(m.id); if (m.u !== meUid && parsePager(m.x) && Date.now() - (Number(m.t) || 0) < 20000) pagerAlert(); queue.push(m); flush(); }; // v6.10.0: 방금 온 삐삐는 진동·소리
  let unsubMsgs = null; let subTry = 0; let subTm = 0; let gone = false;
  const subscribeMsgs = () => {
    unsubMsgs = actions.subscribeMessages(id, onMsg, () => {
      unsubMsgs?.(); unsubMsgs = null;
      if (gone) return;
      if (subTry < 2) { subTry += 1; clearTimeout(subTm); subTm = setTimeout(() => { if (!gone) subscribeMsgs(); }, subTry === 1 ? 1500 : 4000); return; }
      notice.textContent = t('chat.cannotOpen'); send.disabled = true;
    });
  };
  subscribeMsgs();
  const onOnline = () => { if (!gone && !unsubMsgs) { subTry = 0; notice.textContent = t('chat.notice'); send.disabled = !chatOf(); subscribeMsgs(); } };
  addEventListener('online', onOnline);
  // 목록에 없는 대화방 주소(나간 방·지워진 방)로 들어오면 8초 뒤 안내
  const missTm = setTimeout(() => { if (!chatOf() && !gone) { notice.textContent = t('chat.cannotOpen'); send.disabled = true; } }, 8000);

  async function deliver(text, entry) {
    if (!entry) {
      const state = h('span', { class: 'state', text: t('chat.sending') });
      const el = h('div', { class: 'msg mine pending' }, bubbleOf(text), state);
      list.append(el);
      list.scrollTop = list.scrollHeight;
      ice.hidden = true;
      let reply = replyTo ? { ...replyTo } : undefined;
      if (reply && isNewAccount(store.get().profile) && hasContactInfo(reply.q)) reply = undefined; // 가입 24시간 이내: 인용문에 연락처가 있으면 인용 생략
      entry = { el, text, state, failed: false, reply };
      setReply(null);
      pending.push(entry);
    } else {
      entry.failed = false; entry.el.className = 'msg mine pending'; entry.state.replaceChildren(t('chat.sending'));
    }
    const ok = await actions.sendMessage(id, text, entry.reply);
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
    if (actions.guestGate('chat')) return;
    if (isNewAccount(store.get().profile) && hasContactInfo(text)) { toast(t('newbie.noContact'), 'error'); if (panel.hidden) input.focus(); return; } // 가입 24시간 이내: 확인창 없이 바로 안내
    const risk = scan(text);
    if (needsSendConfirm(risk) && !(await confirmSheet({ title: t('mg.out.title'), message: t(`mg.out.${risk}`), confirmLabel: t('mg.out.send') }))) { if (panel.hidden) input.focus(); return; }
    input.value = ''; caret = null;
    await deliver(text);
    if (panel.hidden) input.focus(); // 패널이 열려 있으면 키보드를 다시 올리지 않는다
  });

  /** 대화상대 추가: 근처·국가별 접속자·친구 중에서 골라 초대한다. 초대받은 사람이 수락해야 참여한다 */
  async function openAddSheet() {
    const c = chatOf();
    if (!c) return;
    const st = store.get();
    const have = new Set([meUid, ...st.blocked, ...(c.g ? await actions.getMembers(id) : [c.w])]);
    const seenU = new Set();
    const cands = [...st.nearby, ...st.countryUsers, ...st.friends].filter((u) => u.uid && !have.has(u.uid) && !seenU.has(u.uid) && seenU.add(u.uid)).slice(0, 40);
    const boxes = cands.map((u) => ({ u, box: h('input', { type: 'checkbox', dataset: { uid: u.uid } }) }));
    const count = h('span', { class: 'muted small', text: `0/${MAX_GROUP_INVITES}` });
    const sendBtn = h('button', { class: 'btn btn-primary btn-block', type: 'button', disabled: true, dataset: { act: 'add-send' }, text: t('grp.invite') });
    const update = () => { const n = boxes.filter((b) => b.box.checked).length; count.textContent = `${n}/${MAX_GROUP_INVITES}`; sendBtn.disabled = n === 0 || n > MAX_GROUP_INVITES; };
    boxes.forEach((b) => b.box.addEventListener('change', update));
    const dlg = h('dialog', { class: 'sheet' },
      h('div', { class: 'sheet-body' },
        h('h3', { class: 'sheet-title', text: t('grp.add') }),
        h('p', { class: 'muted small', text: t('grp.hint') }),
        cands.length
          ? h('div', { class: 'cand-list' }, boxes.map(({ u, box }) => h('label', { class: 'cand' }, box, avatarEl(u.e, 'avatar xs', u.uid), h('span', { class: 'pin-name', text: u.n || '' }), u.cc ? h('span', { class: 'muted small', text: u.cc }) : null)))
          : h('p', { class: 'muted', text: t('grp.noCand') }),
        count,
        h('div', { class: 'sheet-actions' },
          sendBtn,
          h('button', { class: 'btn btn-plain btn-block', type: 'button', text: t('common.cancel'), onclick: () => dlg.close() }))));
    sendBtn.addEventListener('click', async () => {
      sendBtn.disabled = true;
      const gid = await actions.addToChat(id, boxes.filter((b) => b.box.checked).map((b) => b.u.uid));
      if (gid) { dlg.close(); if (gid !== id) location.hash = `#/chat/${gid}`; } else update();
    });
    dlg.addEventListener('close', () => dlg.remove());
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    document.body.append(dlg);
    dlg.showModal();
  }
  addBtn.addEventListener('click', openAddSheet);

  // v5.6.0 대화 알림 끄기(이 기기 한정) · 긍정 피드백(대화당 1회, 서버 규칙이 강제)
  const isMutedChat = () => (load('prefs', {}).mutedChats || []).includes(id);
  function toggleMuteChat() { const pr = load('prefs', {}); const set = new Set(pr.mutedChats || []); if (set.has(id)) set.delete(id); else set.add(id); save('prefs', { ...pr, mutedChats: [...set] }); toast(set.has(id) ? t('chat.muted') : t('chat.unmuted'), 'ok'); }
  async function openFeedbackSheet() {
    const c = chatOf(); if (!c || c.g) return;
    if (await actions.hasFeedback(id)) { toast(t('trust.fbDone'), 'ok'); return; }
    const picked = new Set(); const sendBtn = h('button', { class: 'btn btn-primary btn-block', type: 'button', id: 'fb-send', disabled: true, text: t('trust.fbSend') });
    const dlg = openSheet({ title: t('trust.fbBtn'), message: t('trust.fbMsg'), actions: [] });
    const chips = h('div', { class: 'chips', id: 'fb-cats' }, FEEDBACK_CATS.map((k) => h('button', { class: 'chip', type: 'button', dataset: { cat: k }, 'aria-pressed': 'false', text: t(`trust.fb.${k}`),
      onclick: (e) => { const on = !picked.has(k); if (on) picked.add(k); else picked.delete(k); e.currentTarget.setAttribute('aria-pressed', String(on)); e.currentTarget.classList.toggle('on', on); sendBtn.disabled = !picked.size; } })));
    const box = dlg.querySelector('.sheet-actions'); box.before(chips); box.prepend(sendBtn);
    sendBtn.addEventListener('click', async () => { if (await actions.sendFeedback(id, c.w, [...picked])) dlg.close(); });
  }
  function openMeetSheet() {
    const c = chatOf();
    if (!c) return;
    const pad = (n) => String(n).padStart(2, '0');
    const d0 = new Date(Date.now() + 3600000 * 2);
    const local = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`;
    const when = h('input', { class: 'input', type: 'datetime-local', value: local(d0), min: local(new Date()), 'aria-label': t('meet.when'), dataset: { f: 'when' } });
    const place = h('input', { class: 'input', type: 'text', maxlength: MEET.PLACE_MAX, placeholder: t('meet.where'), 'aria-label': t('meet.where'), dataset: { f: 'place' } });
    const note = h('input', { class: 'input', type: 'text', maxlength: MEET.NOTE_MAX, placeholder: t('meet.note'), 'aria-label': t('meet.note'), dataset: { f: 'note' } });
    const hasLoc = Boolean(store.get().me);
    const locChk = h('input', { type: 'checkbox', dataset: { f: 'loc' } });
    const dlg = h('dialog', { class: 'sheet' },
      h('div', { class: 'sheet-body' },
        h('h3', { class: 'sheet-title', text: t('meet.title') }),
        when, place, note,
        hasLoc && h('label', { class: 'chk-inline' }, locChk, h('span', { text: t('meet.useLoc') })),
        hasLoc && h('p', { class: 'muted small', text: t('meet.locAdded') }),
        h('p', { class: 'muted small', text: t('meet.safety') }),
        h('div', { class: 'sheet-actions' },
          h('button', { class: 'btn btn-primary btn-block', type: 'button', dataset: { act: 'meet-send' }, text: t('meet.send'), onclick: async () => {
            const me = store.get().me;
            const ok = await actions.sendMeetup(id, { at: new Date(when.value).getTime(), place: place.value, note: note.value, loc: locChk.checked && me ? { lat: me.lat, lng: me.lng } : null });
            if (ok) dlg.close();
          } }),
          h('button', { class: 'btn btn-plain btn-block', type: 'button', text: t('common.cancel'), onclick: () => dlg.close() }))));
    dlg.addEventListener('close', () => dlg.remove());
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    document.body.append(dlg);
    dlg.showModal();
  }
  // v6.12.8: 사진 보내기 — 복사(캡처)한 이미지를 입력창/대화창에서 붙여넣기(Ctrl/⌘+V) 하거나 메뉴에서 사진을 고른다. 보내기 전에 미리보기로 한 번 확인한다.
  async function confirmSendImage(file) {
    if (!file || !/^image\//.test(file.type || '')) return;
    if (!chatOf()) return;
    const url = URL.createObjectURL(file);
    const dlg = h('dialog', { class: 'sheet img-confirm' }, h('div', { class: 'sheet-body' },
      h('h3', { class: 'sheet-title', text: `📷 ${t('chat.img.title')}` }),
      h('img', { class: 'img-preview', src: url, alt: '' }),
      h('p', { class: 'muted small', text: t('chat.img.note') }),
      h('div', { class: 'sheet-actions' },
        h('button', { class: 'btn btn-primary btn-block', type: 'button', dataset: { act: 'img-send' }, text: t('chat.img.send'), onclick: async (e) => { const btn = e.currentTarget; btn.disabled = true; const ok = await actions.sendImage(id, file); if (ok) dlg.close(); else btn.disabled = false; } }),
        h('button', { class: 'btn btn-plain btn-block', type: 'button', text: t('common.cancel'), onclick: () => dlg.close() }))));
    dlg.addEventListener('close', () => { URL.revokeObjectURL(url); dlg.remove(); });
    document.body.append(dlg); dlg.showModal();
  }
  const imgFileIn = h('input', { type: 'file', accept: 'image/*', hidden: true, dataset: { f: 'chat-img' } });
  imgFileIn.addEventListener('change', () => { const f = imgFileIn.files?.[0]; imgFileIn.value = ''; confirmSendImage(f); });
  root.append(imgFileIn);
  const onPasteImg = (e) => {
    if (!list.isConnected) { document.removeEventListener('paste', onPasteImg); return; }
    if (document.querySelector('dialog[open]')) return; // 다른 창이 열려 있으면 무시
    const f = [...(e.clipboardData?.files || [])].find((x) => /^image\//.test(x.type));
    if (!f) return; // 글자 붙여넣기는 그대로 둔다
    e.preventDefault(); confirmSendImage(f);
  };
  document.addEventListener('paste', onPasteImg);
  const pickImage = () => imgFileIn.click();
  meetBtn.addEventListener('click', openMeetSheet);

  moreBtn.addEventListener('click', () => {
    const c = chatOf();
    if (!c) return;
    openSheet({
      title: `${avatarText(c.e)} ${c.n}`.trim(),
      actions: c.g ? [
        { label: isMutedChat() ? `🔔 ${t('chat.unmute')}` : `🔕 ${t('chat.mute')}`, run: toggleMuteChat },
        { label: `🖼 ${t('chat.img.pick')}`, run: pickImage },
        { label: `🌦 ${wxAllowed() ? t('wx.off') : t('wx.on')}`, run: toggleWx }, ...viewItems(),
        { label: `📅 ${t('meet.btn')}`, run: openMeetSheet },
        { label: `👥＋ ${t('grp.add')}`, run: openAddSheet },
        { label: t('grp.leave'), danger: true, run: async () => {
          if (await confirmSheet({ title: t('grp.leaveTitle', { name: c.n }), message: t('grp.leaveMsg'), confirmLabel: t('grp.leave'), danger: true })) { if (await actions.leaveChat(id)) location.hash = '#/inbox'; }
        } },
      ] : [
        { label: `🖼 ${t('chat.img.pick')}`, run: pickImage },
        { label: `🌦 ${wxAllowed() ? t('wx.off') : t('wx.on')}`, run: toggleWx }, ...viewItems(),
        { label: `📅 ${t('meet.btn')}`, run: openMeetSheet },
        { label: `👥＋ ${t('grp.add')}`, run: openAddSheet },
        { label: t('chat.leave'), run: async () => {
          if (await confirmSheet({ title: t('chat.leaveTitle', { name: c.n }), message: t('chat.leaveMsg'), confirmLabel: t('chat.leave') })) { if (await actions.leaveChat(id)) location.hash = '#/inbox'; }
        } },
        { label: `🌟 ${t('trust.fbBtn')}`, run: openFeedbackSheet },
        { label: isMutedChat() ? `🔔 ${t('chat.unmute')}` : `🔕 ${t('chat.mute')}`, run: toggleMuteChat },
        { label: t('common.report'), run: () => openReportSheet(c.w, 'chat', { withContext: true }) },
        { label: `🛟 ${t('safe.info')}`, run: () => openSheet({ title: t('safe.info'), message: t('safe.infoMsg'), actions: [{ label: t('trust.guidelines'), run: () => { location.hash = '#/safety'; } }, { label: t('trust.myRep'), run: () => { location.hash = '#/reputation'; } }] }) },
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
  applyView();
  const unReads = actions.subscribeReads(id, (o) => { reads = o || {}; paintRcpts(); });
  const unReacts = actions.subscribeReactions(id, (o) => { reactions = o || {}; paintReactsAll(); });
  markSoon();

  return {
    unmount() { vv?.removeEventListener('resize', toBottom); unsubStore(); unsubRes(); gone = true; clearTimeout(subTm); clearTimeout(missTm); removeEventListener('online', onOnline); unsubMsgs?.(); unWx(); document.removeEventListener('paste', onPasteImg); document.removeEventListener('visibilitychange', onVis); clearTimeout(markTm); if (typeof unReads === 'function') unReads(); if (typeof unReacts === 'function') unReacts(); queue = []; seen.clear(); },
  };
}
