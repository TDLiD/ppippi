// 메시지 안전 점검 (v4.0.0, 온디바이스·규칙 기반): 돈/인증번호 요구, 외부 메신저·링크로 유도 같은 흔한 사기·괴롭힘 패턴을 찾는다.
// 서버로 보내지 않는다. 완벽한 탐지가 아니라 '한 번 더 생각하게 하는' 안전망이다(오탐 가능 → 차단하지 않고 경고만).
const RULES = [
  { kind: 'money', re: /(송금|계좌\s*번호|입금|대출|투자\s*(하|수익|권유)|코인|비트코인|상품권|급전|빌려\s*줘|돈\s*(좀|을)\s*(빌|보내)|transfer\s+(me\s+)?(money|funds)|send\s+(me\s+)?money|bank\s+account|wire\s+transfer|gift\s*card|crypto|bitcoin|investment\s+opportunity|loan|pinjam(an)?\s+uang|kirim\s+uang|transfer\s+dulu|rekening|pulsa|送金|振込|口座番号|ギフトカード|投資|借金|转账|汇款|银行账号|礼品卡|投资)/i },
  { kind: 'code', re: /(인증\s*번호|인증\s*코드|비밀\s*번호|otp|verification\s+code|one[-\s]?time\s+(code|password)|password|kode\s+(otp|verifikasi)|kata\s+sandi|パスワード|認証コード|验证码|密码)/i },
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
