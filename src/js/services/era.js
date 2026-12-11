// v6.2.0 "그 시절 나" 카드. 저장 형식 `r` = "78s|추억 한 줄" (연도 2자리 + 종류 s=학교 입학/w=직장 입사/a=군 입대 + '|' + 한 줄, 최대 40자).
// 원격 입력은 신뢰하지 않고 항상 parseR 을 거친다. 같은 시절 판정은 이 기기에서만 계산한다(서버 조회 없음).
export const ERA_KINDS = ['s', 'w', 'a'];
export const ERA_TEXT_MAX = 30;
export const ERA_YEARS = Array.from({ length: 61 }, (_, i) => 1950 + i); // 1950~2010

export function parseR(r) {
  if (typeof r !== 'string') return null;
  const m = /^(\d{2})([swa])\|([^|]*)$/.exec(r);
  if (!m) return null;
  return { yy: m[1], kind: m[2], text: m[3].replace(/[\r\n]+/g, ' ').trim().slice(0, ERA_TEXT_MAX) };
}
/** (연도 2자리, 종류, 한 줄) → 저장 문자열. 연도·종류가 없으면 '' */
export function cleanR(yy, kind, text = '') {
  if (yy === '' || yy == null) return '';
  const y = String(yy).padStart(2, '0');
  if (!/^\d{2}$/.test(y) || !ERA_KINDS.includes(kind)) return '';
  const tx = String(text ?? '').replace(/[|\r\n]+/g, ' ').trim().slice(0, ERA_TEXT_MAX);
  return `${y}${kind}|${tx}`;
}
const fullYear = (yy) => { const n = Number(yy); return n >= 40 ? 1900 + n : 2000 + n; };
/** 같은 종류이고 연도 차이가 1년 이내면 "같은 시절" */
export function sameEra(a, b) {
  const x = parseR(a), y = parseR(b);
  if (!x || !y || x.kind !== y.kind) return false;
  return Math.abs(fullYear(x.yy) - fullYear(y.yy)) <= 1;
}
