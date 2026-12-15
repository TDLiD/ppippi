// v6.0.0 첫 경험 3스텝(풀스크린): ① 왜 위치가 필요한가(+숨김으로 시작) ② 관심사·취향 퀴즈 ③ 사진/전화 인증·안전.
// 가입 후 24시간 이내(isNewAccount)인 정식 회원에게 한 번만 보인다. 닫아도 다시 뜨지 않는다(이 기기 기준).
import { h } from '../utils/dom.js';
import { store } from '../core/state.js';
import { actions } from '../core/actions.js';
import { t } from '../i18n/index.js';
import { load, save } from '../utils/storage.js';
import { isNewAccount } from '../services/newaccount.js';
import { PRESETS } from '../config/constants.js';

/** 순수: 보여 줄지 판단 */
export function shouldOnboard({ phase, user, profile }, seen = {}, now = Date.now()) {
  return phase === 'ready' && Boolean(user) && !user.anonymous && Boolean(profile) && !seen[user.uid] && isNewAccount(profile, now);
}

let root = null;
export function initOnboarding() {
  const check = () => {
    const s = store.get();
    if (root || !shouldOnboard(s, load('onboard', {}))) return;
    const uid = s.user.uid; save('onboard', { ...load('onboard', {}), [uid]: 1 });
    open();
  };
  store.subscribe(['phase', 'user', 'profile'], () => setTimeout(check, 600));
}

function open() {
  let step = 0;
  const body = h('div', { class: 'ob-body' });
  const dots = h('div', { class: 'ob-dots', 'aria-hidden': 'true' }, [0, 1, 2].map(() => h('span', { class: 'ob-dot' })));
  const skip = h('button', { class: 'btn btn-plain btn-sm ob-skip', type: 'button', dataset: { act: 'ob-skip' }, text: t('ob.skip'), onclick: () => close() });
  root = h('div', { class: 'ob', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('ob.label'), id: 'onboarding' }, h('div', { class: 'ob-top' }, dots, skip), body);
  const go = (n) => { step = n; paint(); };
  const close = (href) => { root?.remove(); root = null; if (href) location.hash = href; };
  const STEPS = [
    () => ({ ico: '📍', title: t('ob.1.t'), sub: t('ob.1.d'), pts: [t('ob.1.a'), t('ob.1.b'), t('ob.1.c')],
      // v6.10.0: 권한을 묻기 전에 '무엇을 만날 수 있는지'부터 보여 주고, 권한 없이 동네만 골라 미리 볼 수도 있게 한다
      extra: [
        h('p', { class: 'ob-peek', id: 'ob-peek', text: (store.get().countryUsers?.length || 0) > 0 ? t('ob.1.peek', { n: store.get().countryUsers.length }) : t('ob.1.peekNone') }),
        h('p', { class: 'muted small', text: t('ob.1.pick') }),
        h('div', { class: 'ob-hoods', role: 'group', 'aria-label': t('ob.1.pick') }, PRESETS.slice(0, 8).map((pr) => h('button', { class: 'chip', type: 'button', dataset: { hood: pr.id }, text: pr.name, onclick: () => { actions.useManualLocation(pr.id); go(1); } }))),
      ],
      btns: [['primary', t('ob.1.use'), 'ob-loc', () => { actions.locate(); go(1); }], ['soft', t('ob.1.ghost'), 'ob-ghost', async () => { await actions.setGhost(true, 3600000); go(1); }]] }),
    () => ({ ico: '🧩', title: t('ob.2.t'), sub: t('ob.2.d'), pts: [t('ob.2.a'), t('ob.2.b')],
      btns: [['primary', t('ob.2.go'), 'ob-quiz', () => close('#/profile?quiz=1')], ['soft', t('ob.next'), 'ob-next', () => go(2)]] }),
    () => ({ ico: '🛡️', title: t('ob.3.t'), sub: t('ob.3.d'), pts: [t('ob.3.a'), t('ob.3.b'), t('ob.3.c')],
      btns: [['primary', t('ob.3.go'), 'ob-verify', () => close('#/profile')], ['soft', t('ob.done'), 'ob-done', () => close('#/welcome')]] }),
  ];
  function paint() {
    [...dots.children].forEach((d, i) => d.classList.toggle('on', i <= step));
    const s = STEPS[step]();
    body.replaceChildren(
      h('div', { class: 'ob-ico', 'aria-hidden': 'true', text: s.ico }),
      h('p', { class: 'ob-step muted small', text: t('ob.step', { n: step + 1, m: 3 }) }),
      h('h2', { class: 'ob-title', text: s.title }),
      h('p', { class: 'ob-sub', text: s.sub }),
      h('ul', { class: 'ob-pts' }, s.pts.map((x) => h('li', { text: x }))),
      ...(s.extra || []),
      h('div', { class: 'ob-btns' }, s.btns.map(([k, label, act, run]) => h('button', { class: `btn btn-${k} btn-block`, type: 'button', dataset: { act }, text: label, onclick: run }))));
    body.querySelector('button')?.focus();
  }
  document.body.append(root); paint();
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
}
