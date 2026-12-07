// 프리셋 인물 아바타(v3.12.0 부터 실사풍 이미지만 사용). 코드: 'm01'.. / 'f01'.. (3자 → 프로필 e 필드 한도 8자 이내, 규칙 변경 없음).
// 이미지는 assets/avatars/{코드}.webp. 예전(v3.10 이하)에 저장된 번호가 지금 목록에 없으면 같은 성별의 이미지로 대신 보여 준다.
export const PORTRAIT_COUNTS = { m: 27, f: 29 }; // assets/avatars 에 넣은 이미지 수와 같아야 한다(tests 가 확인)
const pad = (n) => String(n).padStart(2, '0');
export const PORTRAIT_CODES = {
  m: Array.from({ length: PORTRAIT_COUNTS.m }, (_, i) => `m${pad(i + 1)}`),
  f: Array.from({ length: PORTRAIT_COUNTS.f }, (_, i) => `f${pad(i + 1)}`),
};
/** 형식이 맞는 인물 코드(m01~m99 / f01~f99)인지. 목록에 없는 번호도 true 이며 portraitFile 로 실제 이미지를 정한다. */
export function isPortraitCode(c) { return typeof c === 'string' && /^[mf](0[1-9]|[1-9][0-9])$/.test(c); }
export function portraitGender(c) { return isPortraitCode(c) ? c[0] : ''; }
/** 코드 → 실제로 있는 이미지 코드(없는 번호는 같은 성별 목록 안에서 돌려 맞춤) */
export function portraitFile(c) {
  if (!isPortraitCode(c)) return '';
  const list = PORTRAIT_CODES[c[0]];
  return list.includes(c) ? c : list[(Number(c.slice(1)) - 1) % list.length];
}
export function randomPortraitCode(gd, rnd = Math.random) {
  const g = gd === 'f' || gd === 'm' ? gd : rnd() < 0.5 ? 'm' : 'f';
  return PORTRAIT_CODES[g][Math.floor(rnd() * PORTRAIT_CODES[g].length)];
}
