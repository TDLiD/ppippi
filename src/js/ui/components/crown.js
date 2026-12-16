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
