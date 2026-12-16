// 계급 왕관(v6.11.0): 계급마다 모양·재질이 다른 인라인 SVG. 외부 이미지 없이 그린다.
//  하인 = 천 모자 · 서민 = 나무 머리띠 · 기사 = 은 관(파란 보석) · 귀족 = 금관(진주·루비) · 왕족 = 큰 금관(십자·세 보석·빛)
const NS = 'http://www.w3.org/2000/svg';
const P = {
  0: '<path d="M10 28c0-10 6-17 14-17s14 7 14 17z" fill="#8a7f72"/><path d="M8 28h32v4H8z" fill="#6c6358"/><circle cx="24" cy="10" r="2.4" fill="#b8ad9e"/>',
  1: '<path d="M8 30h32v-5H8z" fill="#9a6b3a"/><path d="M8 25h32v-2H8z" fill="#c28c52"/><path d="M13 23c0-4 2-6 3-8 1 2 3 4 3 8zm16 0c0-4 2-6 3-8 1 2 3 4 3 8z" fill="#5f9a4a"/><path d="M21 23c0-5 1-8 3-11 2 3 3 6 3 11z" fill="#79b85f"/>',
  2: '<path d="M7 30V14l8 7 9-12 9 12 8-7v16z" fill="#c9d1dc"/><path d="M7 30h34v4H7z" fill="#8c97a6"/><path d="M7 14l8 7 9-12" fill="none" stroke="#eef2f7" stroke-width="1.4"/><circle cx="24" cy="25" r="3" fill="#3b82f6"/><circle cx="14" cy="26" r="1.6" fill="#93c5fd"/><circle cx="34" cy="26" r="1.6" fill="#93c5fd"/>',
  3: '<path d="M6 30V12l7 8 6-11 5 9 5-9 6 11 7-8v18z" fill="#f2c14e"/><path d="M6 30h36v4H6z" fill="#c9962a"/><circle cx="6" cy="11" r="2.2" fill="#fff4d6"/><circle cx="19" cy="8" r="2.2" fill="#fff4d6"/><circle cx="29" cy="8" r="2.2" fill="#fff4d6"/><circle cx="42" cy="11" r="2.2" fill="#fff4d6"/><circle cx="24" cy="6" r="2.4" fill="#fff4d6"/><circle cx="24" cy="25" r="3.2" fill="#e11d48"/><circle cx="14" cy="26" r="1.8" fill="#fb7185"/><circle cx="34" cy="26" r="1.8" fill="#fb7185"/>',
  4: '<g filter="url(#cr-glow)"><path d="M5 31V13l8 9 5-12 6 8 6-8 5 12 8-9v18z" fill="#ffd45a"/><path d="M5 31h38v4H5z" fill="#d9a12a"/><path d="M13 22c4-9 18-9 22 0" fill="none" stroke="#ffe9a0" stroke-width="2"/><rect x="22.6" y="2" width="2.8" height="8" rx="1" fill="#fff1b8"/><rect x="20" y="4.6" width="8" height="2.6" rx="1" fill="#fff1b8"/><circle cx="24" cy="26" r="3.6" fill="#e11d48"/><circle cx="14" cy="27" r="2.3" fill="#2563eb"/><circle cx="34" cy="27" r="2.3" fill="#16a34a"/><circle cx="5" cy="12" r="2" fill="#fff4d6"/><circle cx="43" cy="12" r="2" fill="#fff4d6"/></g><defs><filter id="cr-glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>',
};
/** lv 0~4 → <span class="crown crown-N"> (장식용: 계급 이름은 옆 글자가 말해 준다) */
export function crownEl(lv = 0, { size = 36 } = {}) {
  const l = Math.max(0, Math.min(4, Number(lv) || 0));
  const span = document.createElement('span'); span.className = `crown crown-${l}`; span.setAttribute('aria-hidden', 'true'); span.style.setProperty('--crown', `${size}px`);
  span.innerHTML = `<svg xmlns="${NS}" viewBox="0 0 48 36" width="${size}" height="${Math.round(size * 0.75)}" focusable="false">${P[l]}</svg>`;
  return span;
}

// ── 계급 '아이콘'(작은 원형 메달): 상단 프로필 칩·관리자 화면처럼 좁은 곳에서 한눈에 구분한다 ──
//  하인 = 모자 쓴 하인 얼굴 · 서민 = 밀짚모자 농부 얼굴 · 기사 = 황금 검(파란 방패 바탕) · 귀족 = 보라 바탕 보석 관 · 왕족 = 금빛 큰 왕관(빛)
const FACE = (skin, cheek) => `<circle cx="16" cy="18" r="8" fill="${skin}"/><circle cx="12.8" cy="17.5" r="1.1" fill="#2b2118"/><circle cx="19.2" cy="17.5" r="1.1" fill="#2b2118"/><path d="M13 21.2c1.8 1.5 4.2 1.5 6 0" fill="none" stroke="#7a4a2a" stroke-width="1.1" stroke-linecap="round"/><circle cx="11.3" cy="20" r="1.3" fill="${cheek}" opacity=".55"/><circle cx="20.7" cy="20" r="1.3" fill="${cheek}" opacity=".55"/>`;
const ICONS = {
  0: { ring: '#8a7f72', bg: '#3b3630', art: `${FACE('#e8c9a5', '#e58f7a')}<path d="M8.5 15.5c0-5 3-8 7.5-8s7.5 3 7.5 8z" fill="#8a7f72"/><rect x="7.6" y="14.6" width="16.8" height="2.2" rx="1" fill="#6c6358"/><circle cx="16" cy="7.4" r="1.4" fill="#b8ad9e"/>` },
  1: { ring: '#b9823f', bg: '#3a2c1c', art: `${FACE('#e8c9a5', '#e58f7a')}<ellipse cx="16" cy="13.2" rx="11" ry="2.6" fill="#e4c46a"/><path d="M10.3 13c0-4.6 2.2-6.6 5.7-6.6s5.7 2 5.7 6.6z" fill="#f0d27e"/><rect x="10.3" y="10.6" width="11.4" height="1.6" fill="#b9823f"/>` },
  2: { ring: '#4d8ff0', bg: '#16264a', art: '<path d="M16 3.5l9 3v8.6c0 6-4.2 10-9 12.4-4.8-2.400-9-6.400-9-12.400V6.500z" fill="#244a94" stroke="#7fb0ff" stroke-width="1"/><path d="M16 6v17" stroke="#102349" stroke-width=".6"/><g transform="rotate(38 16 15)"><rect x="15.1" y="4.500" width="1.800" height="14" rx=".8" fill="#ffe28a" stroke="#c9962a" stroke-width=".5"/><path d="M15.100 4.500L16 2.200l.9 2.300z" fill="#fff4c4"/><rect x="12.200" y="17.800" width="7.600" height="1.800" rx=".9" fill="#f2c14e" stroke="#a8791c" stroke-width=".5"/><rect x="15.200" y="19.600" width="1.600" height="4.200" rx=".6" fill="#8a5a2b"/><circle cx="16" cy="25" r="1.300" fill="#f2c14e"/></g>' },
  3: { ring: '#b27cf5', bg: '#2a1650', art: '<path d="M6.500 21V12l4.200 4.200L16 8.500l5.300 7.700L25.500 12v9z" fill="#e8d7ff" stroke="#b27cf5" stroke-width=".8" stroke-linejoin="round"/><rect x="6.500" y="21" width="19" height="3" rx="1" fill="#b27cf5"/><circle cx="16" cy="16.500" r="2.200" fill="#e11d48" stroke="#ffd0da" stroke-width=".6"/><circle cx="10.500" cy="18.500" r="1.100" fill="#fff"/><circle cx="21.500" cy="18.500" r="1.100" fill="#fff"/><circle cx="6.500" cy="11.500" r="1.200" fill="#fff"/><circle cx="25.500" cy="11.500" r="1.200" fill="#fff"/><circle cx="16" cy="7.800" r="1.200" fill="#fff"/>' },
  4: { ring: '#ffd45a', bg: '#4a3306', art: '<defs><radialGradient id="ri-g" cx="50%" cy="45%" r="60%"><stop offset="0" stop-color="#fff3b0"/><stop offset="1" stop-color="#e3a935"/></radialGradient></defs><path d="M5.500 23V9.500l5.500 6 5-9 5 9 5.500-6V23z" fill="url(#ri-g)" stroke="#a8791c" stroke-width=".7" stroke-linejoin="round"/><rect x="5.500" y="23" width="21" height="3.200" rx="1" fill="#d9a12a"/><rect x="15.200" y="1.800" width="1.600" height="5" rx=".5" fill="#fff1b8"/><rect x="13.600" y="3.200" width="4.800" height="1.500" rx=".5" fill="#fff1b8"/><circle cx="16" cy="19.500" r="2.200" fill="#e11d48"/><circle cx="10" cy="20" r="1.400" fill="#2563eb"/><circle cx="22" cy="20" r="1.400" fill="#16a34a"/>' },
};
/** lv 0~4 → 원형 메달 아이콘 <span class="rank-ico lv-N">. 스크린리더에는 보이지 않게 하고(옆 글자가 계급명을 말함) title 로 계급명을 줄 수 있다 */
export function rankIconEl(lv = 0, { size = 26, title = '' } = {}) {
  const l = Math.max(0, Math.min(4, Number(lv) || 0)); const c = ICONS[l];
  const span = document.createElement('span'); span.className = `rank-ico lv-${l}`; span.style.setProperty('--ri', `${size}px`);
  if (title) span.title = title; span.setAttribute('aria-hidden', 'true');
  span.innerHTML = `<svg xmlns="${NS}" viewBox="0 0 32 32" width="${size}" height="${size}" focusable="false"><circle cx="16" cy="16" r="15" fill="${c.bg}" stroke="${c.ring}" stroke-width="1.6"/>${c.art.replaceAll('id="ri-g"', `id="ri-g${size}"`).replaceAll('url(#ri-g)', `url(#ri-g${size})`)}</svg>`;
  return span;
}
