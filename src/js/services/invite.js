// v6.1.0: 초대 링크 · QR. 링크에는 개인 정보(이름·uid)를 넣지 않는다 — 앱 주소 + ?from=invite 뿐이다(받은 사람에게 "초대로 왔다"는 환영 안내만 띄움).
export function inviteUrl(loc = (typeof location !== 'undefined' ? location : { origin: 'https://tdlid.github.io', pathname: '/ppippi/' })) {
  return `${loc.origin}${loc.pathname}?from=invite`;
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
