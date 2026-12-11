// v6.2.0 언어 짝꿍. `l` = 내가 할 수 있는 언어, `w` = 배우고 싶은 언어(같은 형식: "ko,id", 최대 5개).
// 내가 가르칠 수 있는 언어를 상대가 배우고 싶고(teach), 상대가 가르칠 수 있는 언어를 내가 배우고 싶으면(learn) → 둘 다면 mutual.
const LANGS = ['id', 'en', 'ko', 'ja', 'zh'];
export const parseLangs = (v) => [...new Set(String(v || '').split(',').filter((x) => LANGS.includes(x)))].slice(0, 5);
const has = (a, b) => a.some((x) => b.includes(x));
/** 'mutual' | 'teach' | 'learn' | '' */
export function pairKind(me, other) {
  const ml = parseLangs(me?.l), mw = parseLangs(me?.w), ol = parseLangs(other?.l), ow = parseLangs(other?.w);
  const teach = has(ml, ow); // 내가 도와줄 수 있음
  const learn = has(mw, ol); // 이분께 배울 수 있음
  return teach && learn ? 'mutual' : teach ? 'teach' : learn ? 'learn' : '';
}
