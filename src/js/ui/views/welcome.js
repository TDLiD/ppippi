// 로그인 전 / 프로필 생성 / 로딩 / 오류 화면 (phase 에 따라 분기). phase 가 바뀌면 라우터가 다시 마운트한다.
import { h } from '../../utils/dom.js';
import { store } from '../../core/state.js';
import { actions } from '../../core/actions.js';
import { createProfileForm } from '../components/profile-form.js';
import { t } from '../../i18n/index.js';

export function mount(root) {
  const s = store.get();
  const wrap = h('section', { class: 'page welcome' });

  if (s.phase === 'boot') {
    wrap.append(h('div', { class: 'center' }, h('div', { class: 'spinner', 'aria-hidden': 'true' }), h('p', { class: 'muted', text: t('common.loading') })));
  } else if (s.phase === 'error') {
    wrap.append(
      h('div', { class: 'panel center' },
        h('h2', { text: t('wel.connErr') }),
        h('p', { class: 'muted', text: s.error || t('wel.tryLater') }),
        h('button', { class: 'btn btn-primary', type: 'button', text: t('common.retry'), onclick: () => location.reload() }),
      ),
    );
  } else if (s.phase === 'needProfile') {
    wrap.append(
      h('div', { class: 'panel' },
        h('h2', { text: t('wel.createProfile') }),
        h('p', { class: 'muted', text: t('wel.profileHint') }),
        createProfileForm({ initial: { n: s.user?.name || '' }, submitLabel: t('wel.start'), onSubmit: (p) => actions.saveProfile(p) }),
      ),
    );
  } else {
    const agree = h('input', { type: 'checkbox', id: 'agree' });
    const google = h('button', { class: 'btn btn-primary btn-block', type: 'button', disabled: true, text: t('wel.google'), onclick: () => actions.signInGoogle() });
    const guest = h('button', { class: 'btn btn-soft btn-block', type: 'button', disabled: true, text: t('wel.guest'), onclick: () => actions.signInGuest() });
    agree.addEventListener('change', () => { google.disabled = guest.disabled = !agree.checked; });

    wrap.append(
      h('div', { class: 'hero' },
        h('div', { class: 'hero-art', 'aria-hidden': 'true', text: '📍' }),
        h('h1', { text: t('wel.h1') }),
        h('p', { class: 'lead', text: t('wel.lead') }),
      ),
      h('ul', { class: 'features' },
        h('li', null, h('span', { 'aria-hidden': 'true', text: '🔒' }), h('div', null, h('strong', { text: t('wel.f1t') }), h('small', { text: t('wel.f1d') }))),
        h('li', null, h('span', { 'aria-hidden': 'true', text: '👻' }), h('div', null, h('strong', { text: t('wel.f2t') }), h('small', { text: t('wel.f2d') }))),
        h('li', null, h('span', { 'aria-hidden': 'true', text: '🤝' }), h('div', null, h('strong', { text: t('wel.f3t') }), h('small', { text: t('wel.f3d') }))),
      ),
      h('div', { class: 'panel' },
        h('label', { class: 'check', for: 'agree' }, agree, h('span', { text: t('wel.agree') })),
        google,
        guest,
        s.backendKind === 'demo' ? h('p', { class: 'note', text: t('wel.demoNote') }) : null,
      ),
    );
  }
  root.append(wrap);
  return { unmount() {} };
}
