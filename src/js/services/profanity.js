// 비속어 가리기 (v5.5.0, 온디바이스·규칙 기반): 받은 메시지를 "보여줄 때" 비속어 부분만 별표로 바꾼다. 원문은 저장·전송 그대로이고, 말풍선의 별표를 누르면 원문이 보인다.
// 외부 라이브러리 없이 한·영·인니·일·중 단어 목록 + 변형(띄어쓰기·점·숫자·leet·전각) 정규화로 찾는다. 완벽하지 않다(돌려 쓴 표현은 통과, 드물게 정상 문장이 가려질 수 있음 → 눌러서 보기 제공).
// 목록은 보수적으로 둔다: 흔한 정상 단어와 겹치는 짧은 말(예: 새끼·babi·asu)은 넣지 않는다.
import { load, save } from '../utils/storage.js';
const KO = ['씨발', '씨팔', '시발', '시팔', '씨바', '씨빨', '시빨', '씹새', '씹할', '개새끼', '개새', '개같', '병신', '븅신', '좆', '좃', '지랄', '존나', '졸라맛없', '썅', '염병', '엿먹', '엿 먹', '닥쳐', '미친놈', '미친년', '또라이', '걸레', '창녀', '느금마', '니미', '후장', 'ㅅㅂ', 'ㅆㅂ', 'ㅂㅅ', 'ㅈㄹ', 'ㅈㄴ'];
const EN = ['fuck', 'fucker', 'fucking', 'motherfucker', 'shit', 'bullshit', 'bitch', 'bastard', 'asshole', 'dickhead', 'cunt', 'whore', 'slut', 'wanker', 'faggot', 'nigger', 'retard'];
const ID = ['anjing', 'anjir', 'bangsat', 'goblok', 'tolol', 'bajingan', 'kontol', 'memek', 'ngentot', 'jancok', 'brengsek', 'sialan', 'bangke', 'kampret', 'pantek', 'kimak', 'keparat', 'bedebah'];
const JA = ['死ね', 'しね', 'くたばれ', 'クソ野郎', 'くそやろう', 'クソが', '糞野郎', 'ちんこ', 'チンコ', 'まんこ', 'マンコ', 'ファック', 'キチガイ', 'きちがい', 'ブス', '氏ね'];
const ZH = ['傻逼', '傻比', '傻B', '煞笔', '操你妈', '草你妈', '他妈的', '妈的', '去死', '滚蛋', '混蛋', '婊子', '贱人', '狗屎', '王八蛋', '鸡巴', '装逼', '你妈逼', '艹你'];

const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's' };
const ZW = '\\u200b-\\u200d\\ufeff';
const SEP = `[\\s.\\-_*·${ZW}]{0,2}`;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');


// 길이가 변하지 않는 정규화: 전각→반각(NFKC)·소문자·leet. 글자 하나씩 바꿔 원문 위치와 1:1 로 맞는다.
function normalize(text) {
  let out = '';
  for (const c of String(text)) {
    let n = c.normalize('NFKC'); if ([...n].length !== 1) n = c;
    const lo = n.toLowerCase(); if ([...lo].length === 1) n = lo;
    out += n;
  }
  return out;
}
// leet(숫자·기호→문자)는 라틴 단어 검사용 사본에서만 적용한다(한글 사이 숫자 "시1발" 은 구분자로 처리).
const leetOf = (s) => s.replace(/[0134578@$]/g, (c) => LEET[c] || c);

// 단어 목록도 입력과 같은 정규화를 거친다(호환 자모 ㅅㅂ → 조합형 등)
const chars = (w) => [...normalize(w)].filter((c) => c !== ' ');
// v6.14.8: 정규식 뒤돌아보기(lookbehind)는 iOS 16.3 이하 Safari 에서 지원되지 않아 이 모듈이 통째로 오류 → 대시보드·받은함·채팅이 안 열렸다. 지원 여부를 확인해 쓰고, 없으면 단어 경계(\b)로 대신한다.
const NB = (() => { try { return new RegExp('(?<![a-z])a').test('a') ? '(?<![a-z])' : '\\b'; } catch { return '\\b'; } })();
const latin = (list) => list.map((w) => `${NB}${chars(w).map(esc).join(SEP)}(?:s|es|ed|er|ers|ing|in)?(?![a-z])`);
const cjk = (list) => list.map((w) => chars(w).map(esc).join(`[\\s.\\-_*·0-9${ZW}]{0,2}`));
const RE_LATIN = new RegExp(latin([...EN, ...ID]).join('|'), 'g');
const RE_CJK = new RegExp(cjk([...KO, ...JA, ...ZH]).join('|'), 'g');

function ranges(re, s) {
  const out = []; re.lastIndex = 0;
  for (let m = re.exec(s); m; m = re.exec(s)) { if (m[0].length) out.push([m.index, m.index + m[0].length]); else re.lastIndex += 1; }
  return out;
}
/** 비속어가 있는 구간 [[시작, 끝), …] (겹치면 합침). 입력은 최대 1000자까지만 본다. */
export function findBad(text) {
  const raw = String(text || '').slice(0, 1000);
  if (!raw) return [];
  const n = normalize(raw);
  const all = [...ranges(RE_CJK, n), ...ranges(RE_LATIN, leetOf(n))].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged = [];
  for (const r of all) { const last = merged[merged.length - 1]; if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]); else merged.push([...r]); }
  return merged;
}
/** [{s, bad}] 조각 목록(bad 조각이 가려질 부분) */
export function segments(text) {
  const raw = String(text || '');
  const rs = findBad(raw); if (!rs.length) return [{ s: raw, bad: false }];
  const out = []; let at = 0;
  for (const [a, b] of rs) { if (a > at) out.push({ s: raw.slice(at, a), bad: false }); out.push({ s: raw.slice(a, b), bad: true }); at = b; }
  if (at < raw.length) out.push({ s: raw.slice(at), bad: false });
  return out;
}
/** 별표 문자열(길이는 2~6칸으로 일정하게 — 글자 수를 그대로 드러내지 않는다) */
export const stars = (s) => '*'.repeat(Math.min(6, Math.max(2, [...s].length)));
/** 별표로 바꾼 한 줄 문자열(미리보기용) */
export function maskText(text) { return segments(text).map((p) => (p.bad ? stars(p.s) : p.s)).join(''); }
/** 설정(이 기기): 기본 켜짐 */
export const maskEnabled = () => load('prefs', {}).maskBad !== false;
export const setMaskEnabled = (on) => save('prefs', { ...load('prefs', {}), maskBad: on !== false });
export const hasBad = (text) => findBad(text).length > 0;
