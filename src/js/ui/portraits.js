// 프리셋 인물 아바타(남성 20 · 여성 20). 코드: 'm01'..'m20' / 'f01'..'f20' (3자 → 프로필 e 필드 한도 8자 이내, 규칙 변경 없음).
// 모두 코드로 그린 오리지널 일러스트 SVG(외부 이미지/저작물 없음). 피부색·머리색 등 세부 옵션은 없고 완성된 얼굴 목록에서 고른다.
const SK = ['#f8dcc8', '#f1c6a2', '#e2a97c', '#c68b5d', '#a76c44', '#7b4b2d', '#4f301e'];
const EYE = ['#3b2a1a', '#2f6f9f', '#2e7d4f', '#6b4423', '#55687a'];

// [피부, 머리모양, 머리색, 배경[위,아래], 옷종류, 옷색, 수염, 안경, 귀걸이]
const M = [
  [2, 'crop', '#3a2a1e', ['#f59e0b', '#7c2d12'], 'blazer', '#3b2f2a', 'full', '', 0],
  [1, 'side', '#1d1b22', ['#38bdf8', '#1e3a8a'], 'shirt', '#e5e7eb', '', 'round', 0],
  [0, 'quiff', '#141418', ['#fb7185', '#be123c'], 'jacket', '#3b82f6', '', '', 0],
  [5, 'curly', '#151515', ['#a3e635', '#3f6212'], 'tee', '#f97316', 'stubble', '', 0],
  [3, 'buzz', '#2a1a10', ['#94a3b8', '#1e293b'], 'hoodie', '#475569', 'goatee', '', 0],
  [2, 'long', '#6b4423', ['#f472b6', '#6d28d9'], 'shirt', '#111827', 'full', '', 0],
  [4, 'bald', '', ['#22d3ee', '#0e7490'], 'turtle', '#1f2937', 'stubble', 'shade', 0],
  [1, 'slick', '#c9a24a', ['#fbbf24', '#b45309'], 'blazer', '#1f2937', '', '', 0],
  [2, 'bun', '#4a2c17', ['#34d399', '#065f46'], 'tee', '#fef3c7', 'full', '', 0],
  [0, 'messy', '#b8452c', ['#c084fc', '#4c1d95'], 'hoodie', '#ec4899', '', '', 0],
  [6, 'crop', '#0b0b0b', ['#fde68a', '#d97706'], 'shirt', '#2563eb', '', '', 0],
  [1, 'side', '#9ca3af', ['#60a5fa', '#1e40af'], 'blazer', '#0f172a', 'mustache', '', 0],
  [3, 'quiff', '#2f7d9b', ['#f0abfc', '#a21caf'], 'jacket', '#111827', '', '', 1],
  [4, 'curly', '#1d1b22', ['#fda4af', '#9f1239'], 'shirt', '#fde047', 'goatee', 'round', 0],
  [2, 'long', '#1d1b22', ['#2dd4bf', '#134e4a'], 'tee', '#ef4444', 'stubble', '', 0],
  [0, 'buzz', '#8a5a2b', ['#fb923c', '#7c2d12'], 'hoodie', '#0ea5e9', '', '', 0],
  [5, 'slick', '#0b0b0b', ['#818cf8', '#312e81'], 'blazer', '#7f1d1d', 'full', '', 0],
  [2, 'messy', '#3a2a1e', ['#4ade80', '#14532d'], 'tee', '#1d4ed8', '', 'round', 0],
  [1, 'bun', '#d9ad45', ['#f87171', '#7f1d1d'], 'turtle', '#e5e7eb', 'stubble', '', 1],
  [3, 'side', '#2a1a10', ['#a78bfa', '#5b21b6'], 'shirt', '#f8fafc', 'mustache', 'shade', 0],
];
const F = [
  [1, 'long', '#1d1b22', ['#f472b6', '#9d174d'], 'top', '#111827', '#be123c', '', 0],
  [0, 'bob', '#5b3fa0', ['#67e8f9', '#155e75'], 'jacket', '#f9fafb', '#e11d74', '', 0],
  [3, 'wavy', '#4a2c17', ['#fbbf24', '#b45309'], 'top', '#7c3aed', '#9f1239', '', 1],
  [5, 'curly', '#151515', ['#a3e635', '#365314'], 'top', '#f97316', '#b91c1c', '', 0],
  [2, 'pony', '#8a5a2b', ['#38bdf8', '#1e3a8a'], 'hoodie', '#ec4899', '#db2777', '', 0],
  [1, 'pixie', '#d9ad45', ['#fb7185', '#881337'], 'jacket', '#111827', '#be123c', '', 0],
  [2, 'bun', '#1d1b22', ['#34d399', '#064e3b'], 'top', '#fef3c7', '#c2410c', 'round', 0],
  [0, 'braid', '#b8452c', ['#c084fc', '#581c87'], 'tee', '#22c55e', '#e11d48', '', 0],
  [1, 'fringe', '#2a1a10', ['#fde68a', '#b45309'], 'turtle', '#e11d48', '#9f1239', '', 0],
  [6, 'puff', '#0b0b0b', ['#fdba74', '#9a3412'], 'top', '#14b8a6', '#be123c', '', 1],
  [4, 'long', '#1d1b22', ['#93c5fd', '#1e3a8a'], 'jacket', '#f8fafc', '#b91c1c', '', 0],
  [2, 'bob', '#2f7d9b', ['#f0abfc', '#86198f'], 'hoodie', '#0f172a', '#e11d74', '', 0],
  [1, 'wavy', '#8a8b96', ['#a5b4fc', '#3730a3'], 'top', '#111827', '#9f1239', '', 0],
  [3, 'curly', '#4a2c17', ['#fca5a5', '#991b1b'], 'tee', '#fde047', '#be123c', 'shade', 0],
  [0, 'pony', '#1d1b22', ['#5eead4', '#115e59'], 'jacket', '#ef4444', '#e11d48', '', 0],
  [5, 'pixie', '#151515', ['#fcd34d', '#92400e'], 'turtle', '#6d28d9', '#9f1239', '', 0],
  [1, 'bun', '#6b4423', ['#f9a8d4', '#be185d'], 'top', '#f1f5f9', '#be123c', '', 1],
  [2, 'braid', '#d9ad45', ['#86efac', '#166534'], 'hoodie', '#3b82f6', '#c2410c', '', 0],
  [0, 'fringe', '#5b3fa0', ['#7dd3fc', '#075985'], 'top', '#111827', '#a21caf', '', 0],
  [3, 'long', '#b8452c', ['#fdba74', '#c2410c'], 'jacket', '#064e3b', '#be123c', '', 0],
];

export const PORTRAIT_COUNT = 20;
export const PORTRAIT_CODES = { m: M.map((_, i) => `m${String(i + 1).padStart(2, '0')}`), f: F.map((_, i) => `f${String(i + 1).padStart(2, '0')}`) };
export function isPortraitCode(c) { return typeof c === 'string' && /^[mf](0[1-9]|1[0-9]|20)$/.test(c); }
export function portraitGender(c) { return isPortraitCode(c) ? c[0] : ''; }
export function randomPortraitCode(gd, rnd = Math.random) {
  const g = gd === 'f' || gd === 'm' ? gd : rnd() < 0.5 ? 'm' : 'f';
  return PORTRAIT_CODES[g][Math.floor(rnd() * PORTRAIT_COUNT)];
}

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (a) => '#' + a.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const x = hex(a), y = hex(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };
const light = (c, t = 0.3) => mix(c, '#ffffff', t);
const dark = (c, t = 0.3) => mix(c, '#000000', t);

// 머리모양: [뒤(몸 뒤에 깔림), 앞(얼굴 위)]. {H} = 머리색 그라데이션 url
const HAIR = {
  crop: ['', '<path d="M29 43C26 23 40 15 50 15S74 23 71 43C67 33 60 28 50 28S33 33 29 43Z" fill="{H}"/>'],
  side: ['', '<path d="M28 45C23 22 42 12 56 15C70 18 77 30 72 45C70 35 63 27 47 28C38 29 31 36 28 45Z" fill="{H}"/><path d="M46 28C50 24 56 22 62 22" stroke="#fff" stroke-opacity=".25" stroke-width="1.6" fill="none"/>'],
  quiff: ['', '<path d="M28 44C20 22 34 7 53 8C70 9 80 24 72 44C70 31 62 22 50 22C38 22 31 31 28 44Z" fill="{H}"/>'],
  curly: ['<g fill="{H}"><circle cx="28" cy="40" r="9"/><circle cx="72" cy="40" r="9"/><circle cx="34" cy="26" r="10"/><circle cx="50" cy="20" r="11"/><circle cx="66" cy="26" r="10"/></g>', '<g fill="{H}"><circle cx="36" cy="28" r="6"/><circle cx="46" cy="25" r="6"/><circle cx="56" cy="25" r="6"/><circle cx="65" cy="29" r="6"/><circle cx="31" cy="37" r="4.5"/><circle cx="69" cy="37" r="4.5"/></g>'],
  buzz: ['', '<path d="M30 41C31 28 41 23 50 23S69 28 70 41C65 34 58 31 50 31S35 34 30 41Z" fill="{H}" opacity=".9"/>'],
  long: ['<path d="M25 46C21 18 38 10 50 10S79 18 75 46L79 88C69 94 62 86 60 76L40 76C38 86 31 94 21 88Z" fill="{H}"/>', '<path d="M28 45C24 24 40 15 52 16C68 17 76 30 72 45C69 35 62 28 48 29C37 30 31 36 28 45Z" fill="{H}"/>'],
  bald: ['', '<ellipse cx="42" cy="28" rx="9" ry="4" fill="#fff" opacity=".16" transform="rotate(-20 42 28)"/>'],
  slick: ['', '<path d="M29 41C27 23 40 14 50 14S73 23 71 41C66 29 58 23 50 23S34 29 29 41Z" fill="{H}"/><path d="M38 20C46 16 56 16 64 21" stroke="#fff" stroke-opacity=".3" stroke-width="1.8" fill="none"/>'],
  bun: ['<circle cx="50" cy="11" r="9.5" fill="{H}"/>', '<path d="M29 43C27 24 40 17 50 17S73 24 71 43C66 33 59 29 50 29S34 33 29 43Z" fill="{H}"/>'],
  messy: ['', '<path d="M27 46L25 30L33 33L33 20L41 26L46 13L52 24L60 14L62 26L70 21L68 33L76 32L73 46C69 34 61 28 50 28S33 34 27 46Z" fill="{H}"/>'],
  bob: ['<path d="M26 47C22 21 38 11 50 11S78 21 74 47L75 66C67 70 62 63 60 56L40 56C38 63 33 70 25 66Z" fill="{H}"/>', '<path d="M27 46C26 25 40 16 50 16S74 25 73 46C68 35 60 28 50 28S32 35 27 46Z" fill="{H}"/>'],
  wavy: ['<path d="M25 48C20 20 38 10 50 10S80 20 75 48C80 62 74 72 78 88C70 86 66 78 62 70L38 70C34 78 30 86 22 88C26 72 20 62 25 48Z" fill="{H}"/>', '<path d="M28 45C24 24 40 15 52 16C68 17 76 30 72 45C69 36 62 29 50 29C39 29 32 36 28 45Z" fill="{H}"/>'],
  pony: ['<path d="M68 22C86 20 90 44 82 62C80 52 76 46 70 42Z" fill="{H}"/>', '<path d="M29 43C26 22 40 14 50 14S74 22 71 43C66 33 59 28 50 28S34 33 29 43Z" fill="{H}"/>'],
  pixie: ['', '<path d="M27 46C24 24 38 14 52 14C68 14 77 26 73 44C70 34 64 26 52 27C44 26 36 30 34 38L30 46Z" fill="{H}"/>'],
  braid: ['<path d="M26 46C22 22 38 12 50 12S78 22 74 46L72 60C68 62 64 56 62 50L38 50C36 56 32 62 28 60Z" fill="{H}"/><path d="M30 58C26 66 30 74 26 82C32 80 36 72 34 62Z" fill="{H}"/>', '<path d="M28 44C25 25 40 16 52 17C67 18 75 30 72 44C69 35 62 29 49 29C38 30 32 35 28 44Z" fill="{H}"/>'],
  fringe: ['<path d="M25 47C21 19 38 10 50 10S79 19 75 47L77 82C69 88 63 80 61 72L39 72C37 80 31 88 23 82Z" fill="{H}"/>', '<path d="M26 46C25 24 40 15 50 15S75 24 74 46L72 36C60 33 40 33 28 36Z" fill="{H}"/>'],
  puff: ['<g fill="{H}"><circle cx="30" cy="24" r="12"/><circle cx="70" cy="24" r="12"/><circle cx="50" cy="17" r="13"/></g>', '<path d="M29 42C28 26 40 19 50 19S72 26 71 42C66 33 59 29 50 29S34 33 29 42Z" fill="{H}"/>'],
};

let seq = 0;
export function portraitSvg(code) {
  if (!isPortraitCode(code)) return '';
  const female = code[0] === 'f';
  const idx = Number(code.slice(1)) - 1;
  const p = (female ? F : M)[idx];
  const id = `pt${++seq}`;
  const skin = SK[p[0]], style = p[1], hairC = p[2] || '#000', [bgA, bgB] = p[3], fitKind = p[4], fit = p[5];
  const beard = female ? '' : p[6], lip = female ? p[6] : '#a8505a', glasses = female ? p[7] : p[7], earring = p[8];
  const eye = EYE[idx % EYE.length];
  const u = (n) => `url(#${id}${n})`;
  const [hb, hf] = HAIR[style] ?? ['', ''];
  const H = u('h');
  const defs = [
    `<clipPath id="${id}c"><rect width="100" height="100" rx="14"/></clipPath>`,
    `<linearGradient id="${id}b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${bgA}"/><stop offset="1" stop-color="${bgB}"/></linearGradient>`,
    `<radialGradient id="${id}l" cx="30%" cy="20%" r="75%"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>`,
    `<radialGradient id="${id}s" cx="38%" cy="30%" r="78%"><stop offset="0" stop-color="${light(skin, 0.3)}"/><stop offset=".6" stop-color="${skin}"/><stop offset="1" stop-color="${dark(skin, 0.26)}"/></radialGradient>`,
    `<linearGradient id="${id}h" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="${light(hairC, 0.28)}"/><stop offset=".5" stop-color="${hairC}"/><stop offset="1" stop-color="${dark(hairC, 0.4)}"/></linearGradient>`,
    `<linearGradient id="${id}o" x1="0" y1="0" x2=".4" y2="1"><stop offset="0" stop-color="${light(fit, 0.25)}"/><stop offset="1" stop-color="${dark(fit, 0.35)}"/></linearGradient>`,
    `<radialGradient id="${id}e" cx="50%" cy="40%" r="60%"><stop offset="0" stop-color="${light(eye, 0.35)}"/><stop offset="1" stop-color="${dark(eye, 0.2)}"/></radialGradient>`,
    `<radialGradient id="${id}k" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#e8657a" stop-opacity="${female ? 0.42 : 0.22}"/><stop offset="1" stop-color="#e8657a" stop-opacity="0"/></radialGradient>`,
    `<radialGradient id="${id}v" cx="50%" cy="45%" r="62%"><stop offset=".62" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".32"/></radialGradient>`,
  ].join('');
  const fill = (s) => s.replaceAll('{H}', H);

  const face = female
    ? 'M31 40C31 24 69 24 69 40L69 52C69 65 59 73 50 73C41 73 31 65 31 52Z'
    : 'M30 40C30 23 70 23 70 40L70 52C70 66 60 73 50 73C40 73 30 66 30 52Z';
  // 옷 (어깨는 공통, 종류별 디테일)
  const body = `<path d="M10 104C10 80 28 70 50 70S90 80 90 104Z" fill="${u('o')}"/>`;
  const outfit = {
    tee: `<path d="M40 70C44 78 56 78 60 70L56 68C53 72 47 72 44 68Z" fill="${dark(fit, 0.35)}"/>`,
    shirt: `<path d="M38 70L50 86L62 70L57 68C54 72 46 72 43 68Z" fill="#f8fafc"/><path d="M38 70L45 76L42 86ZM62 70L55 76L58 86Z" fill="${light(fit, 0.5)}" opacity=".6"/>`,
    hoodie: `<path d="M34 72C40 82 60 82 66 72L62 68C56 74 44 74 38 68Z" fill="${dark(fit, 0.25)}"/><path d="M45 80V92M55 80V92" stroke="#fff" stroke-opacity=".7" stroke-width="1.6" stroke-linecap="round"/>`,
    blazer: `<path d="M38 70L50 90L62 70L57 68C54 72 46 72 43 68Z" fill="#f8fafc"/><path d="M30 76L46 92L40 98L26 84ZM70 76L54 92L60 98L74 84Z" fill="${dark(fit, 0.25)}"/>`,
    jacket: `<path d="M50 70V104" stroke="${dark(fit, 0.4)}" stroke-width="1.6"/><path d="M36 70L50 84L64 70L58 68C54 73 46 73 42 68Z" fill="${light(fit, 0.45)}" opacity=".85"/>`,
    turtle: `<path d="M38 62C38 74 62 74 62 62L62 70C58 76 42 76 38 70Z" fill="${light(fit, 0.15)}"/>`,
    top: `<path d="M38 70C42 82 58 82 62 70L57 68C54 73 46 73 43 68Z" fill="${dark(skin, 0.12)}"/>`,
  }[fitKind] ?? '';
  const neck = `<path d="M42 60V72C46 77 54 77 58 72V60Z" fill="${dark(skin, 0.22)}"/>`;

  const ears = `<ellipse cx="30" cy="48" rx="3.4" ry="5" fill="${dark(skin, 0.1)}"/><ellipse cx="70" cy="48" rx="3.4" ry="5" fill="${dark(skin, 0.18)}"/>`;
  const ring = earring ? `<circle cx="29.5" cy="55" r="2" fill="none" stroke="#fbbf24" stroke-width="1.2"/><circle cx="70.5" cy="55" r="2" fill="none" stroke="#fbbf24" stroke-width="1.2"/>` : '';

  const browC = style === 'bald' ? dark(skin, 0.5) : dark(hairC === '#000' ? '#333' : hairC, 0.15);
  const brows = female
    ? `<path d="M36 40Q41.5 37 46.5 39.6M53.5 39.6Q58.5 37 64 40" stroke="${browC}" stroke-width="1.7" stroke-linecap="round" fill="none"/>`
    : `<path d="M35.5 40.4Q41.5 37.6 47 40M53 40Q58.5 37.6 64.5 40.4" stroke="${browC}" stroke-width="2.4" stroke-linecap="round" fill="none"/>`;
  const oneEye = (cx) => `<g><ellipse cx="${cx}" cy="47" rx="4.2" ry="2.8" fill="#fff"/><circle cx="${cx}" cy="47" r="2.5" fill="${u('e')}"/><circle cx="${cx}" cy="47" r="1.1" fill="#0b0b10"/><circle cx="${cx + 0.9}" cy="46" r=".8" fill="#fff"/><path d="M${cx - 4.4} 46.6Q${cx} 43.6 ${cx + 4.4} 46.6" stroke="#1b1b24" stroke-width="${female ? 1.5 : 1.2}" fill="none" stroke-linecap="round"/>${female ? `<path d="M${cx - 4.4} 46.6l-1.4-1.2M${cx + 4.4} 46.6l1.4-1.2" stroke="#1b1b24" stroke-width="1" stroke-linecap="round"/>` : ''}</g>`;
  const eyes = glasses === 'shade' ? '' : oneEye(41.5) + oneEye(58.5);
  const nose = `<path d="M50 48.5Q53 54 50.4 55.4Q48.4 55.8 47.6 54.8" stroke="${dark(skin, 0.35)}" stroke-width="1.2" stroke-linecap="round" fill="none" opacity=".65"/>`;
  const smile = (idx % 3 === 0)
    ? `<path d="M43 59.5Q50 66 57 59.5Z" fill="#7a2a34"/><path d="M44.6 60.4Q50 62.4 55.4 60.4" stroke="#fff" stroke-opacity=".9" stroke-width="1.5" fill="none"/><path d="M43 59.5Q50 61.5 57 59.5" stroke="${lip}" stroke-width="1.6" fill="none" stroke-linecap="round"/>`
    : `<path d="M43.5 59.2Q50 64 56.5 59.2Q50 61 43.5 59.2Z" fill="${lip}"/><path d="M43.5 59.2Q50 64 56.5 59.2" stroke="${dark(lip, 0.2)}" stroke-width="1.2" fill="none" stroke-linecap="round"/>`;
  const beardSvg = {
    full: `<path d="M30 50C30 68 40 76 50 76S70 68 70 50C67 59 60 62 50 62S33 59 30 50Z" fill="${H}"/><path d="M44 60Q50 57 56 60Q50 62.6 44 60Z" fill="${dark(skin, 0.1)}" opacity=".0"/>`,
    stubble: `<path d="M30 52C30 68 40 75 50 75S70 68 70 52C66 61 60 63 50 63S34 61 30 52Z" fill="${hairC}" opacity=".3"/>`,
    goatee: `<path d="M44 62C46 70 54 70 56 62C53 64 47 64 44 62Z" fill="${H}"/>`,
    mustache: `<path d="M41 57.5C45 54.5 48.6 56 50 57C51.4 56 55 54.5 59 57.5C55 60 51 58.5 50 58.5C49 58.5 45 60 41 57.5Z" fill="${H}"/>`,
  }[beard] ?? '';
  const glassSvg = glasses === 'round'
    ? `<g fill="rgba(255,255,255,.14)" stroke="#262631" stroke-width="1.7"><circle cx="41.5" cy="47" r="7"/><circle cx="58.5" cy="47" r="7"/><path d="M48.5 46.5Q50 45 51.5 46.5" fill="none"/></g>`
    : glasses === 'shade'
      ? `<g><rect x="33" y="42.5" width="15" height="9.5" rx="4.2" fill="#14141c"/><rect x="52" y="42.5" width="15" height="9.5" rx="4.2" fill="#14141c"/><path d="M48 46.5h4" stroke="#14141c" stroke-width="2"/><path d="M35.5 44.8h5M54.5 44.8h5" stroke="#fff" stroke-opacity=".45" stroke-width="1.6" stroke-linecap="round"/></g>`
      : '';
  const shadow = `<ellipse cx="50" cy="63" rx="15" ry="4" fill="#000" opacity=".08"/>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true" focusable="false"><defs>${defs}</defs>`
    + `<g clip-path="url(#${id}c)">`
    + `<rect width="100" height="100" fill="${u('b')}"/><rect width="100" height="100" fill="${u('l')}"/>`
    + `<circle cx="50" cy="48" r="38" fill="#fff" opacity=".08"/>`
    + fill(hb) + body + outfit + neck + ears
    + `<path d="${face}" fill="${u('s')}"/>` + shadow
    + `<ellipse cx="35.5" cy="56" rx="5.4" ry="3.4" fill="${u('k')}"/><ellipse cx="64.5" cy="56" rx="5.4" ry="3.4" fill="${u('k')}"/>`
    + ring + brows + eyes + nose + smile + fill(beardSvg) + fill(hf) + glassSvg
    + `<path d="M34 34C40 26 52 24 62 28" stroke="#fff" stroke-opacity=".22" stroke-width="3" stroke-linecap="round" fill="none"/>`
    + `<rect width="100" height="100" fill="${u('v')}"/>`
    + `</g></svg>`;
}
