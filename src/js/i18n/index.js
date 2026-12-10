// 경량 i18n. 화면 언어: ko(기본) en id ja zh. (v3.5.1 에서 제거했던 인도네시아어(id)를 v5.6.12 에서 정식 화면 언어로 복구)
// 범위(2.0.0-alpha): 내비게이션·친구·위치 공유·설정 등 v2 신규 화면. v1 화면(근처/인사/채팅/프로필 폼)의 문자열은 아직 한국어 고정 → docs/V2.0.0_FEATURE_COMPLETION_REPORT.md 에 명시.
import { load, save } from '../utils/storage.js';

export const LANGS = [
  { code: 'ko', label: '한국어' },
  { code: 'en', label: 'English' },
  { code: 'id', label: 'Bahasa Indonesia' },
  { code: 'ja', label: '日本語' },
  { code: 'zh', label: '中文' },
];
const CODES = new Set(LANGS.map((l) => l.code));

const ID_TZ = new Set(['Asia/Jakarta', 'Asia/Pontianak', 'Asia/Makassar', 'Asia/Jayapura']);
/** v5.6.12: 처음 접속(저장된 선택 없음)의 기본 언어 — 접속 지역 기준: 인도네시아 → id, 한국 → ko, 그 밖의 지역 → en.
 *  지역은 기기 시간대로 판단하고(서버·IP 조회 없음), 시간대를 모를 때만 브라우저 언어의 국가(id/ko)로 판단한다. 직접 고른 언어(prefs.lang)는 항상 우선. */
export function regionLang(tz, navLang) {
  if (ID_TZ.has(tz)) return 'id';
  if (tz === 'Asia/Seoul') return 'ko';
  if (!tz) { const n = String(navLang || '').slice(0, 2).toLowerCase(); if (n === 'id') return 'id'; if (n === 'ko') return 'ko'; }
  return 'en';
}
function detect() {
  const saved = load('prefs', {}).lang;
  if (saved && CODES.has(saved)) return saved;
  let tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { /* 무시 */ }
  return regionLang(tz, typeof navigator !== 'undefined' ? navigator.language : '');
}

let lang = detect();
// v4.1.0: 선택한 언어 사전만 내려받는다(ko 는 기본/대체용으로 항상 포함). 언어 변경은 새로고침이라 안전하다.
// 모바일에서 전체 언어(약 140KB)를 받지 않아 첫 화면이 빨라진다.
// v5.9.1: ko 도 선택한 언어일 때만 받는다(예전엔 ko 가 항상 정적 import 라 id/en 사용자도 67KB 를 더 받았다). 번역 키는 모든 언어가 같은 목록(단위 테스트가 보장)이라
// 대체용 ko 는 오타 같은 예외에만 필요 → 그때 한 번만 내려받아 이후 호출부터 쓴다.
const DICTS = {};
DICTS[lang] = (await import(`./${lang}.js`))[lang];
let koFb = lang === 'ko' ? DICTS.ko : null; let koReq = false;
const fb = (key) => { if (koFb) return koFb[key]; if (!koReq) { koReq = true; import('./ko.js').then((m) => { koFb = m.ko; }).catch(() => {}); } return undefined; };
export const getLang = () => lang;

/** 번역. 키가 없으면 한국어 → 키 자체 순서로 대체. {name} 형태 치환 지원. */
export function t(key, vars) {
  let s = DICTS[lang][key] ?? fb(key) ?? key;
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
export const tr = (key, fallback) => DICTS[lang][key] ?? fb(key) ?? fallback;
export const interestLabel = (id, fallback) => tr(`interest.${id}`, fallback);
export const presetName = (p) => tr(`city.${p.id}`, p.name);
