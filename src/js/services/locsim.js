// 관리자용 '테스트 위치': 이 브라우저에서만, 선택한 나라의 대표 도시를 내 위치로 인식하게 한다(뉴스·날씨·환율·지구본·근처 화면 확인용).
//  - 저장: 이 브라우저의 localStorage('locsim') 한 곳. 서버로 보내지 않는다.
//  - 앱은 이 위치를 source 'manual' 로 다룬다 → 내 실제 위치로 게시/공유되지 않는다(presence·sharing 은 gps 만 게시).
//  - 좌표는 CITIES 의 대표 도시(공개 정보)이며 사용자 개인 좌표가 아니다.
import { CITIES } from '../utils/globe-target.js';
import { load, save, remove } from '../utils/storage.js';

const KEY = 'locsim';
export const SIM_EVENT = 'ppippi:locsim';
export const simCountries = () => Object.keys(CITIES);
export function simInfo() { // 현재 활성 설정 → {cc, lat, lng, ko, en} | null
  const v = load(KEY, null); const c = v && typeof v.cc === 'string' ? CITIES[v.cc] : null;
  return c ? { cc: v.cc, lat: c[0], lng: c[1], ko: c[2], en: c[3] } : null;
}
export function setSim(cc) {
  if (!CITIES[cc]) return null;
  save(KEY, { cc, t: Date.now() }); window.dispatchEvent(new CustomEvent(SIM_EVENT)); return simInfo();
}
export function clearSim() { remove(KEY); window.dispatchEvent(new CustomEvent(SIM_EVENT)); }
