// 계급 휘장(v6.11.2): 어깨 견장(검은 판 + 줄/별/왕관/월계관) 모양의 9단계 아이콘. 외부 이미지 없이 인라인 SVG 로 직접 그린다.
//  0 견습생 = 은색 가는 줄 · 1 사원 = 갈매기 1 · 2 주임 = 갈매기 2 · 3 대리 = 금별 1 · 4 과장 = 금별 2 · 5 차장 = 금별 3
//  6 부장 = 금관 · 7 이사 = 월계관 + 교차 지휘봉 · 8 마스터 = 월계관 + 교차 지휘봉 + 금관(금빛 광채)
const NS = 'http://www.w3.org/2000/svg';
const GOLD = '#f2c14e'; const GOLD_D = '#b9852a'; const SILVER = '#d5dbe6';
const pip = (cx, cy, k = 1) => `<g transform="translate(${cx} ${cy}) scale(${k})"><path d="M0-6.500L5.500 0 0 6.500-5.500 0z" fill="${GOLD}" stroke="${GOLD_D}" stroke-width=".7"/><circle r="2" fill="${GOLD_D}" opacity=".55"/><circle r="1" fill="#fff4cf"/></g>`;
const chev = (y) => `<path d="M9.500 ${y}L20 ${y - 7.500}L30.500 ${y}" fill="none" stroke="${SILVER}" stroke-width="3.200" stroke-linecap="round" stroke-linejoin="round"/>`;
const crown = (cx, cy, k = 1) => `<g transform="translate(${cx} ${cy}) scale(${k})"><path d="M-9 5V-4l4.500 4.500L0-7l4.500 7.500L9-4V5z" fill="${GOLD}" stroke="${GOLD_D}" stroke-width=".8" stroke-linejoin="round"/><rect x="-9.500" y="5" width="19" height="3.200" rx="1" fill="#d9a12a" stroke="${GOLD_D}" stroke-width=".6"/><circle cx="0" cy="1.500" r="1.800" fill="#e11d48"/><circle cx="-5.500" cy="2.500" r="1.100" fill="#2563eb"/><circle cx="5.500" cy="2.500" r="1.100" fill="#16a34a"/><circle cx="-9" cy="-4" r="1.200" fill="#fff4cf"/><circle cx="9" cy="-4" r="1.200" fill="#fff4cf"/><circle cx="0" cy="-7" r="1.300" fill="#fff4cf"/></g>`;
const wreath = (cx, cy, r) => {
  let s = '';
  for (let i = 0; i < 12; i++) for (const side of [-1, 1]) {
    const a = (Math.PI / 2) + side * (0.45 + i * 0.2); const x = cx + Math.cos(a) * r; const y = cy + Math.sin(a) * r;
    s += `<ellipse cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" rx="2.300" ry="1.100" transform="rotate(${((a * 180) / Math.PI + 90).toFixed(1)} ${x.toFixed(2)} ${y.toFixed(2)})" fill="${GOLD}" stroke="${GOLD_D}" stroke-width=".3"/>`;
  }
  return s;
};
const batons = (cx, cy, d) => `<g stroke-linecap="round"><path d="M${cx - d} ${cy - d}L${cx + d} ${cy + d}M${cx + d} ${cy - d}L${cx - d} ${cy + d}" stroke="${GOLD}" stroke-width="2.600"/><path d="M${cx - d} ${cy - d}l1.600 1.600M${cx + d} ${cy - d}l-1.600 1.600" stroke="#e11d48" stroke-width="2.800"/></g>`;
const ART = [
  `<rect x="13" y="38" width="14" height="2.200" rx="1" fill="${SILVER}"/>`,
  chev(40),
  chev(33) + chev(43),
  pip(20, 37),
  pip(20, 28, 0.9) + pip(20, 42, 0.9),
  pip(20, 24.500, 0.78) + pip(20, 36, 0.78) + pip(20, 47.500, 0.78),
  crown(20, 37, 1.150),
  wreath(20, 39, 11) + batons(20, 39, 7),
  wreath(20, 41, 10) + batons(20, 41, 6) + crown(20, 22, 0.75),
];
const board = (lv) => `<defs><linearGradient id="ep${lv}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a2d3a"/><stop offset="1" stop-color="#0f1016"/></linearGradient></defs><path d="M4 54V14L20 2l16 12v40z" fill="url(#ep${lv})" stroke="${lv >= 6 ? GOLD : '#5a5f73'}" stroke-width="1.400" stroke-linejoin="round"/><ellipse cx="20" cy="11" rx="3.600" ry="2.600" fill="#7c8296"/><ellipse cx="19.200" cy="10.200" rx="1.500" ry="1" fill="#d7dbea"/>${ART[lv]}`;
const build = (lv, size, cls, title) => {
  const l = Math.max(0, Math.min(8, Number(lv) || 0));
  const span = document.createElement('span'); span.className = `${cls} lv-${l}`; span.style.setProperty('--ri', `${size}px`);
  if (title) span.title = title; span.setAttribute('aria-hidden', 'true');
  span.innerHTML = `<svg xmlns="${NS}" viewBox="0 0 40 56" width="${Math.round((size * 40) / 56)}" height="${size}" focusable="false">${board(l)}</svg>`;
  return span;
};
/** 큰 휘장(출석 카드·계급표). 높이=size(px). 장식용이라 스크린리더에는 숨기고 계급 이름은 옆 글자가 말해 준다. */
export function crownEl(lv = 0, { size = 54 } = {}) { const e = build(lv, size, 'crown rank-ico', ''); e.classList.add(`crown-${Math.max(0, Math.min(8, Number(lv) || 0))}`); return e; }
/** 작은 휘장(상단 프로필 칩·관리자). 높이=size(px). */
export function rankIconEl(lv = 0, { size = 32, title = '' } = {}) { return build(lv, size, 'rank-ico', title); }
