// 회원가입 입력 검증(순수 함수). UI 와 단위 테스트가 공유한다. 서버 규칙(database.rules.json)도 아이디 형식을 같은 정규식으로 다시 검증한다.
export const ID_RE = /^[a-z0-9_]{3,20}$/;
export const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/;
export const PW_MIN = 7;

export const normalizeId = (v) => String(v ?? '').trim().toLowerCase();
export const validId = (v) => ID_RE.test(normalizeId(v));
export const validEmail = (v) => { const s = String(v ?? '').trim(); return s.length <= 100 && EMAIL_RE.test(s); };

/** 비밀번호: 7자 이상 + 영문 + 대문자 + 소문자 + 특수문자 */
export function passwordChecks(pw) {
  const s = String(pw ?? '');
  const c = {
    len: s.length >= PW_MIN,
    letter: /[A-Za-z]/.test(s),
    upper: /[A-Z]/.test(s),
    lower: /[a-z]/.test(s),
    special: /[^A-Za-z0-9\s]/.test(s),
  };
  c.ok = Object.values(c).every(Boolean);
  return c;
}
