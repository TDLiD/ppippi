// 메시지 안전 점검 (v4.0.0, 온디바이스·규칙 기반): 돈/인증번호 요구, 외부 메신저·링크로 유도 같은 흔한 사기·괴롭힘 패턴을 찾는다.
// 서버로 보내지 않는다. 완벽한 탐지가 아니라 '한 번 더 생각하게 하는' 안전망이다(오탐 가능 → 차단하지 않고 경고만).
const RULES = [
  { kind: 'money', re: /(송금|계좌\s*번호|입금|대출|투자\s*(하|수익|권유)|코인|비트코인|상품권|급전|빌려\s*줘|돈\s*(좀|을)\s*(빌|보내)|transfer\s+(me\s+)?(money|funds)|send\s+(me\s+)?money|bank\s+account|wire\s+transfer|gift\s*card|crypto|bitcoin|investment\s+opportunity|loan|pinjam(an)?\s+uang|kirim\s+uang|transfer\s+dulu|rekening|pulsa|送金|振込|口座番号|ギフトカード|投資|借金|转账|汇款|银行账号|礼品卡|投资)/i },
  // v5.7.0 인니어·한국어 사기 문구(로맨스 스캠·투자·온라인 도박·선불/통관비·계정 탈취)
  { kind: 'money', re: /(isi\s*pulsa|kirim\s*pulsa|top\s*-?up|saldo\s*(dana|ovo|gopay|shopeepay)|\b(dana|ovo|gopay|shopeepay|linkaja)\b.{0,20}(kirim|transfer|nomor)|transfer\s+ke\s+rekening|nomor\s+rekening|biaya\s+(admin|pajak|bea\s*cukai|pengiriman|ongkir)|bea\s*cukai|modal\s+usaha|investasi\s+(cepat|pasti|menguntungkan)|profit\s+(harian|pasti)|judi\s*online|slot\s*gacor|pinjol|pinjaman\s+online|butuh\s+uang|minta\s+uang|uang\s+darurat|kirimkan\s+hadiah|menang\s+undian|hadiah\s+(undian|gratis)|투자\s*(방|리딩|사이트)|수익\s*보장|원금\s*보장|통관\s*비|관세\s*(를|비)|배송비\s*(를|좀)|병원비|생활비\s*(좀|를)|보이스피싱|카지노|바카라|토토|파병|군인\s*인데|급하게\s*돈)/i },
  { kind: 'code', re: /(인증\s*번호|인증\s*코드|비밀\s*번호|otp|verification\s+code|one[-\s]?time\s+(code|password)|password|kode\s+(otp|verifikasi)|kata\s+sandi|パスワード|認証コード|验证码|密码)/i },
  { kind: 'code', re: /(kode\s*(rahasia|pin)|\bpin\s*(atm|anda|kamu)|\bcvv\b|otp\s+anda|비밀\s*코드|OTP\s*번호|카드\s*번호|주민\s*(등록)?\s*번호|신분증\s*(사진|보내))/i },
  { kind: 'link', re: /(https?:\/\/|www\.|bit\.ly|wa\.me|t\.me\/|카카오톡|카톡|오픈채팅|라인\s*아이디|텔레그램|telegram|whatsapp|왓츠앱|line\s*id|add\s+me\s+on|chat\s+(me\s+)?on|hubungi\s+(saya\s+)?di|LINE\s*ID|ライン|微信|wechat)/i },
  { kind: 'abuse', re: /(씨발|시발|병신|개새끼|꺼져|죽어|fuck\s+you|bitch|asshole|idiot|stupid\s+old|bangsat|anjing|goblok|死ね|くたばれ|傻逼|去死)/i },
];
/** 가장 위험한 종류 하나(money > code > link > abuse) 또는 ''. */
export function scan(text) {
  const s = String(text || '').slice(0, 500);
  for (const r of RULES) if (r.re.test(s)) return r.kind;
  return '';
}
/** 보낼 때 확인이 필요한 종류인가(괴롭힘 단어는 보내는 사람에게도 경고) */
export const needsSendConfirm = (kind) => kind === 'money' || kind === 'code' || kind === 'link' || kind === 'abuse';

/** 외부 링크가 필요한 수신 경고에서 링크는 열지 않는다(텍스트로만 표시) — 위험도 높은 순 정렬용 가중치 */
export const RISK_WEIGHT = { money: 3, code: 3, link: 1, abuse: 2, '': 0 };

/** 연락처·외부 링크가 들어 있는가 — 가입 24시간 이내 신규 계정은 이런 메시지를 보낼 수 없다 */
const CONTACT_RES = [
  /https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|id|co|io|me|kr|xyz|link)\b/i,
  /[\w.+-]+@[\w-]+\.[\w.]+/,
  /(\+?\d[\s().-]?){9,}/,
  /(?:^|\s)@[a-z0-9_.]{3,}/i,
  /(wa\.me|t\.me\/|카카오톡|카톡|오픈채팅|라인\s*아이디|텔레그램|telegram|whatsapp|왓츠앱|line\s*id|wechat|微信|instagram|인스타|\big\b\s*[:@])/i,
];
export function hasContactInfo(text) {
  const s = String(text || '').replace(/[\u200b-\u200d\ufeff]/g, '').slice(0, 500);
  return CONTACT_RES.some((re) => re.test(s));
}
