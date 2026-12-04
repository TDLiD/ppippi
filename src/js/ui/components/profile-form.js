import { h } from '../../utils/dom.js';
import { INTERESTS, LIMITS, LANGUAGES, MAX_LANGS, STATUSES, STATUS_DURATIONS } from '../../config/constants.js';
import { t, interestLabel } from '../../i18n/index.js';
import { toast } from '../toast.js';
import { avatarEl, setAvatar, parseAvatar, buildAvatarCode, randomAvatarCode, AVATAR_PALETTES } from '../avatar.js';

/** 프로필 생성/수정 공용 폼. onSubmit({n,e,b,i}) → Promise<boolean> */
export function createProfileForm({ initial = {}, submitLabel = t('common.save'), onSubmit }) {
  const state = {
    e: initial.e || '',
    i: new Set(String(initial.i || '').split(',').filter(Boolean)),
    l: new Set(String(initial.l || '').split(',').filter(Boolean)),
  };
  // 활동 상태: 만료된 값은 "없음"으로 시작
  const stActive = initial.s && !(initial.sx && initial.sx <= Date.now());

  const name = h('input', {
    class: 'input', type: 'text', id: 'pf-name', required: true, maxlength: LIMITS.NAME_MAX,
    placeholder: t('pf.namePh'), autocomplete: 'nickname', value: initial.n || '',
  });

  // ── 3D 아바타 편집기 ──
  const parts = parseAvatar(state.e) || parseAvatar(randomAvatarCode());
  if (!state.e) state.e = buildAvatarCode(parts); // 신규 → 무작위 시작. 기존 이모지 사용자는 옵션을 건드리기 전까지 그대로 유지
  const preview = avatarEl(state.e, 'avatar avatar-xl');
  const ROWS = [
    { key: 'skin', label: 'av.skin', kind: 'swatch', n: 6 }, { key: 'hair', label: 'av.hairStyle', kind: 'thumb', n: 6 },
    { key: 'hairColor', label: 'av.hairColor', kind: 'swatch', n: 8 }, { key: 'outfit', label: 'av.outfit', kind: 'swatch', n: 8 },
    { key: 'bg', label: 'av.bg', kind: 'swatch', n: 8 }, { key: 'acc', label: 'av.acc', kind: 'thumb', n: 4 },
  ];
  const optBtns = [];
  const refreshAvatar = () => {
    state.e = buildAvatarCode(parts);
    setAvatar(preview, state.e);
    for (const o of optBtns) {
      o.btn.setAttribute('aria-checked', String(parts[o.key] === o.i));
      if (o.kind === 'thumb') setAvatar(o.thumb, buildAvatarCode({ ...parts, [o.key]: o.i }));
    }
  };
  const avatarRows = ROWS.map((r) => {
    const btns = Array.from({ length: r.n }, (_, i) => {
      const btn = h('button', { type: 'button', class: `av-opt av-${r.kind}`, role: 'radio', 'aria-label': `${t(r.label)} ${i + 1}`, 'aria-checked': 'false' });
      let thumb = null;
      if (r.kind === 'swatch') btn.style.background = AVATAR_PALETTES[r.key === 'hairColor' ? 'hairColor' : r.key][i];
      else { thumb = avatarEl(buildAvatarCode({ ...parts, [r.key]: i }), 'avatar'); btn.append(thumb); }
      btn.addEventListener('click', () => { parts[r.key] = i; refreshAvatar(); });
      optBtns.push({ btn, key: r.key, i, kind: r.kind, thumb });
      return btn;
    });
    return h('div', { class: 'av-row' }, h('span', { class: 'av-label', text: t(r.label) }), h('div', { class: 'av-opts', role: 'radiogroup', 'aria-label': t(r.label) }, btns));
  });
  const shuffle = h('button', { type: 'button', class: 'btn btn-soft btn-sm', text: `🎲 ${t('av.shuffle')}` });
  shuffle.addEventListener('click', () => { Object.assign(parts, parseAvatar(randomAvatarCode())); refreshAvatar(); });
  const avatarEditor = h('div', { class: 'av-editor' }, h('div', { class: 'av-preview' }, preview, shuffle), h('div', { class: 'av-rows' }, avatarRows));
  refreshAvatar();
  if (!parseAvatar(initial.e) && initial.e) { state.e = initial.e; setAvatar(preview, state.e); } // 레거시 이모지 유지

  const bio = h('textarea', {
    class: 'input textarea', id: 'pf-bio', rows: 3, maxlength: LIMITS.BIO_MAX,
    placeholder: t('pf.bioPh'),
  });
  bio.value = initial.b || '';
  const counter = h('span', { class: 'counter', text: `${bio.value.length}/${LIMITS.BIO_MAX}` });
  bio.addEventListener('input', () => { counter.textContent = `${bio.value.length}/${LIMITS.BIO_MAX}`; });

  const chipBtns = INTERESTS.map((it) =>
    h('button', {
      type: 'button', class: 'chip', 'aria-pressed': String(state.i.has(it.id)), text: `${it.icon} ${interestLabel(it.id, it.label)}`,
      onclick: (ev) => {
        const btn = ev.currentTarget;
        if (state.i.has(it.id)) state.i.delete(it.id);
        else if (state.i.size >= LIMITS.MAX_INTERESTS) { toast(t('pf.maxInterests', { n: LIMITS.MAX_INTERESTS })); return; }
        else state.i.add(it.id);
        btn.setAttribute('aria-pressed', String(state.i.has(it.id)));
      },
    }),
  );

  const langBtns = LANGUAGES.map((lg) =>
    h('button', {
      type: 'button', class: 'chip', dataset: { lang: lg.id }, 'aria-pressed': String(state.l.has(lg.id)), text: lg.label,
      onclick: (ev) => {
        const btn = ev.currentTarget;
        if (state.l.has(lg.id)) state.l.delete(lg.id);
        else if (state.l.size >= MAX_LANGS) return;
        else state.l.add(lg.id);
        btn.setAttribute('aria-pressed', String(state.l.has(lg.id)));
      },
    }),
  );
  const statusSel = h('select', { class: 'select', id: 'pf-status' },
    h('option', { value: '', text: t('status.none') }),
    STATUSES.map((x) => h('option', { value: x.id, text: `${x.icon} ${t(`status.${x.id}`)}` })));
  statusSel.value = stActive ? initial.s : '';
  const durSel = h('select', { class: 'select', id: 'pf-status-dur' },
    Object.keys(STATUS_DURATIONS).map((k) => h('option', { value: k, text: t(`status.d${k}`) })));
  durSel.value = '4h';
  let statusTouched = false;
  statusSel.addEventListener('change', () => { statusTouched = true; });
  durSel.addEventListener('change', () => { statusTouched = true; });

  const submit = h('button', { class: 'btn btn-primary btn-block', type: 'submit', text: submitLabel });

  const form = h(
    'form',
    { class: 'form', novalidate: true },
    h('div', { class: 'field' }, h('label', { for: 'pf-name', text: t('pf.nickname') }), name),
    h('div', { class: 'field' }, h('span', { class: 'label', text: t('pf.avatar') }), avatarEditor),
    h('div', { class: 'field' }, h('div', { class: 'label-row' }, h('label', { for: 'pf-bio', text: t('pf.bio') }), counter), bio),
    h('div', { class: 'field' }, h('span', { class: 'label', text: t('pf.interests', { n: LIMITS.MAX_INTERESTS }) }), h('div', { class: 'chips' }, chipBtns)),
    h('div', { class: 'field' }, h('span', { class: 'label', text: t('profile.languages') }), h('div', { class: 'chips' }, langBtns)),
    h('div', { class: 'field' }, h('span', { class: 'label', text: t('status.title') }), statusSel, h('div', { class: 'label-row' }, h('span', { class: 'label', text: t('status.duration') }), durSel), h('small', { class: 'muted', text: t('status.hint') })),
    submit,
  );

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (!name.value.trim()) { toast(t('pf.needName'), 'error'); name.focus(); return; }
    submit.disabled = true;
    try {
      const out = { n: name.value, e: state.e, b: bio.value, i: [...state.i].join(','), l: [...state.l].join(',') };
      if (statusSel.value) {
        out.s = statusSel.value;
        if (statusTouched || !stActive) out.sxKey = durSel.value; // 새로 고르면 기간 새로 시작, 그대로 저장하면 기존 만료 유지
        else out.sx = initial.sx;
      }
      await onSubmit(out);
    } finally {
      submit.disabled = false;
    }
  });
  return form;
}
