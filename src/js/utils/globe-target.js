// 첫 화면 지구본의 "시작 지점" 결정 — 순수 함수(단위 테스트 대상).
// 우선순위: ① 감지된 위치(me, 약 10km 단위로 뭉갬) → ② 프로필 국가 → ③ 시간대로 추정한 국가 → ④ 앱 언어(ko/id/ja/zh) → ⑤ 브라우저 언어의 지역 코드(en-US 처럼 부정확할 수 있어 가장 약한 단서) → ⑥ 기본 순회.
// 위치 권한은 요청하지 않는다(이미 허용돼 감지된 값만 사용). 좌표는 내 화면에만 쓰이고 어디에도 저장·전송하지 않는다.
import { validCountry } from './country.js';

// 국가 → [위도, 경도, 한글, 영문] (대표 도시). 목록에 없는 국가는 기본 순회로 대체한다.
export const CITIES = {
  KR: [37.566, 126.978, '서울', 'Seoul'], ID: [-6.2, 106.845, '자카르타', 'Jakarta'], JP: [35.68, 139.69, '도쿄', 'Tokyo'], CN: [39.904, 116.407, '베이징', 'Beijing'],
  TW: [25.033, 121.565, '타이베이', 'Taipei'], HK: [22.32, 114.17, '홍콩', 'Hong Kong'], SG: [1.352, 103.82, '싱가포르', 'Singapore'], MY: [3.139, 101.687, '쿠알라룸푸르', 'Kuala Lumpur'],
  TH: [13.756, 100.502, '방콕', 'Bangkok'], VN: [21.028, 105.854, '하노이', 'Hanoi'], PH: [14.6, 120.984, '마닐라', 'Manila'], KH: [11.562, 104.916, '프놈펜', 'Phnom Penh'],
  LA: [17.976, 102.633, '비엔티안', 'Vientiane'], MM: [16.867, 96.195, '양곤', 'Yangon'], BN: [4.903, 114.939, '반다르스리브가완', 'Bandar Seri Begawan'], MN: [47.886, 106.906, '울란바토르', 'Ulaanbaatar'],
  IN: [28.614, 77.209, '뉴델리', 'New Delhi'], BD: [23.81, 90.412, '다카', 'Dhaka'], PK: [33.684, 73.048, '이슬라마바드', 'Islamabad'], LK: [6.927, 79.861, '콜롬보', 'Colombo'], NP: [27.717, 85.324, '카트만두', 'Kathmandu'],
  AE: [25.205, 55.27, '두바이', 'Dubai'], SA: [24.713, 46.675, '리야드', 'Riyadh'], QA: [25.285, 51.531, '도하', 'Doha'], TR: [41.008, 28.978, '이스탄불', 'Istanbul'], IL: [32.085, 34.782, '텔아비브', 'Tel Aviv'],
  KZ: [51.169, 71.449, '아스타나', 'Astana'], UZ: [41.311, 69.24, '타슈켄트', 'Tashkent'],
  GB: [51.507, -0.128, '런던', 'London'], IE: [53.35, -6.26, '더블린', 'Dublin'], FR: [48.857, 2.352, '파리', 'Paris'], DE: [52.52, 13.405, '베를린', 'Berlin'], ES: [40.417, -3.704, '마드리드', 'Madrid'],
  IT: [41.902, 12.496, '로마', 'Rome'], PT: [38.722, -9.139, '리스본', 'Lisbon'], NL: [52.37, 4.895, '암스테르담', 'Amsterdam'], BE: [50.85, 4.352, '브뤼셀', 'Brussels'], CH: [46.948, 7.447, '베른', 'Bern'],
  AT: [48.208, 16.373, '빈', 'Vienna'], SE: [59.329, 18.069, '스톡홀름', 'Stockholm'], NO: [59.913, 10.752, '오슬로', 'Oslo'], FI: [60.17, 24.938, '헬싱키', 'Helsinki'], DK: [55.676, 12.568, '코펜하겐', 'Copenhagen'],
  PL: [52.23, 21.012, '바르샤바', 'Warsaw'], CZ: [50.075, 14.438, '프라하', 'Prague'], HU: [47.498, 19.04, '부다페스트', 'Budapest'], GR: [37.984, 23.728, '아테네', 'Athens'], UA: [50.45, 30.523, '키이우', 'Kyiv'], RU: [55.756, 37.617, '모스크바', 'Moscow'],
  US: [40.713, -74.006, '뉴욕', 'New York'], CA: [43.653, -79.383, '토론토', 'Toronto'], MX: [19.433, -99.133, '멕시코시티', 'Mexico City'], BR: [-23.55, -46.633, '상파울루', 'São Paulo'], AR: [-34.604, -58.382, '부에노스아이레스', 'Buenos Aires'],
  CL: [-33.449, -70.669, '산티아고', 'Santiago'], CO: [4.711, -74.072, '보고타', 'Bogotá'], PE: [-12.046, -77.043, '리마', 'Lima'],
  AU: [-33.869, 151.209, '시드니', 'Sydney'], NZ: [-36.849, 174.763, '오클랜드', 'Auckland'], FJ: [-18.142, 178.442, '수바', 'Suva'], GU: [13.444, 144.793, '괌', 'Guam'],
  EG: [30.044, 31.236, '카이로', 'Cairo'], ZA: [-26.204, 28.047, '요하네스버그', 'Johannesburg'], NG: [6.524, 3.379, '라고스', 'Lagos'], KE: [-1.286, 36.82, '나이로비', 'Nairobi'], MA: [33.573, -7.589, '카사블랑카', 'Casablanca'],
};
// 순회할 때 덧붙이는 대표 도시(시작 지점과 가까운 곳은 건너뛴다)
const TOUR = ['KR', 'ID', 'JP', 'TH', 'AU', 'AE', 'GB', 'US', 'BR', 'IN', 'SG', 'DE'];

const D2R = Math.PI / 180;
/** 두 지점 사이 거리(km, 구면) */
export function distKm(a, b) {
  const [la1, lo1, la2, lo2] = [a[0] * D2R, a[1] * D2R, b[0] * D2R, b[1] * D2R];
  const x = Math.sin((la2 - la1) / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin((lo2 - lo1) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(x)));
}
const inKorea = (lat, lon) => lat >= 33 && lat <= 38.7 && lon >= 124.5 && lon <= 131.2;
const city = (cc) => { const c = CITIES[cc]; return c ? { lat: c[0], lon: c[1], ko: c[2], en: c[3], cc } : null; };

/**
 * 시작 지점 결정.
 * @param {{me?:{lat:number,lng:number}|null, cc?:string, tzCc?:string, lang?:string, navCc?:string}} q
 * @returns {{mode:'korea'|'world', stop:{lat:number,lon:number,ko?:string,en?:string,cc?:string,here?:boolean}, source:'gps'|'profile'|'tz'|'lang'|'nav'|'default'}}
 */
export function resolveGlobeTarget({ me = null, cc = '', tzCc = '', lang = '', navCc = '' } = {}) {
  if (me && Number.isFinite(me.lat) && Number.isFinite(me.lng) && Math.abs(me.lat) <= 90 && Math.abs(me.lng) <= 180) {
    if (inKorea(me.lat, me.lng)) return { mode: 'korea', stop: { ...city('KR') }, source: 'gps' };
    const lat = Math.round(me.lat * 10) / 10, lon = Math.round(me.lng * 10) / 10; // 약 10km 단위로 뭉갠 좌표
    const near = Object.keys(CITIES).map((k) => ({ k, d: distKm([lat, lon], [CITIES[k][0], CITIES[k][1]]) })).sort((a, b) => a.d - b.d)[0];
    return { mode: 'world', stop: { lat, lon, here: true, cc: near && near.d < 800 ? near.k : '' }, source: 'gps' };
  }
  const byLang = { ko: 'KR', id: 'ID', ja: 'JP', zh: 'CN' }[lang] || '';
  for (const [code, source] of [[cc, 'profile'], [tzCc, 'tz'], [byLang, 'lang'], [navCc, 'nav']]) {
    if (validCountry(code) && CITIES[code]) return code === 'KR' ? { mode: 'korea', stop: city('KR'), source } : { mode: 'world', stop: city(code), source };
  }
  return { mode: 'world', stop: city('SG'), source: 'default' };
}

/** 지구본이 차례로 들를 지점 목록: 시작 지점 + 멀리 떨어진 대표 도시 최대 5곳(가까운 순으로 이어 붙여 회전 이동이 부드럽다) */
export function buildTour(first, max = 6) {
  const out = [first];
  const pool = TOUR.map(city).filter(Boolean).filter((c) => distKm([first.lat, first.lon], [c.lat, c.lon]) > 1200);
  let cur = first;
  while (out.length < max && pool.length) {
    pool.sort((a, b) => distKm([cur.lat, cur.lon], [a.lat, a.lon]) - distKm([cur.lat, cur.lon], [b.lat, b.lon]));
    const nx = pool.shift();
    if (out.some((o) => distKm([o.lat, o.lon], [nx.lat, nx.lon]) < 1200)) continue;
    out.push(nx); cur = nx;
  }
  return out;
}
