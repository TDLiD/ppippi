// 회원가입 입력 검증(순수 함수). UI 와 단위 테스트가 공유한다. 서버 규칙(database.rules.json)도 아이디 형식을 같은 정규식으로 다시 검증한다.
export const ID_RE = /^[a-z0-9_]{3,20}$/;
export const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/;
export const PW_MIN = 10;

export const normalizeId = (v) => String(v ?? '').trim().toLowerCase();
export const validId = (v) => ID_RE.test(normalizeId(v));
export const validEmail = (v) => { const s = String(v ?? '').trim(); return s.length <= 100 && EMAIL_RE.test(s); };

/** 비밀번호(v6.12.0 완화): 10자 이상 + 영문 포함 + 숫자 또는 특수문자 포함. 대·소문자 구분 요구는 없앴다(길이가 더 중요하고, 어르신도 외우기 쉽다). */
export function passwordChecks(pw) {
  const s = String(pw ?? '');
  const c = {
    len: s.length >= PW_MIN,
    letter: /[A-Za-z]/.test(s),
    mix: /[0-9]/.test(s) || /[^A-Za-z0-9\s]/.test(s),
  };
  c.ok = Object.values(c).every(Boolean);
  return c;
}

/** 아이디 입력 중 안내: 'empty' | 'char'(쓸 수 없는 글자) | 'short'(3자 미만) | 'long' | 'ok' 와 남은 글자 수 */
export function idHint(v) {
  const s = normalizeId(v);
  if (!s) return { state: 'empty', need: 3 };
  if (!/^[a-z0-9_]*$/.test(s)) return { state: 'char', need: 0 };
  if (s.length < 3) return { state: 'short', need: 3 - s.length };
  if (s.length > 20) return { state: 'long', need: 0 };
  return { state: 'ok', need: 0 };
}

const DOMAINS = ['gmail.com', 'naver.com', 'daum.net', 'hanmail.net', 'kakao.com', 'nate.com', 'hotmail.com', 'outlook.com', 'yahoo.com', 'yahoo.co.id', 'icloud.com', 'live.com', 'me.com', 'msn.com'];
const lev = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; };
/** 이메일 도메인 오타 제안(gmial.com → gmail.com). 맞는 도메인이거나 비슷한 후보가 없으면 null. 반환: 고친 전체 주소 */
export function suggestEmail(v) {
  const s = String(v ?? '').trim(); const at = s.lastIndexOf('@');
  if (at < 1) return null;
  const dom = s.slice(at + 1).toLowerCase(); if (dom.length < 4 || DOMAINS.includes(dom)) return null;
  let best = null; let bd = 3;
  for (const d of DOMAINS) { const x = lev(dom, d); if (x < bd) { bd = x; best = d; } }
  return best && bd <= 2 ? `${s.slice(0, at)}@${best}` : null;
}
