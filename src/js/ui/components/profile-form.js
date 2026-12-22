import { COUNTRY_CODES } from '../../config/constants.js';
import { parseM, cleanM, GOALS, TIMES, PLAN_MAX } from '../../services/plan.js';
import { parseQ, cleanQ } from '../../services/qcard.js';
import { QCARD } from '../../config/constants.js';
import { detectCountry, flagOf, validCountry } from '../../utils/country.js';
import { createCountryPicker } from './country-picker.js';
import { h } from '../../utils/dom.js';
import { INTERESTS, LIMITS, LANGUAGES, MAX_LANGS, STATUSES, STATUS_DURATIONS } from '../../config/constants.js';
import { t, interestLabel } from '../../i18n/index.js';
import { parseR, cleanR, ERA_KINDS, ERA_YEARS, ERA_TEXT_MAX } from '../../services/era.js';
import { parseLangs } from '../../services/langpair.js';
import { toast } from '../toast.js';
import { avatarEl, setAvatar, setAvatarPhotoUri, isPhotoCode } from '../avatar.js';
import { isPortraitCode, portraitGender, portraitFile, randomPortraitCode, PORTRAIT_CODES } from '../portraits.js';
import { GENDERS, PHOTO } from '../../config/constants.js';
import { checkPhotoFile, resizePhoto } from '../../utils/image.js';
import { store } from '../../core/state.js';

/** 프로필 생성/수정 공용 폼. onSubmit({n,e,b,i}) → Promise<boolean> */
// v6.17.0: document 의 paste 리스너가 화면을 나가도 남아 폼 DOM(아바타 갤러리 ≈1,400노드)을 계속 붙잡던 누수 수정 — 한 번에 하나만 두고, 화면이 사라질 때 form._destroy() 로 제거
let activePaste = null;
export function createProfileForm({ initial = {}, submitLabel = t('common.save'), onSubmit }) {
  const state = {
    e: initial.e || '',
    gd: initial.gd === 'm' || initial.gd === 'f' ? initial.gd : '',
    i: new Set(String(initial.i || '').split(',').filter(Boolean)),
    l: new Set(String(initial.l || '').split(',').filter(Boolean)),
    w: new Set(parseLangs(initial.w)), // v6.2.0 배우고 싶은 언어
  };
  // 활동 상태: 만료된 값은 "없음"으로 시작
  const stActive = initial.s && !(initial.sx && initial.sx <= Date.now());

  const name = h('input', {
    class: 'input', type: 'text', id: 'pf-name', required: true, maxlength: LIMITS.NAME_MAX,
    placeholder: t('pf.namePh'), autocomplete: 'nickname', value: initial.n || '',
  });

  // ── 아바타: 완성된 인물 목록(남성 27 / 여성 29)에서 고르거나, 내 사진을 올린다 (피부·머리 같은 세부 옵션은 없음) ──
  const myUid = store.get().user?.uid;
  const hadPhoto = isPhotoCode(initial.e); // 기존에 사진 아바타를 쓰고 있었는지
  let photoMode = hadPhoto; // 현재 사진 아바타 상태
  let photoUri; // 이번에 새로 고른 사진(data URI)
  let touched = Boolean(initial.e); // 사용자가 직접 고른 적 있는지(없으면 성별 선택에 맞춰 기본 아바타를 바꿔 줌)
  if (isPortraitCode(state.e)) state.e = portraitFile(state.e); // 예전 번호는 지금 있는 이미지로 맞춤
  else if (!isPhotoCode(state.e) && !state.e) state.e = randomPortraitCode(state.gd);
  let tab = state.gd || portraitGender(state.e) || 'm'; // 목록에 보이는 성별
  const preview = avatarEl(state.e, 'avatar avatar-xl', myUid);

  const tabBtns = GENDERS.map((g) => h('button', { type: 'button', class: 'seg', role: 'tab', dataset: { avtab: g }, text: `${g === 'm' ? '♂' : '♀'} ${t(`gender.${g}`)}` }));
  const gallery = h('div', { class: 'av-gallery', role: 'radiogroup', 'aria-label': t('pf.avatar') });
  const galleryBtns = new Map();
  for (const g of GENDERS) {
    for (const code of PORTRAIT_CODES[g]) {
      const thumb = avatarEl(code, 'avatar');
      const btn = h('button', { type: 'button', class: 'av-pick', role: 'radio', dataset: { code, g }, 'aria-label': `${t(`gender.${g}`)} ${Number(code.slice(1))}`, 'aria-checked': 'false' }, thumb);
      btn.addEventListener('click', () => { touched = true; photoMode = false; photoUri = undefined; state.e = code; paintAvatar(); });
      galleryBtns.set(code, btn);
      gallery.append(btn);
    }
  }
  function paintAvatar() {
    if (!photoUri && !(photoMode && isPhotoCode(state.e))) setAvatar(preview, state.e, myUid);
    for (const [code, btn] of galleryBtns) {
      btn.hidden = code[0] !== tab;
      btn.setAttribute('aria-checked', String(!photoMode && state.e === code));
    }
    tabBtns.forEach((b) => b.setAttribute('aria-selected', String(b.dataset.avtab === tab)));
    rmBtn.hidden = !photoMode;
  }
  tabBtns.forEach((b) => b.addEventListener('click', () => { tab = b.dataset.avtab; paintAvatar(); }));

  // 개인 사진을 아바타 대신 사용 (원본 최대 PHOTO.MAX_BYTES, 서버에는 192px JPEG 만 저장)
  const fileIn = h('input', { type: 'file', id: 'pf-photo', accept: PHOTO.TYPES.join(','), hidden: true });
  const upBtn = h('button', { type: 'button', class: 'btn btn-soft btn-sm', id: 'pf-photo-btn', text: `📷 ${t('ph.upload')}` });
  const rmBtn = h('button', { type: 'button', class: 'btn btn-plain btn-sm', id: 'pf-photo-rm', text: t('ph.remove'), hidden: true });
  const photoNote = h('small', { class: 'muted', text: t('ph.hint', { kb: Math.round(PHOTO.MAX_BYTES / 1024) }) });
  upBtn.addEventListener('click', () => fileIn.click());
  fileIn.addEventListener('change', async () => {
    const f = fileIn.files?.[0];
    fileIn.value = '';
    await usePhotoFile(f);
  });
  async function usePhotoFile(f, pasted = false) {
    if (!f) return;
    let bad = checkPhotoFile(f);
    if (pasted && bad === 'size' && f.size <= 8 * 1024 * 1024) bad = ''; // 붙여넣은 화면 캡처는 커도 된다(어차피 192px 로 줄여 저장, 원본은 서버로 안 보냄)
    if (bad) { toast(t(`ph.err.${bad}`, { kb: Math.round(PHOTO.MAX_BYTES / 1024) }), 'error'); return; }
    try {
      photoUri = await resizePhoto(f);
      photoMode = true; touched = true;
      state.e = 'p' + Date.now().toString(36).slice(-7); // 사진을 가리키는 표식(8자)
      setAvatarPhotoUri(preview, photoUri);
      paintAvatar();
    } catch { toast(t('ph.err.decode'), 'error'); }
  }
  // v6.12.7: 이미지 복사(Ctrl/⌘+V) → 붙여넣기. 입력 칸에 글자를 붙여넣는 경우는 건드리지 않고, 클립보드에 이미지 파일이 있을 때만 사진으로 쓴다.
  const onPaste = (e) => {
    if (!preview.isConnected) { document.removeEventListener('paste', onPaste); return; }
    const f = [...(e.clipboardData?.files || [])].find((x) => /^image\//.test(x.type));
    if (!f) return;
    e.preventDefault(); usePhotoFile(f, true);
  };
  if (activePaste) document.removeEventListener('paste', activePaste);
  activePaste = onPaste; document.addEventListener('paste', onPaste);
  // 사진 빼기 → 성별에 맞는 인물 아바타로 복귀
  rmBtn.addEventListener('click', () => { photoMode = false; photoUri = undefined; state.e = randomPortraitCode(state.gd || tab); paintAvatar(); });

  const avatarEditor = h('div', { class: 'av-editor' },
    h('div', { class: 'av-preview' }, preview, upBtn, rmBtn, fileIn, photoNote),
    h('div', { class: 'av-list' }, h('div', { class: 'segmented', role: 'tablist' }, tabBtns), gallery),
  );
  paintAvatar();
  // 성별을 고르면 아직 직접 고르지 않은 기본 아바타/목록 탭을 그 성별에 맞춘다
  function onGender(g) {
    tab = g;
    if (!touched && !photoMode) state.e = randomPortraitCode(g);
    else if (!photoMode && isPortraitCode(state.e) && portraitGender(state.e) !== g) state.e = PORTRAIT_CODES[g][(Number(state.e.slice(1)) - 1) % PORTRAIT_CODES[g].length];
    paintAvatar();
  }

  const bio = h('textarea', {
    class: 'input textarea', id: 'pf-bio', rows: 3, maxlength: LIMITS.BIO_MAX,
    placeholder: t('pf.bioPh'),
  });
  bio.value = initial.b || '';
  const counter = h('span', { class: 'counter', text: `${bio.value.length}/${LIMITS.BIO_MAX}` });
  bio.addEventListener('input', () => { counter.textContent = `${bio.value.length}/${LIMITS.BIO_MAX}`; });

  // v4.0.0: 친구 관계 목적(최대 3) · 활동 가능 시간대 — 추천(Match 2.0)에 쓰인다
  const m0 = parseM(initial.m); const plan = { goals: new Set(m0.goals), times: new Set(m0.times) };
  const planChips = (list, set, max, key) => h('div', { class: 'chips', role: 'group' }, list.map((it) => {
    const btn = h('button', { type: 'button', class: 'chip', dataset: { plan: key, id: it.id }, 'aria-pressed': String(set.has(it.id)), text: `${it.icon} ${t(`${key}.${it.id}`)}` });
    btn.addEventListener('click', () => {
      if (set.has(it.id)) set.delete(it.id); else if (set.size >= max) { toast(t('plan.max', { n: max })); return; } else set.add(it.id);
      btn.setAttribute('aria-pressed', String(set.has(it.id)));
    });
    return btn;
  }));
  const goalChips = planChips(GOALS, plan.goals, PLAN_MAX.goals, 'goal');
  const timeChips = planChips(TIMES, plan.times, PLAN_MAX.times, 'time');

  const q0 = parseQ(initial.q);
  const qSel = h('select', { class: 'select', id: 'pf-q', 'aria-label': t('q.title') }, h('option', { value: '', text: t('q.none') }), ...QCARD.IDS.map((id) => h('option', { value: id, text: t(`q.${id}`) })));
  qSel.value = q0?.id || '';
  const qAns = h('input', { class: 'input', type: 'text', id: 'pf-qa', maxlength: QCARD.ANSWER_MAX, placeholder: t('q.ph'), 'aria-label': t('q.ph'), value: q0?.a || '' });
  const syncQ = () => { qAns.hidden = !qSel.value; };
  qSel.addEventListener('change', () => { syncQ(); if (qSel.value) qAns.focus(); }); syncQ();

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
  const wBtns = LANGUAGES.map((lg) =>
    h('button', {
      type: 'button', class: 'chip', dataset: { learn: lg.id }, 'aria-pressed': String(state.w.has(lg.id)), text: lg.label,
      onclick: (ev) => {
        const btn = ev.currentTarget;
        if (state.w.has(lg.id)) state.w.delete(lg.id);
        else if (state.w.size >= MAX_LANGS) return;
        else state.w.add(lg.id);
        btn.setAttribute('aria-pressed', String(state.w.has(lg.id)));
      },
    }),
  );
  // v6.2.0 "그 시절 나" 카드: 연도 + 종류(학교/직장/군대) + 추억 한 줄
  const r0 = parseR(initial.r);
  const eraYear = h('select', { class: 'select', id: 'pf-era-year', 'aria-label': t('era.year') }, h('option', { value: '', text: t('era.none') }), ERA_YEARS.slice().reverse().map((y) => h('option', { value: String(y).slice(2), text: String(y) })));
  const eraKind = h('select', { class: 'select', id: 'pf-era-kind', 'aria-label': t('era.kind') }, ERA_KINDS.map((k) => h('option', { value: k, text: t(`era.k.${k}`) })));
  const eraText = h('input', { class: 'input', type: 'text', id: 'pf-era-text', maxlength: ERA_TEXT_MAX, placeholder: t('era.ph'), 'aria-label': t('era.ph') });
  if (r0) { eraYear.value = r0.yy; eraKind.value = r0.kind; eraText.value = r0.text; }
  const syncEra = () => { eraKind.hidden = !eraYear.value; eraText.hidden = !eraYear.value; };
  eraYear.addEventListener('change', () => { syncEra(); if (eraYear.value) eraText.focus(); }); syncEra();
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

  // 내 국가(자기 선언). 비우면 국가별 접속자 목록에 나를 게시하지 않는다. 기본값은 시간대/언어로 추정
  const guess = detectCountry();
  const cc0 = validCountry(initial.cc) ? initial.cc : initial.e ? '' : guess; // 기존 사용자가 의도적으로 비운 경우는 그대로 비움
  const ccSel = createCountryPicker({ value: cc0 }); // v6.3.0: 검색해서 고르는 국가 선택(숨은 #pf-country 에 코드 보관)

  // 성별(필수)
  const gBtns = GENDERS.map((g) => h('button', { type: 'button', class: 'chip chip-gender', role: 'radio', dataset: { gd: g }, 'aria-checked': String(state.gd === g), text: `${g === 'm' ? '♂' : '♀'} ${t(`gender.${g}`)}` }));
  for (const b of gBtns) b.addEventListener('click', () => { state.gd = b.dataset.gd; gBtns.forEach((x) => x.setAttribute('aria-checked', String(x.dataset.gd === state.gd))); onGender(state.gd); });
  const genderField = h('div', { class: 'field', id: 'pf-gender' }, h('span', { class: 'label', text: `${t('gender.label')} *` }), h('div', { class: 'chips', role: 'radiogroup', 'aria-label': t('gender.label') }, gBtns));

  const submit = h('button', { class: 'btn btn-primary btn-block', type: 'submit', text: submitLabel });

  const form = h(
    'form',
    { class: 'form', novalidate: true },
    h('div', { class: 'field' }, h('label', { for: 'pf-name', text: t('pf.nickname') }), name),
    genderField,
    h('div', { class: 'field' }, h('span', { class: 'label', text: t('pf.avatar') }), avatarEditor),
    h('div', { class: 'field' }, h('div', { class: 'label-row' }, h('label', { for: 'pf-bio', text: t('pf.bio') }), counter), bio),
    h('div', { class: 'field', id: 'pf-plan' }, h('label', { text: `🤝 ${t('plan.goals')}` }), h('p', { class: 'muted small', text: t('plan.desc') }), goalChips, h('label', { text: `🕒 ${t('plan.times')}` }), timeChips),
    h('div', { class: 'field', id: 'pf-era' }, h('label', { for: 'pf-era-year', text: `🎞️ ${t('era.title')}` }), h('p', { class: 'muted small', text: t('era.desc') }), h('div', { class: 'era-row' }, eraYear, eraKind), eraText),
    h('div', { class: 'field' }, h('label', { for: 'pf-q', text: `💬 ${t('q.title')}` }), h('p', { class: 'muted small', text: t('q.desc') }), qSel, qAns),
    h('div', { class: 'field' }, h('span', { class: 'label', text: t('pf.interests', { n: LIMITS.MAX_INTERESTS }) }), h('div', { class: 'chips' }, chipBtns)),
    h('div', { class: 'field' }, h('span', { class: 'label', text: t('profile.languages') }), h('div', { class: 'chips' }, langBtns)),
    h('div', { class: 'field', id: 'pf-learn' }, h('span', { class: 'label', text: `🗣️ ${t('lp.title')}` }), h('p', { class: 'muted small', text: t('lp.desc') }), h('div', { class: 'chips' }, wBtns)),
    h('div', { class: 'field' }, h('label', { class: 'label', for: 'pf-country-q', text: t('ctry.myc') }), ccSel.el, h('small', { class: 'muted', text: guess ? `${t('ctry.detected', { name: t(`cty.${guess}`) })} · ${t('ctry.myc_hint')}` : t('ctry.myc_hint') })),
    h('div', { class: 'field' }, h('span', { class: 'label', text: t('status.title') }), statusSel, h('div', { class: 'label-row' }, h('span', { class: 'label', text: t('status.duration') }), durSel), h('small', { class: 'muted', text: t('status.hint') })),
    submit,
  );

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (!name.value.trim()) { toast(t('pf.needName'), 'error'); name.focus(); return; }
    if (!state.gd) { toast(t('pf.needGender'), 'error'); genderField.scrollIntoView?.({ block: 'center' }); return; }
    submit.disabled = true;
    try {
      const out = { n: name.value, e: state.e, b: bio.value, q: cleanQ(qSel.value, qAns.value), m: cleanM([...plan.goals], [...plan.times]), i: [...state.i].join(','), l: [...state.l].join(','), w: [...state.w].join(','), r: cleanR(eraYear.value, eraKind.value, eraText.value), cc: ccSel.value, gd: state.gd };
      if (photoUri) out.photo = photoUri; else if (!photoMode && hadPhoto) out.photo = null; // 새 사진 / 사진 삭제 / 변경 없음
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
  form._destroy = () => { document.removeEventListener('paste', onPaste); if (activePaste === onPaste) activePaste = null; };
  return form;
}
