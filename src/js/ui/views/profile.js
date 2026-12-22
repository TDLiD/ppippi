// 내 프로필 + 설정(공개/숨김, 로그아웃, 데이터 삭제) + 버전 정보
import { maskEnabled, setMaskEnabled } from '../../services/profanity.js';
import { FONT_SIZES, normFs, setDisplay } from '../display.js';
import { h, setText } from '../../utils/dom.js';
import { store } from '../../core/state.js';
import { actions } from '../../core/actions.js';
import { VERSION, BUILD_DATE, CODENAME } from '../../config/version.js';
import { createProfileForm } from '../components/profile-form.js';
import { confirmSheet, promptSheet } from '../sheet.js';
import { t, LANGS, getLang, setLang } from '../../i18n/index.js';
import { passwordChecks } from '../../utils/validate.js';
import { summarize } from '../../services/attendance.js';
import { crownEl } from '../components/crown.js';
import { buildAchievements, achievementCtx } from '../../services/achievements.js';
import { load, save } from '../../utils/storage.js';
import { openQuiz } from '../components/quiz-sheet.js';
import { toast } from '../toast.js';
import { parseM } from '../../services/plan.js';
import { PHONE } from '../../config/constants.js';
import { inviteUrl, inviteQr, cleanTag } from '../../services/invite.js';
import { installState, promptInstall, onInstallChange, notifyState, enableNotifications, disableNotifications, showLocalNotification } from '../../services/install.js';

export function mount(root) {
  const s = store.get();

  // v3.15.0: 앱 설치 · 알림
  const appState = h('p', { class: 'muted small', id: 'app-state' });
  const installBtn = h('button', { class: 'btn btn-soft btn-block', type: 'button', id: 'app-install', text: t('app.install'), onclick: () => promptInstall() });
  const notifyBtn = h('button', { class: 'btn btn-soft btn-block', type: 'button', id: 'app-notify' });
  const testBtn = h('button', { class: 'btn btn-ghost btn-block', type: 'button', id: 'app-notify-test', text: t('app.testNotify'), onclick: () => showLocalNotification('ppippi', t('app.testBody'), 'ppippi-test', '#/profile') });
  const paintApp = () => {
    const is = installState();
    installBtn.hidden = is !== 'prompt';
    setText(appState, is === 'installed' ? t('app.installed') : is === 'ios' ? t('app.ios') : is === 'none' ? t('app.noInstall') : '');
    appState.hidden = is === 'prompt';
    const ns = notifyState();
    notifyBtn.hidden = ns === 'unsupported' || ns === 'denied';
    setText(notifyBtn, ns === 'on' ? t('app.notifyOn') : t('app.notifyOff'));
    notifyBtn.dataset.state = ns;
    testBtn.hidden = ns !== 'on';
    notifyMsg.hidden = ns !== 'denied' && ns !== 'unsupported';
    setText(notifyMsg, ns === 'denied' ? t('app.notifyDenied') : t('app.notifyUnsupported'));
  };
  const notifyMsg = h('p', { class: 'muted small', id: 'app-notify-msg' });
  notifyBtn.addEventListener('click', async () => { if (notifyState() === 'on') disableNotifications(); else { const r = await enableNotifications(); if (r === 'on') actions.registerPush?.(); } paintApp(); });
  paintApp();
  const unsubApp = onInstallChange(paintApp);

  // v6.1.0: 친구 초대(링크 · QR) — 개인 정보 없는 앱 주소만 공유
  let invUrl = inviteUrl();
  const qrImg = h('img', { class: 'invite-qr', alt: 'QR', width: 168, height: 168, hidden: true });
  const paintQr = () => inviteQr(invUrl).then((u) => { qrImg.src = u; qrImg.hidden = false; }).catch(() => {});
  paintQr();
  // v6.20.0: 장소·모임 이름표 + 포스터 인쇄 — 한 동네·한 모임에 QR 을 뿌리고 어디서 왔는지 세기 위한 도구
  const tagIn = h('input', { class: 'input', id: 'invite-tag', type: 'text', maxlength: '24', inputmode: 'latin', autocomplete: 'off', placeholder: t('inv.tagPh'), 'aria-label': t('inv.tagLabel') });
  tagIn.addEventListener('input', () => { const c = cleanTag(tagIn.value); if (tagIn.value !== c) tagIn.value = c; invUrl = inviteUrl(undefined, c); paintQr(); });
  const posterBtn = h('button', { class: 'btn btn-soft btn-block', type: 'button', id: 'invite-poster', text: `🖨 ${t('inv.poster')}`, onclick: async () => {
    const big = await inviteQr(invUrl, 10);
    const dlg = h('dialog', { class: 'poster-dlg' }, h('div', { class: 'poster' },
      h('h1', { text: t('inv.posterTitle') }), h('p', { class: 'poster-sub', text: t('inv.posterSub') }),
      h('img', { class: 'poster-qr', src: big, alt: 'QR' }), h('p', { class: 'poster-url', text: invUrl.replace(/^https?:\/\//, '') }),
      h('div', { class: 'poster-actions' },
        h('button', { class: 'btn btn-primary', type: 'button', text: t('inv.print'), onclick: () => window.print() }),
        h('button', { class: 'btn btn-soft', type: 'button', text: t('common.close'), onclick: () => dlg.close() }))));
    dlg.addEventListener('close', () => dlg.remove()); document.body.append(dlg); dlg.showModal();
  } });
  const invPanel = h('div', { class: 'panel', id: 'invite-panel', dataset: { ptab: 'safe' } },
    h('h2', { text: `🎁 ${t('inv.title')}` }),
    h('p', { class: 'muted small', text: t('inv.desc') }),
    h('button', { class: 'btn btn-primary btn-block', type: 'button', id: 'invite-share', text: t('inv.share'), onclick: async () => {
      try { if (navigator.share) { await navigator.share({ title: 'ppippi', text: t('inv.shareText'), url: invUrl }); return; } } catch (e) { if (e?.name === 'AbortError') return; }
      try { await navigator.clipboard.writeText(invUrl); toast(t('inv.copied'), 'ok'); } catch { toast(invUrl); }
    } }),
    h('button', { class: 'btn btn-soft btn-block', type: 'button', id: 'invite-copy', text: t('inv.copy'), onclick: async () => { try { await navigator.clipboard.writeText(invUrl); toast(t('inv.copied'), 'ok'); } catch { toast(invUrl); } } }),
    qrImg, h('p', { class: 'muted small', text: t('inv.qrNote') }),
    h('label', { class: 'field-label small', for: 'invite-tag', text: t('inv.tagLabel') }), tagIn, posterBtn);

  const adminPanel = h('div', { class: 'panel', id: 'admin-panel', hidden: !s.isAdmin, dataset: { ptab: 'set' } },
    h('h2', { text: `🛡️ ${t('adm.title')}` }),
    h('p', { class: 'muted small', text: t('adm.desc') }),
    h('a', { class: 'btn btn-soft btn-block', href: '#/admin', id: 'admin-link', text: t('adm.open') }));
  const unsubAdm = store.subscribe(['isAdmin'], () => { adminPanel.hidden = !store.get().isAdmin; });

  const toggle = h('input', { type: 'checkbox', class: 'switch', id: 'vis', role: 'switch' });
  toggle.checked = s.visible;
  toggle.addEventListener('change', () => actions.setVisible(toggle.checked));
  const visHint = h('small', { class: 'muted' });
  // v5.3.0: 위치 공개 범위 한 화면 — 근처 공개 · 유령 모드 · 친구 공유 상태
  const ghostSw = h('input', { type: 'checkbox', class: 'switch', id: 'scope-ghost', role: 'switch' });
  ghostSw.addEventListener('change', () => actions.setGhost(ghostSw.checked, 3600000));
  const ghostHint = h('small', { class: 'muted' }); const friendsHint = h('small', { class: 'muted' });
  const paintScope = () => {
    const st = store.get(); const g = st.share.m === 'ghost';
    ghostSw.checked = g; setText(ghostHint, g ? t('scope.ghostOn') : t('scope.ghostOff'));
    setText(friendsHint, `${st.share.m === 'on' ? t('scope.friendsOn') : t('scope.friendsOff')} · `);
  };
  const paintVis = () => setText(visHint, store.get().visible ? t('prof.visOn') : t('prof.visOff'));
  paintVis();
  const unsub = store.subscribe(['visible'], paintVis);
  paintScope(); const unsubScope = store.subscribe(['share', 'ghostUntil'], paintScope);

  const langSel = h('select', { class: 'select', id: 'lang-select', 'aria-label': t('settings.language') },
    LANGS.map((l) => h('option', { value: l.code, text: l.label })));
  langSel.value = getLang();
  langSel.addEventListener('change', () => setLang(langSel.value));
  const themeSel = h('select', { class: 'select', id: 'theme-select', 'aria-label': t('settings.theme') },
    h('option', { value: 'auto', text: t('settings.auto') }), h('option', { value: 'light', text: t('settings.light') }), h('option', { value: 'dark', text: t('settings.dark') }));
  themeSel.value = load('prefs', {}).theme || 'auto';
  const fsSel = h('select', { class: 'select', id: 'fs-select', 'aria-label': t('disp.fs') },
    ...FONT_SIZES.map((v) => h('option', { value: v, text: t(`disp.fs.${v}`) })));
  fsSel.value = normFs(load('prefs', {}).fs);
  fsSel.addEventListener('change', () => setDisplay({ fs: fsSel.value }));
  const maskBox = h('input', { type: 'checkbox', class: 'switch', id: 'mask-bad', role: 'switch', checked: maskEnabled() });
  maskBox.addEventListener('change', () => setMaskEnabled(maskBox.checked));
  const simpleBox = h('input', { type: 'checkbox', id: 'simple-mode', checked: load('prefs', {}).simple === true });
  simpleBox.addEventListener('change', () => setDisplay({ simple: simpleBox.checked }));
  themeSel.addEventListener('change', () => {
    const v = themeSel.value;
    save('prefs', { ...load('prefs', {}), theme: v });
    if (v === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = v;
  });

  // ── v3.14.0: 전화 인증 ──
  const phoneState = h('p', { class: 'phone-state' });
  const phoneIn = h('input', { class: 'input', id: 'phone-no', type: 'tel', inputmode: 'tel', autocomplete: 'tel', placeholder: t('phone.ph'), maxlength: 18 });
  const sendBtn = h('button', { class: 'btn btn-soft', id: 'phone-send', type: 'button', text: t('phone.send') });
  const codeIn = h('input', { class: 'input', id: 'phone-code', type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', placeholder: t('phone.code'), maxlength: 6 });
  const okBtn = h('button', { class: 'btn btn-primary', id: 'phone-ok', type: 'button', text: t('phone.confirm') });
  const phoneMsg = h('small', { class: 'muted', id: 'phone-msg', role: 'status' });
  const stepSend = h('div', { class: 'phone-row' }, phoneIn, sendBtn);
  const stepCode = h('div', { class: 'phone-row', hidden: true }, codeIn, okBtn);
  const mask = (p) => (p ? `${p.slice(0, 4)}••••${p.slice(-2)}` : '');
  const paintPhone = () => {
    const ph = store.get().user?.phone || '';
    phoneState.className = `phone-state ${ph ? 'ok' : ''}`;
    phoneState.textContent = ph ? `✔ ${t('phone.verified')} · ${mask(ph)}` : t('phone.notVerified');
    stepSend.hidden = Boolean(ph); stepCode.hidden = Boolean(ph) || !sent;
    phoneMsg.hidden = Boolean(ph);
  };
  let sent = false;
  sendBtn.addEventListener('click', async () => {
    sendBtn.disabled = true; phoneMsg.textContent = '';
    const r = await actions.phoneStart(phoneIn.value);
    sendBtn.disabled = false;
    if (!r.ok) { phoneMsg.textContent = t(r.key); return; }
    sent = true; phoneMsg.textContent = t('phone.sent') + (store.get().backendKind === 'demo' ? ` ${t('phone.demoHint', { code: PHONE.DEMO_CODE })}` : '');
    paintPhone(); codeIn.focus();
  });
  okBtn.addEventListener('click', async () => {
    okBtn.disabled = true;
    const r = await actions.phoneConfirm(codeIn.value);
    okBtn.disabled = false;
    if (!r.ok) { phoneMsg.textContent = t(r.key); return; }
    sent = false; paintPhone();
  });
  paintPhone();
  const unsubPhone = store.subscribe(['user'], paintPhone);

  const acct = s.user?.anonymous ? t('prof.guest') : s.user?.name || t('prof.loggedIn');
  const accountRows = buildAccountRows(s);
  let achievementsPanel = buildAchievementsPanel(s);
  const rankPanel = h('div', { class: 'panel att-prof-panel', id: 'att-prof', dataset: { ptab: 'act' } });
  const paintRank = () => {
    const c = store.get(); const a = summarize(c.attend.days, undefined, c.attend.adj);
    rankPanel.replaceChildren(h('h2', { text: `👑 ${t('att.profile')}` }),
      h('div', { class: 'att-prof' }, crownEl(a.rank.lv, { size: 48 }), h('div', null, h('b', { text: t(`att.rank.${a.rank.id}`) }), h('p', { class: 'muted small', text: `${t('att.total', { n: a.total })} · ${a.next ? t('att.next', { r: t(`att.rank.${a.next.id}`), n: a.toNext }) : t('att.max')}` })), h('a', { class: 'btn ghost', href: '#/dashboard', text: t('att.go') })));
    const fresh = buildAchievementsPanel(c); achievementsPanel.replaceWith(fresh); achievementsPanel = fresh;
  };
  const unsubAtt = store.subscribe(['attend'], paintRank);

  // v6.15.0: 휴대폰(<640px)에서는 내 정보를 상단 탭 4개로 나눠 한 번에 보이는 길이를 줄인다(PC·태블릿은 전부 그대로)
  const PTABS = [['me', 'prof.tabMe'], ['safe', 'prof.tabSafe'], ['set', 'prof.tabSet'], ['act', 'prof.tabAct']];
  let ptab = 'me';
  try { const v = sessionStorage.getItem('ppippi.ptab'); if (PTABS.some(([k]) => k === v)) ptab = v; } catch { /* 저장소 없음 */ }
  const ptabBtns = PTABS.map(([k, key]) => h('button', { class: `ptab${k === ptab ? ' on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(k === ptab), dataset: { ptab: k }, text: t(key), onclick: () => setPtab(k, true) }));
  const ptabBar = h('div', { class: 'ptabs', role: 'tablist', 'aria-label': t('prof.myProfile') }, ptabBtns);
  // v6.16.0: '나의 명함' 배너와 탭을 한 줄짜리 얇은 고정 막대로 묶는다(스크롤해도 맨 위에 붙어 있음)
  const profDock = h('div', { class: 'prof-dock' },
    h('div', { class: 'pd-title' }, h('span', { class: 'pd-ico', 'aria-hidden': 'true', text: '🪪' }), h('b', { text: t('hero.profile.t') }), h('small', { class: 'pd-sub', text: t('hero.profile.s') })),
    ptabBar);
  const setPtab = (k, top) => {
    ptab = k;
    const pg = root.querySelector('.page-profile'); if (pg) pg.dataset.ptabActive = k;
    for (const b of ptabBtns) { const on = b.dataset.ptab === k; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); }
    try { sessionStorage.setItem('ppippi.ptab', k); } catch { /* 무시 */ }
    if (top) { try { root.scrollTop = 0; } catch { /* 무시 */ } }
  };

  const profForm = createProfileForm({ initial: s.profile ?? {}, submitLabel: t('common.save'), onSubmit: (p) => actions.saveProfile(p) });
  root.append(
    h('section', { class: 'page page-profile', dataset: { ptabActive: ptab } },
      profDock,
      h('div', { class: 'panel', dataset: { ptab: 'me' } },
        h('h2', { text: t('prof.myProfile') }),
        h('button', { class: 'btn btn-soft btn-block', type: 'button', id: 'quiz-open', text: t('quiz.open'), onclick: () => startQuiz() }),
        profForm,
      ),
      h('div', { class: 'panel', id: 'phone-panel', dataset: { ptab: 'safe' } },
        h('h2', { text: `✔ ${t('phone.title')}` }),
        h('p', { class: 'muted small', text: t('phone.desc') }),
        phoneState, h('p', { class: 'muted small phone-perks', text: t('phone.perks') }), stepSend, stepCode, phoneMsg,
        h('div', { id: 'phone-recaptcha' })),
      adminPanel,
      h('div', { class: 'panel', id: 'safety-panel', dataset: { ptab: 'safe' } },
        h('h2', { text: `🛡️ ${t('sf.title')}` }),
        h('p', { class: 'muted small', text: t('sf.desc') }),
        h('a', { class: 'btn btn-soft btn-block', href: '#/safety', id: 'safety-link', text: t('sf.open') })),
      invPanel,
      h('div', { class: 'panel', id: 'app-panel', dataset: { ptab: 'set' } },
        h('h2', { text: `📲 ${t('app.title')}` }),
        h('p', { class: 'muted small', text: t('app.desc') }),
        appState, installBtn, notifyBtn, notifyMsg, testBtn,
        h('p', { class: 'muted small', text: t('app.notifyNote') })),
      h('div', { class: 'panel', dataset: { ptab: 'set' } },
        h('h2', { text: `🔒 ${t('scope.title')}` }),
        h('label', { class: 'switch-row', for: 'vis' }, h('div', null, h('strong', { text: t('scope.near') }), visHint), toggle),
        h('label', { class: 'switch-row', for: 'scope-ghost' }, h('div', null, h('strong', { text: `🕶️ ${t('scope.ghost')}` }), ghostHint), ghostSw),
        h('div', { class: 'switch-row', id: 'scope-friends' }, h('div', null, h('strong', { text: `🔗 ${t('scope.friends')}` }), h('div', null, friendsHint, h('a', { href: '#/friends', text: t('scope.friendsGo') })))),
        h('p', { class: 'muted small', text: t('prof.privacyNote') }),
      ),
      h('div', { class: 'panel', dataset: { ptab: 'set' } },
        h('h2', { text: t('settings.language') }), langSel,
        h('h2', { class: 'sub-h', text: t('settings.theme') }), themeSel,
        h('h2', { class: 'sub-h', text: t('disp.fs') }), fsSel,
        h('label', { class: 'switch-row', for: 'mask-bad' }, h('div', null, h('strong', { text: t('mask.title') }), h('p', { class: 'muted small', text: t('mask.desc') })), maskBox),
        h('label', { class: 'switch-row', for: 'simple-mode' }, h('div', null, h('strong', { text: t('disp.simple') }), h('p', { class: 'muted small', text: t('disp.simpleDesc') })), simpleBox),
      ),
      h('div', { class: 'panel', dataset: { ptab: 'act' } },
        h('h2', { text: `🏅 ${t('trust.title')}` }),
        h('p', { class: 'muted small', text: t('trust.profNote') }),
        h('a', { class: 'btn btn-soft btn-block', id: 'prof-rep', href: '#/reputation', text: t('trust.myRep') })),
      rankPanel, achievementsPanel,
      h('div', { class: 'panel', dataset: { ptab: 'set' } },
        h('h2', { text: t('prof.account') }),
        h('p', { class: 'muted', text: `${acct}${s.backendKind === 'demo' ? t('prof.demoMode') : ''}` }),
        accountRows,
        h('div', { class: 'stack' },
          h('button', { class: 'btn btn-soft btn-block', type: 'button', text: t('prof.signOut'), onclick: () => actions.signOut() }),
          h('button', { class: 'btn btn-danger btn-block', type: 'button', text: t('prof.deleteData'), onclick: async () => {
            if (!(await confirmSheet({ title: t('prof.deleteTitle'), message: t('prof.deleteMsg'), confirmLabel: t('prof.deleteGo'), danger: true }))) return;
            // v6.19.0: 본인 확인 — 이메일 회원은 비밀번호를, Google/Facebook 회원은 팝업 재로그인을 거친 뒤에만 삭제한다(게스트는 생략)
            const kind = actions.reauthKind();
            if (kind === 'password') {
              const pw = await promptSheet({ title: t('prof.deletePwTitle'), message: t('prof.deletePwMsg'), type: 'password', max: 128, autocomplete: 'current-password', confirmLabel: t('prof.deleteGo') });
              if (pw === null) return;
              const err = await actions.reauth(pw); if (err) { toast(err, 'error', 0); return; }
            } else if (kind !== 'anonymous') {
              const err = await actions.reauth(); if (err) { toast(err, 'error', 0); return; }
            }
            actions.deleteMyData();
          } }),
        ),
      ),
      h('p', { class: 'about muted small', text: `ppippi v${VERSION} (${CODENAME}) · build ${BUILD_DATE}` }),
    ),
  );

  function startQuiz() {
    if (/[?&]quiz=1\b/.test(location.hash)) history.replaceState(null, '', `${location.pathname}${location.search}#/profile`); // 새로고침·다시 그리기에서 퀴즈가 또 열리지 않게
    openQuiz({ onApply: async (m) => {
      const cur = store.get().profile || {};
      const ok = await actions.saveProfile({ ...cur, m });
      if (ok) { toast(t('quiz.applied'), 'ok'); dispatchEvent(new HashChangeEvent('hashchange')); } // 프로필 폼을 새 값으로 다시 그린다
      return ok;
    } });
  }
  if (/[?&]quiz=1\b/.test(location.hash)) setTimeout(startQuiz, 0);

  paintRank(); actions.attendLoad();
  return { unmount() { profForm._destroy?.(); unsubAtt(); unsubScope(); unsub(); unsubPhone(); unsubApp(); unsubAdm(); } };
}


/** v6.9.9: 계정 패널 — 로그인 ID·가입 이메일(기본은 일부만 보임)과 비밀번호 변경(이메일 계정만) */
function maskEmail(e) {
  const [u = '', d = ''] = String(e).split('@');
  return `${u.slice(0, 2)}${'*'.repeat(Math.max(1, Math.min(4, u.length - 2)))}@${d}`;
}
function buildAccountRows(s) {
  const box = h('div', { class: 'acct-rows' });
  const acc = s.account;
  const email = acc?.email || s.user?.email || '';
  if (s.user?.anonymous || (!acc && !email)) { box.append(h('p', { class: 'muted small', text: t('prof.noEmail') })); return box; } // 게스트(이메일 없음)
  if (acc?.id) box.append(h('p', { class: 'acct-row' }, h('span', { class: 'muted small', text: t('prof.loginId') }), h('strong', { text: acc.id })));
  if (email) {
    const val = h('strong', { class: 'acct-email', text: maskEmail(email) });
    let shown = false;
    const tg = h('button', { class: 'btn btn-soft btn-sm', type: 'button', id: 'acct-email-toggle', text: t('prof.emailShow'), 'aria-pressed': 'false' });
    tg.addEventListener('click', () => { shown = !shown; val.textContent = shown ? email : maskEmail(email); tg.textContent = t(shown ? 'prof.emailHide' : 'prof.emailShow'); tg.setAttribute('aria-pressed', String(shown)); });
    box.append(h('p', { class: 'acct-row' }, h('span', { class: 'muted small', text: t('prof.email') }), val, tg));
  }
  if (!acc) { box.append(h('p', { class: 'muted small', text: t('prof.socialAcct') })); return box; }
  // 비밀번호 변경(이메일 계정)
  const mk = (id, label, ac) => { const input = h('input', { class: 'input', id, type: 'password', autocomplete: ac, maxlength: 100 }); return { input, row: h('div', { class: 'field' }, h('label', { for: id, text: label }), input) }; };
  const cur = mk('pw-cur', t('prof.pwCurrent'), 'current-password');
  const nw = mk('pw-new', t('prof.pwNew'), 'new-password');
  const nw2 = mk('pw-new2', t('prof.pwNew2'), 'new-password');
  const hint = h('p', { class: 'muted small', id: 'pw-hint' });
  const msg = h('p', { class: 'small', id: 'pw-msg', role: 'status', hidden: true });
  const submit = h('button', { class: 'btn btn-primary btn-block', type: 'submit', id: 'pw-submit', text: t('prof.pwSubmit'), disabled: true });
  const setMsg = (text, ok) => { msg.textContent = text || ''; msg.hidden = !text; msg.style.color = ok ? 'var(--ok, #1f9d63)' : 'var(--danger, #d64545)'; };
  const paint = () => {
    const c = passwordChecks(nw.input.value);
    const need = ['len', 'letter', 'mix'].filter((k) => !c[k]).map((k) => t(`auth.pw.${k}`));
    hint.textContent = nw.input.value && need.length ? need.join(' · ') : '';
    const mismatch = nw2.input.value && nw2.input.value !== nw.input.value;
    if (mismatch) setMsg(t('prof.pwMismatch'), false); else if (!msg.dataset.keep) setMsg('', false);
    submit.disabled = !(cur.input.value && c.ok && nw2.input.value && !mismatch);
  };
  for (const f of [cur, nw, nw2]) f.input.addEventListener('input', () => { msg.dataset.keep = ''; paint(); });
  const form = h('form', { class: 'stack', id: 'pw-form', hidden: true, novalidate: true }, cur.row, nw.row, hint, nw2.row, msg, submit, h('p', { class: 'muted small', text: t('prof.pwForgot') }));
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true; msg.dataset.keep = '1'; setMsg('…', true);
    const err = await actions.changePassword(cur.input.value, nw.input.value);
    if (err) { setMsg(err, false); paint(); submit.disabled = !(cur.input.value && passwordChecks(nw.input.value).ok && nw2.input.value === nw.input.value); return; }
    form.reset(); setMsg('', true); msg.dataset.keep = ''; paint(); form.hidden = true; opener.setAttribute('aria-expanded', 'false');
    toast(t('prof.pwDone'), 'ok');
  });
  const opener = h('button', { class: 'btn btn-soft btn-block', type: 'button', id: 'pw-open', text: t('prof.pwChange'), 'aria-expanded': 'false', 'aria-controls': 'pw-form' });
  opener.addEventListener('click', () => { form.hidden = !form.hidden; opener.setAttribute('aria-expanded', String(!form.hidden)); if (!form.hidden) cur.input.focus(); });
  box.append(opener, form);
  return box;
}

/** v6.10.0 🏆 친구 업적 — 이미 가진 상태로만 계산(서버 변경 없음) */
function buildAchievementsPanel(s) {
  const list = buildAchievements(achievementCtx({ friends: s.friends, chats: s.chats, profile: s.profile, user: s.user, goals: parseM(s.profile?.m).goals.length, pager: load('ach.pager', false), att: summarize(s.attend.days, undefined, s.attend.adj) }));
  const n = list.filter((x) => x.done).length;
  return h('div', { class: 'panel', id: 'ach-panel', dataset: { ptab: 'act' } },
    h('h2', { text: `🏆 ${t('ach.title')}` }),
    h('p', { class: 'muted small', text: `${t('ach.sub')} · ${t('ach.count', { n, m: list.length })}` }),
    h('div', { class: 'ach-grid' }, list.map((a) => h('div', { class: `ach${a.done ? ' on' : ''}`, dataset: { ach: a.id, done: String(a.done) } },
      h('span', { class: 'ach-ico', 'aria-hidden': 'true', text: a.ico }),
      h('span', { class: 'ach-t', text: t(`ach.${a.id}`) }),
      !a.done && a.prog ? h('small', { class: 'muted', text: `${a.prog[0]}/${a.prog[1]}` }) : null))));
}
