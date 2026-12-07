// 3D 느낌 아바타: 코드(예: "a2314057")로부터 SVG 를 만든다. 서버에는 이 짧은 코드(7자)만 저장된다(규칙의 e 길이 ≤8 이내 → 규칙 변경 불필요).
// 코드 형식: 'a' + 피부(0-5) 헤어스타일(0-5) 머리색(0-7) 옷색(0-7) 배경(0-7) 액세서리(0-3)
// 'a' 로 시작하지 않는 값은 예전 이모지 아바타(레거시)로 그대로 표시한다.
const SKINS = ['#ffdfc4', '#f6c9a2', '#e3ab7c', '#c98a55', '#a46a3e', '#6f4429'];
const HAIRS = ['#1d1b22', '#4a2c17', '#8a5a2b', '#d9ad45', '#b8452c', '#8a8b96', '#5b3fa0', '#2f7d9b'];
const OUTFITS = ['#ff5a4f', '#14b8a6', '#3b82f6', '#f59e0b', '#8b5cf6', '#ec4899', '#22c55e', '#475569'];
const BGS = ['#ffd9d2', '#c9f3ee', '#cfe0ff', '#ffe9b8', '#e0d4ff', '#ffd0e6', '#cdf3d6', '#d5dae3'];
export const AVATAR_COUNTS = { skin: 6, hair: 6, hairColor: 8, outfit: 8, bg: 8, acc: 4 };
export const AVATAR_PALETTES = { skin: SKINS, hairColor: HAIRS, outfit: OUTFITS, bg: BGS };
const KEYS = ['skin', 'hair', 'hairColor', 'outfit', 'bg', 'acc'];

export function isAvatarCode(c) { return typeof c === 'string' && /^a[0-9]{6}$/.test(c); }
export function parseAvatar(code) {
  if (!isAvatarCode(code)) return null;
  const o = {};
  KEYS.forEach((k, i) => { o[k] = Math.min(AVATAR_COUNTS[k] - 1, Number(code[i + 1])); });
  return o;
}
export function buildAvatarCode(o) { return 'a' + KEYS.map((k) => String(Math.max(0, Math.min(AVATAR_COUNTS[k] - 1, o[k] | 0)))).join(''); }
export function randomAvatarCode(rnd = Math.random) {
  const o = {}; for (const k of KEYS) o[k] = Math.floor(rnd() * AVATAR_COUNTS[k]);
  return buildAvatarCode(o);
}
/** 제목/토스트 같은 텍스트 자리용: 레거시 이모지면 이모지, 3D 아바타면 빈 문자열 */
export function isPhotoCode(c) { return typeof c === 'string' && /^p[0-9a-z]{7}$/.test(c); }
export function avatarText(code) { return isAvatarCode(code) || isPhotoCode(code) || /^[mf][0-9]{2}$/.test(code || '') ? '' : (code || ''); }

// ── 색 유틸 ──
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (a) => '#' + a.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const x = hex(a), y = hex(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };
const light = (c, t = 0.35) => mix(c, '#ffffff', t);
const dark = (c, t = 0.35) => mix(c, '#000000', t);

let seq = 0;

export function avatarSvg(code) {
  const a = parseAvatar(code);
  if (!a) return '';
  const id = `av${++seq}`;
  const skin = SKINS[a.skin], hair = HAIRS[a.hairColor], fit = OUTFITS[a.outfit], bg = BGS[a.bg];
  const g = (n) => `url(#${id}${n})`;
  const grad = (n, c1, c2, c3) => `<radialGradient id="${id}${n}" cx="36%" cy="28%" r="80%"><stop offset="0" stop-color="${c1}"/><stop offset="0.55" stop-color="${c2}"/><stop offset="1" stop-color="${c3}"/></radialGradient>`;
  const lin = (n, c1, c2) => `<linearGradient id="${id}${n}" x1="0" y1="0" x2="0.3" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>`;
  const defs = [
    `<clipPath id="${id}c"><circle cx="50" cy="50" r="50"/></clipPath>`,
    grad('b', light(bg, 0.55), bg, dark(bg, 0.18)),
    grad('s', light(skin, 0.38), skin, dark(skin, 0.28)),
    grad('h', light(hair, 0.32), hair, dark(hair, 0.4)),
    lin('o', light(fit, 0.28), dark(fit, 0.3)),
    `<radialGradient id="${id}v" cx="50%" cy="50%" r="50%"><stop offset="0.7" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.28"/></radialGradient>`,
    `<radialGradient id="${id}k" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#e8657a" stop-opacity="0.5"/><stop offset="1" stop-color="#e8657a" stop-opacity="0"/></radialGradient>`,
    `<radialGradient id="${id}g" cx="30%" cy="22%" r="60%"><stop offset="0" stop-color="#fff" stop-opacity="0.55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>`,
  ].join('');

  const hairBack = [
    '',
    '',
    `<g fill="${g('h')}"><circle cx="30" cy="38" r="10"/><circle cx="70" cy="38" r="10"/><circle cx="36" cy="26" r="11"/><circle cx="50" cy="21" r="12"/><circle cx="64" cy="26" r="11"/></g>`,
    `<path d="M25 46C21 20 38 12 50 12S79 20 75 46L77 80C70 86 60 82 58 72L42 72C40 82 30 86 23 80Z" fill="${g('h')}"/>`,
    `<circle cx="50" cy="13" r="9" fill="${g('h')}"/>`,
    '',
  ][a.hair];
  const hairFront = [
    `<path d="M28 45C25 25 38 17 50 17S75 25 72 45C68 34 60 30 50 30S32 34 28 45Z" fill="${g('h')}"/>`,
    `<path d="M27 47C23 24 40 14 55 17C69 19 77 31 73 47C70 36 62 29 46 29C37 30 31 37 27 47Z" fill="${g('h')}"/>`,
    `<path d="M30 40C34 31 42 28 50 28S66 31 70 40C64 35 58 34 50 34S36 35 30 40Z" fill="${g('h')}"/>`,
    `<path d="M28 45C25 25 38 17 50 17S75 25 72 45C66 33 58 30 50 30S34 33 28 45Z" fill="${g('h')}"/>`,
    `<path d="M28 45C25 26 38 18 50 18S75 26 72 45C68 34 60 30 50 30S32 34 28 45Z" fill="${g('h')}"/>`,
    `<path d="M29 41C29 27 38 22 50 22S71 27 71 41C66 32 58 29 50 29S34 32 29 41Z" fill="${g('h')}" opacity="0.92"/>`,
  ][a.hair];
  const hairShine = `<path d="M36 26C42 21 52 20 60 23" stroke="#fff" stroke-opacity="0.55" stroke-width="3" stroke-linecap="round" fill="none"/>`;

  const ink = dark(hair, 0.2);
  const eyes = a.acc === 3 ? '' : `<g><ellipse cx="42" cy="47" rx="3.1" ry="3.7" fill="#1b1b24"/><ellipse cx="58" cy="47" rx="3.1" ry="3.7" fill="#1b1b24"/><circle cx="43.2" cy="45.6" r="1.2" fill="#fff"/><circle cx="59.2" cy="45.6" r="1.2" fill="#fff"/><circle cx="41.2" cy="48.6" r="0.6" fill="#fff" opacity="0.7"/><circle cx="57.2" cy="48.6" r="0.6" fill="#fff" opacity="0.7"/></g>`;
  const brows = `<path d="M37 40.5Q42 38 46.5 40M53.5 40Q58 38 63 40.5" stroke="${ink}" stroke-width="1.8" stroke-linecap="round" fill="none"/>`;
  const acc = [
    '',
    `<g fill="rgba(255,255,255,0.18)" stroke="#2a2a35" stroke-width="1.8"><circle cx="42" cy="47" r="7.2"/><circle cx="58" cy="47" r="7.2"/><path d="M49.2 46.5Q50 45.5 50.8 46.5" fill="none"/></g>`,
    `<g><path d="M26 47C22 14 78 14 74 47" fill="none" stroke="#2c2c38" stroke-width="3.6" stroke-linecap="round"/><rect x="21" y="43" width="9" height="15" rx="4.5" fill="${g('o')}"/><rect x="70" y="43" width="9" height="15" rx="4.5" fill="${g('o')}"/></g>`,
    `<g><rect x="34" y="42.5" width="14" height="9.5" rx="4" fill="#1d1d27"/><rect x="52" y="42.5" width="14" height="9.5" rx="4" fill="#1d1d27"/><path d="M48 46.5h4" stroke="#1d1d27" stroke-width="2"/><path d="M36 44.5l5 0M54 44.5l5 0" stroke="#fff" stroke-opacity="0.5" stroke-width="1.6" stroke-linecap="round"/></g>`,
  ][a.acc];
  const smile = (a.hair + a.skin + a.outfit) % 2 === 0
    ? `<path d="M43.5 57Q50 63 56.5 57" stroke="${dark(skin, 0.55)}" stroke-width="2" stroke-linecap="round" fill="none"/>`
    : `<path d="M43 56.5Q50 65 57 56.5Z" fill="#7a2a34"/><path d="M45 58.8Q50 61 55 58.8" stroke="#fff" stroke-opacity="0.85" stroke-width="1.4" fill="none"/>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true" focusable="false"><defs>${defs}</defs>`
    + `<g clip-path="url(#${id}c)">`
    + `<rect width="100" height="100" fill="${g('b')}"/>`
    + `<ellipse cx="50" cy="96" rx="34" ry="6" fill="#000" opacity="0.12"/>`
    + hairBack
    // 몸: 어깨 + 목 + 옷깃
    + `<path d="M12 104C12 78 30 69 50 69S88 78 88 104Z" fill="${g('o')}"/>`
    + `<path d="M12 104C12 78 30 69 50 69S88 78 88 104Z" fill="url(#${id}g)" opacity="0.5"/>`
    + `<path d="M42 60V73C46 78 54 78 58 73V60Z" fill="${dark(skin, 0.22)}"/>`
    + `<path d="M40 71L50 82L60 71L56 69C53 73 47 73 44 69Z" fill="${light(fit, 0.55)}" opacity="0.9"/>`
    // 머리(구체감: 방사 그라데이션 + 귀)
    + `<ellipse cx="29.5" cy="49" rx="3.6" ry="5.2" fill="${dark(skin, 0.1)}"/><ellipse cx="70.5" cy="49" rx="3.6" ry="5.2" fill="${dark(skin, 0.18)}"/>`
    + `<ellipse cx="50" cy="46" rx="21" ry="23" fill="${g('s')}"/>`
    + `<ellipse cx="50" cy="66" rx="14" ry="3.4" fill="#000" opacity="0.1"/>`
    + hairFront + hairShine
    + `<ellipse cx="36" cy="55" rx="5.6" ry="3.6" fill="url(#${id}k)"/><ellipse cx="64" cy="55" rx="5.6" ry="3.6" fill="url(#${id}k)"/>`
    + brows + eyes
    + `<path d="M50 49.5Q52.4 54 50.2 54.6" stroke="${dark(skin, 0.35)}" stroke-width="1.3" stroke-linecap="round" fill="none" opacity="0.7"/>`
    + smile
    + acc
    // 유리구슬 같은 하이라이트 + 가장자리 어둡게(입체감)
    + `<ellipse cx="38" cy="30" rx="12" ry="6" fill="#fff" opacity="0.14" transform="rotate(-22 38 30)"/>`
    + `<circle cx="50" cy="50" r="50" fill="url(#${id}g)"/>`
    + `<circle cx="50" cy="50" r="50" fill="url(#${id}v)"/>`
    + `</g></svg>`;
}

import { isPortraitCode, portraitFile } from './portraits.js';
export { isPortraitCode };
const uriCache = new Map();
/** 3D 아바타 → data URI. <img> 하나로 그려서 DOM 노드를 최소화하고(목록 수천 개에서도 가볍게) 같은 코드는 캐시한다. */
export function avatarUri(code) {
  let u = uriCache.get(code);
  if (!u) { u = 'data:image/svg+xml;utf8,' + encodeURIComponent(avatarSvg(isPortraitCode(code) ? DEFAULT_CODE : code)); if (uriCache.size > 500) uriCache.clear(); uriCache.set(code, u); }
  return u;
}

// ── v3.12.0: 인물 아바타는 assets/avatars/{코드}.webp(없으면 jpg|png) 이미지를 쓴다. 파일이 없으면 기본 아바타를 보여 준다. ──
// 코드는 isPortraitCode 로 검증된 값만 들어오므로 경로 조작 위험이 없다. 없는 파일은 세션 동안 기억해 다시 요청하지 않는다.
export const PORTRAIT_IMG_EXT = ['webp', 'jpg', 'png'];
const portraitMiss = new Map(); // code → 이미 실패한 확장자 개수
function setPortraitImg(img, code) {
  const tried = portraitMiss.get(code) ?? 0;
  if (tried >= PORTRAIT_IMG_EXT.length) { img.src = avatarUri(code); return; }
  img.loading = 'lazy';
  img.onerror = () => { portraitMiss.set(code, (portraitMiss.get(code) ?? 0) + 1); img.onerror = null; setPortraitImg(img, code); };
  img.src = `assets/avatars/${portraitFile(code)}.${PORTRAIT_IMG_EXT[tried]}`;
}

// ── 사진 아바타: 프로필 e 가 'p'+7자 이면 photos/{uid} 의 사진을 가져와 그린다(메모리 캐시, 동시 요청 합침) ──
let photoLoader = null;
export function setPhotoLoader(fn) { photoLoader = fn; }
const photoCache = new Map(); // `${uid}|${code}` → data URI 또는 '' (없음)
const photoPending = new Map();
const PHOTO_OK = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
function loadPhoto(uid, code) {
  const key = `${uid}|${code}`;
  if (photoCache.has(key)) return Promise.resolve(photoCache.get(key));
  if (!photoLoader) return Promise.resolve('');
  if (!photoPending.has(key)) {
    photoPending.set(key, photoLoader(uid).then((d) => (typeof d === 'string' && PHOTO_OK.test(d) ? d : '')).catch(() => '').then((d) => {
      photoPending.delete(key);
      if (photoCache.size > 300) photoCache.clear();
      photoCache.set(key, d);
      return d;
    }));
  }
  return photoPending.get(key);
}
export function primePhoto(uid, code, uri) { photoCache.set(`${uid}|${code}`, uri); }
const DEFAULT_CODE = 'a000000';

/** 요소 안을 아바타로 채운다(3D 코드 → <img>, 사진 코드 → 사진 <img>, 그 외 → 이모지 텍스트). 같은 값이면 다시 그리지 않는다.
 *  uid 는 사진 코드일 때만 필요하다(없으면 기본 아바타). */
export function setAvatar(el, code, uid) {
  const v = code || '🙂';
  const key = isPhotoCode(v) ? `${uid || ''}|${v}` : v;
  if (el.dataset.av === key) return;
  el.dataset.av = key;
  if (isPhotoCode(v)) {
    el.classList.add('avatar-3d', 'avatar-photo');
    const img = document.createElement('img');
    img.alt = ''; img.decoding = 'async'; img.draggable = false;
    img.src = avatarUri(DEFAULT_CODE); // 로딩 중/실패 시 기본 아바타
    el.replaceChildren(img);
    if (uid) loadPhoto(uid, v).then((d) => { if (d && el.dataset.av === key) img.src = d; });
    return;
  }
  el.classList.remove('avatar-photo', 'avatar-portrait');
  if (isAvatarCode(v) || isPortraitCode(v)) { // 검증된 코드(3D 7자 / 인물 3자)로만 우리가 생성한 SVG 를 만든다(사용자 입력 문자열은 그대로 쓰지 않음)
    el.classList.add('avatar-3d');
    el.classList.toggle('avatar-portrait', isPortraitCode(v));
    const img = document.createElement('img');
    img.alt = ''; img.decoding = 'async'; img.draggable = false;
    if (isPortraitCode(v)) setPortraitImg(img, v); else img.src = avatarUri(v);
    el.replaceChildren(img);
  } else { el.classList.remove('avatar-3d'); el.textContent = v; }
}

/** 업로드 직후 미리보기처럼 data URI 를 직접 그릴 때 */
export function setAvatarPhotoUri(el, uri) {
  el.dataset.av = 'photo-direct';
  el.classList.add('avatar-3d', 'avatar-photo');
  const img = document.createElement('img');
  img.alt = ''; img.src = uri; img.draggable = false;
  el.replaceChildren(img);
}

export function avatarEl(code, cls = 'avatar', uid) {
  const el = document.createElement('span');
  el.className = cls; el.setAttribute('aria-hidden', 'true');
  setAvatar(el, code, uid);
  return el;
}
