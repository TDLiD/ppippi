// 내 프로필 + 설정(공개/숨김, 로그아웃, 데이터 삭제) + 버전 정보
import { h, setText } from '../../utils/dom.js';
import { store } from '../../core/state.js';
import { actions } from '../../core/actions.js';
import { VERSION, BUILD_DATE, CODENAME } from '../../config/version.js';
import { createProfileForm } from '../components/profile-form.js';
import { confirmSheet } from '../sheet.js';
import { t, LANGS, getLang, setLang } from '../../i18n/index.js';
import { load, save } from '../../utils/storage.js';
import { pageHero } from '../components/page-hero.js';

export function mount(root) {
  const s = store.get();

  const toggle = h('input', { type: 'checkbox', class: 'switch', id: 'vis', role: 'switch' });
  toggle.checked = s.visible;
  toggle.addEventListener('change', () => actions.setVisible(toggle.checked));
  const visHint = h('small', { class: 'muted' });
  const paintVis = () => setText(visHint, store.get().visible ? t('prof.visOn') : t('prof.visOff'));
  paintVis();
  const unsub = store.subscribe(['visible'], paintVis);

  const langSel = h('select', { class: 'select', id: 'lang-select', 'aria-label': t('settings.language') },
    LANGS.map((l) => h('option', { value: l.code, text: l.label })));
  langSel.value = getLang();
  langSel.addEventListener('change', () => setLang(langSel.value));
  const themeSel = h('select', { class: 'select', id: 'theme-select', 'aria-label': t('settings.theme') },
    h('option', { value: 'auto', text: t('settings.auto') }), h('option', { value: 'light', text: t('settings.light') }), h('option', { value: 'dark', text: t('settings.dark') }));
  themeSel.value = load('prefs', {}).theme || 'auto';
  themeSel.addEventListener('change', () => {
    const v = themeSel.value;
    save('prefs', { ...load('prefs', {}), theme: v });
    if (v === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = v;
  });

  const acct = s.user?.anonymous ? t('prof.guest') : s.user?.name || t('prof.loggedIn');

  root.append(
    h('section', { class: 'page page-profile' },
      pageHero('profile'),
      h('div', { class: 'panel' },
        h('h2', { text: t('prof.myProfile') }),
        createProfileForm({ initial: s.profile ?? {}, submitLabel: t('common.save'), onSubmit: (p) => actions.saveProfile(p) }),
      ),
      h('div', { class: 'panel' },
        h('h2', { text: t('prof.privacy') }),
        h('label', { class: 'switch-row', for: 'vis' }, h('div', null, h('strong', { text: t('prof.showLoc') }), visHint), toggle),
        h('p', { class: 'muted small', text: t('prof.privacyNote') }),
      ),
      h('div', { class: 'panel' },
        h('h2', { text: t('settings.language') }), langSel,
        h('h2', { class: 'sub-h', text: t('settings.theme') }), themeSel,
      ),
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

  return { unmount() { unsub(); } };
}
