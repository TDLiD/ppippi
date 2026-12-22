// v6.1.0: 초대 링크 · QR. 링크에는 개인 정보(이름·uid)를 넣지 않는다 — 앱 주소 + ?from=invite 뿐이다(받은 사람에게 "초대로 왔다"는 환영 안내만 띄움).
/** v6.20.0: 장소·모임 이름표(영문 소문자·숫자·하이픈 24자). 개인 정보가 아니라 '어디서 뿌린 QR 인지'만 센다. */
export const cleanTag = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9-]/g, '').replace(/^-+|-+$/g, '').slice(0, 24);
export function inviteUrl(loc = (typeof location !== 'undefined' ? location : { origin: 'https://tdlid.github.io', pathname: '/ppippi/' }), tag = '') {
  const c = cleanTag(tag);
  return `${loc.origin}${loc.pathname}?from=invite${c ? `&c=${c}` : ''}`;
}
export function inviteTag(search = (typeof location !== 'undefined' ? location.search : '')) {
  try { return cleanTag(new URLSearchParams(search).get('c')); } catch { return ''; }
}
export function isInviteVisit(search = (typeof location !== 'undefined' ? location.search : '')) {
  try { return new URLSearchParams(search).get('from') === 'invite'; } catch { return false; }
}
/** QR 이미지(GIF data URI). 라이브러리는 필요할 때만 불러온다. */
export async function inviteQr(url, cell = 6) {
  const m = await import('../../../assets/vendor/qrcode/qrcode.js');
  const qr = m.default(0, 'M'); qr.addData(url); qr.make();
  return qr.createDataURL(cell, 3);
}
