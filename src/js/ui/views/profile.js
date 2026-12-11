// 내 프로필 + 설정(공개/숨김, 로그아웃, 데이터 삭제) + 버전 정보
import { maskEnabled, setMaskEnabled } from '../../services/profanity.js';
import { FONT_SIZES, normFs, setDisplay } from '../display.js';
import { h, setText } from '../../utils/dom.js';
import { store } from '../../core/state.js';
import { actions } from '../../core/actions.js';
import { VERSION, BUILD_DATE, CODENAME } from '../../config/version.js';
import { createProfileForm } from '../components/profile-form.js';
import { confirmSheet } from '../sheet.js';
import { t, LANGS, getLang, setLang } from '../../i18n/index.js';
import { load, save } from '../../utils/storage.js';
import { pageHero } from '../components/page-hero.js';
import { openQuiz } from '../components/quiz-sheet.js';
import { toast } from '../toast.js';
import { parseM } from '../../services/plan.js';
import { PHONE } from '../../config/constants.js';
import { inviteUrl, inviteQr } from '../../services/invite.js';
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
  const invUrl = inviteUrl();
  const qrImg = h('img', { class: 'invite-qr', alt: 'QR', width: 168, height: 168, hidden: true });
  inviteQr(invUrl).then((u) => { qrImg.src = u; qrImg.hidden = false; }).catch(() => {});
  const invPanel = h('div', { class: 'panel', id: 'invite-panel' },
    h('h2', { text: `🎁 ${t('inv.title')}` }),
    h('p', { class: 'muted small', text: t('inv.desc') }),
    h('button', { class: 'btn btn-primary btn-block', type: 'button', id: 'invite-share', text: t('inv.share'), onclick: async () => {
      try { if (navigator.share) { await navigator.share({ title: 'ppippi', text: t('inv.shareText'), url: invUrl }); return; } } catch (e) { if (e?.name === 'AbortError') return; }
      try { await navigator.clipboard.writeText(invUrl); toast(t('inv.copied'), 'ok'); } catch { toast(invUrl); }
    } }),
    h('button', { class: 'btn btn-soft btn-block', type: 'button', id: 'invite-copy', text: t('inv.copy'), onclick: async () => { try { await navigator.clipboard.writeText(invUrl); toast(t('inv.copied'), 'ok'); } catch { toast(invUrl); } } }),
    qrImg, h('p', { class: 'muted small', text: t('inv.qrNote') }));

  const adminPanel = h('div', { class: 'panel', id: 'admin-panel', hidden: !s.isAdmin },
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

  root.append(
    h('section', { class: 'page page-profile' },
      pageHero('profile'),
      h('div', { class: 'panel' },
        h('h2', { text: t('prof.myProfile') }),
        h('button', { class: 'btn btn-soft btn-block', type: 'button', id: 'quiz-open', text: t('quiz.open'), onclick: () => startQuiz() }),
        createProfileForm({ initial: s.profile ?? {}, submitLabel: t('common.save'), onSubmit: (p) => actions.saveProfile(p) }),
      ),
      h('div', { class: 'panel', id: 'phone-panel' },
        h('h2', { text: `✔ ${t('phone.title')}` }),
        h('p', { class: 'muted small', text: t('phone.desc') }),
        phoneState, h('p', { class: 'muted small phone-perks', text: t('phone.perks') }), stepSend, stepCode, phoneMsg,
        h('div', { id: 'phone-recaptcha' })),
      adminPanel,
      h('div', { class: 'panel', id: 'safety-panel' },
        h('h2', { text: `🛡️ ${t('sf.title')}` }),
        h('p', { class: 'muted small', text: t('sf.desc') }),
        h('a', { class: 'btn btn-soft btn-block', href: '#/safety', id: 'safety-link', text: t('sf.open') })),
      invPanel,
      h('div', { class: 'panel', id: 'app-panel' },
        h('h2', { text: `📲 ${t('app.title')}` }),
        h('p', { class: 'muted small', text: t('app.desc') }),
        appState, installBtn, notifyBtn, notifyMsg, testBtn,
        h('p', { class: 'muted small', text: t('app.notifyNote') })),
      h('div', { class: 'panel' },
        h('h2', { text: `🔒 ${t('scope.title')}` }),
        h('label', { class: 'switch-row', for: 'vis' }, h('div', null, h('strong', { text: t('scope.near') }), visHint), toggle),
        h('label', { class: 'switch-row', for: 'scope-ghost' }, h('div', null, h('strong', { text: `🕶️ ${t('scope.ghost')}` }), ghostHint), ghostSw),
        h('div', { class: 'switch-row', id: 'scope-friends' }, h('div', null, h('strong', { text: `🔗 ${t('scope.friends')}` }), h('div', null, friendsHint, h('a', { href: '#/friends', text: t('scope.friendsGo') })))),
        h('p', { class: 'muted small', text: t('prof.privacyNote') }),
      ),
      h('div', { class: 'panel' },
        h('h2', { text: t('settings.language') }), langSel,
        h('h2', { class: 'sub-h', text: t('settings.theme') }), themeSel,
        h('h2', { class: 'sub-h', text: t('disp.fs') }), fsSel,
        h('label', { class: 'switch-row', for: 'mask-bad' }, h('div', null, h('strong', { text: t('mask.title') }), h('p', { class: 'muted small', text: t('mask.desc') })), maskBox),
        h('label', { class: 'switch-row', for: 'simple-mode' }, h('div', null, h('strong', { text: t('disp.simple') }), h('p', { class: 'muted small', text: t('disp.simpleDesc') })), simpleBox),
      ),
      h('div', { class: 'panel' },
        h('h2', { text: `🏅 ${t('trust.title')}` }),
        h('p', { class: 'muted small', text: t('trust.profNote') }),
        h('a', { class: 'btn btn-soft btn-block', id: 'prof-rep', href: '#/reputation', text: t('trust.myRep') })),
      h('div', { class: 'panel' },
        h('h2', { text: t('prof.account') }),
        h('p', { class: 'muted', text: `${acct}${s.backendKind === 'demo' ? t('prof.demoMode') : ''}` }),
        h('div', { class: 'stack' },
          h('button', { class: 'btn btn-soft btn-block', type: 'button', text: t('prof.signOut'), onclick: () => actions.signOut() }),
          h('button', { class: 'btn btn-danger btn-block', type: 'button', text: t('prof.deleteData'), onclick: async () => {
            if (await confirmSheet({ title: t('prof.deleteTitle'), message: t('prof.deleteMsg'), confirmLabel: t('common.delete'), danger: true })) actions.deleteMyData();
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

  return { unmount() { unsubScope(); unsub(); unsubPhone(); unsubApp(); unsubAdm(); } };
}
