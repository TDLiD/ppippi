// 국가 유틸 — 순수 함수(단위 테스트 대상). 위치 권한 없이 동작하며, 결과는 "자기 선언/추정"일 뿐 인증된 위치가 아니다.
import { COUNTRY_CODES, COUNTRY_ALL, COUNTRY_RE } from '../config/constants.js';

const SET = new Set(COUNTRY_CODES);

export function validCountry(cc) {
  return typeof cc === 'string' && COUNTRY_RE.test(cc) && SET.has(cc);
}
/** 'ALL' 또는 유효 코드면 그대로, 아니면 '' */
export function normalizeScope(cc) {
  const v = String(cc ?? '').toUpperCase();
  return v === COUNTRY_ALL || validCountry(v) ? v : '';
}
export function flagOf(cc) {
  if (!validCountry(cc)) return '🌐';
  return String.fromCodePoint(...[...cc].map((c) => 0x1f1a5 + c.charCodeAt(0)));
}

// 시간대 → 국가 (주요 지역. 나머지는 언어 지역 코드로 추정)
const TZ = {
  'Asia/Seoul': 'KR', 'Asia/Jakarta': 'ID', 'Asia/Pontianak': 'ID', 'Asia/Makassar': 'ID', 'Asia/Jayapura': 'ID',
  'Asia/Tokyo': 'JP', 'Asia/Taipei': 'TW', 'Asia/Singapore': 'SG', 'Asia/Shanghai': 'CN', 'Asia/Hong_Kong': 'HK',
  'Asia/Bangkok': 'TH', 'Asia/Ho_Chi_Minh': 'VN', 'Asia/Kuala_Lumpur': 'MY', 'Asia/Manila': 'PH', 'Asia/Kolkata': 'IN',
  'Asia/Dubai': 'AE', 'Europe/London': 'GB', 'Europe/Paris': 'FR', 'Europe/Berlin': 'DE', 'Europe/Madrid': 'ES', 'Europe/Rome': 'IT',
  'Australia/Sydney': 'AU', 'Australia/Melbourne': 'AU', 'Australia/Perth': 'AU', 'Pacific/Auckland': 'NZ',
  'America/New_York': 'US', 'America/Chicago': 'US', 'America/Denver': 'US', 'America/Los_Angeles': 'US', 'America/Phoenix': 'US',
  'America/Anchorage': 'US', 'Pacific/Honolulu': 'US', 'America/Toronto': 'CA', 'America/Vancouver': 'CA', 'America/Sao_Paulo': 'BR', 'America/Mexico_City': 'MX',
};

/** 순수: (시간대, 언어 목록) → 국가 코드 또는 ''. 시간대 우선(언어 지역은 이주민에게 부정확) */
export function guessCountry(tz, langs = []) {
  if (TZ[tz]) return TZ[tz];
  for (const l of langs) {
    const m = /^[a-z]{2,3}-([A-Za-z]{2})\b/.exec(String(l));
    if (m && validCountry(m[1].toUpperCase())) return m[1].toUpperCase();
  }
  return '';
}
/** 시간대만으로 추정한 국가(브라우저 언어 지역은 부정확해 쓰지 않음) 또는 '' */
export function detectCountryByTz() {
  try { return guessCountry(Intl.DateTimeFormat().resolvedOptions().timeZone || '', []); } catch { return ''; }
}
export function detectCountry() {
  let tz = '';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { /* ignore */ }
  const langs = typeof navigator !== 'undefined' ? [...(navigator.languages ?? []), navigator.language].filter(Boolean) : [];
  return guessCountry(tz, langs);
}
