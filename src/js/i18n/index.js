// 경량 i18n. 화면 언어: ko(기본) en ja zh. (v3.5.1: 인도네시아어(id) 화면 언어는 제거 — 프로필의 '사용 언어' 목록에는 그대로 남아 있다)
// 범위(2.0.0-alpha): 내비게이션·친구·위치 공유·설정 등 v2 신규 화면. v1 화면(근처/인사/채팅/프로필 폼)의 문자열은 아직 한국어 고정 → docs/V2.0.0_FEATURE_COMPLETION_REPORT.md 에 명시.
import { load, save } from '../utils/storage.js';
import { ko } from './ko.js';

export const LANGS = [
  { code: 'ko', label: '한국어' },
  { code: 'en', label: 'English' },
  { code: 'ja', label: '日本語' },
  { code: 'zh', label: '中文' },
];
const CODES = new Set(LANGS.map((l) => l.code));

function detect() {
  const saved = load('prefs', {}).lang;
  if (saved && CODES.has(saved)) return saved;
  const n = ((typeof navigator !== 'undefined' && navigator.language) || 'ko').slice(0, 2).toLowerCase();
  return CODES.has(n) ? n : n === 'id' ? 'en' : 'ko'; // 지원하지 않는 언어(옛 id 설정 포함)는 ko, 인도네시아어 브라우저는 영어
}

let lang = detect();
// v4.1.0: 선택한 언어 사전만 내려받는다(ko 는 기본/대체용으로 항상 포함). 언어 변경은 새로고침이라 안전하다.
// 모바일에서 전체 언어(약 140KB)를 받지 않아 첫 화면이 빨라진다.
const DICTS = { ko };
if (lang !== 'ko') DICTS[lang] = (await import(`./${lang}.js`))[lang];
export const getLang = () => lang;

/** 번역. 키가 없으면 한국어 → 키 자체 순서로 대체. {name} 형태 치환 지원. */
export function t(key, vars) {
  let s = DICTS[lang][key] ?? ko[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}

/** 언어 변경: 저장 후 새로고침(정적 문자열이 많아 가장 단순하고 안전). */
export function setLang(code) {
  if (!CODES.has(code)) return;
  save('prefs', { ...load('prefs', {}), lang: code });
  location.reload();
}

if (typeof document !== 'undefined') document.documentElement.lang = lang;

/** 키가 없으면 fallback(예: 고유명사)을 그대로 돌려준다. */
export const tr = (key, fallback) => DICTS[lang][key] ?? ko[key] ?? fallback;
export const interestLabel = (id, fallback) => tr(`interest.${id}`, fallback);
export const presetName = (p) => tr(`city.${p.id}`, p.name);
