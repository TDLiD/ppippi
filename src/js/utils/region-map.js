// 지역 확대 지도 — 순수 함수(단위 테스트 대상). 세계 해안선(Natural Earth 50m, 공개 도메인을 0.01° 단위로 단순화·델타 인코딩한 assets/data/land-50m.txt)에서
// 중심 좌표 주변만 잘라 내어 지구본이 한반도처럼 "확대되는 지도"로 쓸 고리(ring)·점(dot)·도시 핀을 만든다.
import { distKm } from './globe-target.js';

const D2R = Math.PI / 180;
/** 'dx,dy;…|…' (0.01° 델타) → 고리 목록 [[lon,lat],…] */
export function parseLand(text) {
  return String(text || '').split('|').filter(Boolean).map((r) => { let x = 0, y = 0; return r.split(';').map((p, i) => { const [a, b] = p.split(',').map(Number); if (i) { x += a; y += b; } else { x = a; y = b; } return [x / 100, y / 100]; }); });
}
/** Sutherland–Hodgman: 고리를 사각형으로 자른다 */
export function clipRect(ring, x0, y0, x1, y1) {
  const edges = [[(p) => p[0] >= x0, (a, b) => [x0, a[1] + ((b[1] - a[1]) * (x0 - a[0])) / (b[0] - a[0])]], [(p) => p[0] <= x1, (a, b) => [x1, a[1] + ((b[1] - a[1]) * (x1 - a[0])) / (b[0] - a[0])]],
    [(p) => p[1] >= y0, (a, b) => [a[0] + ((b[0] - a[0]) * (y0 - a[1])) / (b[1] - a[1]), y0]], [(p) => p[1] <= y1, (a, b) => [a[0] + ((b[0] - a[0]) * (y1 - a[1])) / (b[1] - a[1]), y1]]];
  let out = ring;
  for (const [inside, cut] of edges) {
    const inp = out; out = [];
    for (let i = 0; i < inp.length; i++) {
      const cur = inp[i], prev = inp[(i + inp.length - 1) % inp.length], ci = inside(cur), pi = inside(prev);
      if (ci) { if (!pi) out.push(cut(prev, cur)); out.push(cur); } else if (pi) out.push(cut(prev, cur));
    }
    if (!out.length) break;
  }
  return out;
}

/** 확대가 가능한 위치인가(날짜변경선·극지 근처는 제외) */
export const zoomable = (lat, lon) => Math.abs(lat) <= 62 && Math.abs(lon) <= 168;

/**
 * 중심(lat,lon) 주변 지도. rings: 자른 고리([lon,lat]) — 화면 밖 가장자리가 보이지 않도록 ±14° 로 넉넉히 자른다.
 * dots: 육지 채움 점([lon,lat,rnd]) — 보이는 범위(±5°)만. 육지가 거의 없으면 null.
 */
export function buildRegion(land, lat, lon) {
  const cl = Math.max(0.35, Math.cos(lat * D2R)), hy = 14, hx = 14 / cl;
  const rings = [];
  for (const r of land) {
    let a = 999, b = -999, c = 999, d = -999;
    for (const [x, y] of r) { if (x < a) a = x; if (x > b) b = x; if (y < c) c = y; if (y > d) d = y; }
    if (b < lon - hx || a > lon + hx || d < lat - hy || c > lat + hy) continue;
    const cut = clipRect(r, lon - hx, lat - hy, lon + hx, lat + hy);
    if (cut.length >= 3) rings.push(cut);
  }
  if (!rings.length) return null;
  const dots = []; let sd = 7; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const step = 0.06, vy = 5.8, vx = 6.0 / cl;
  const y0 = lat - vy, rowsN = Math.ceil((2 * vy) / step);
  for (let k = 0; k < rowsN; k++) { // 스캔라인: 가로줄마다 모든 고리의 교차점을 구해 짝수-홀수 구간을 칠한다(고리별 점-in-다각형 검사보다 훨씬 빠르다)
    const y = y0 + step * (k + 0.5), xs = [];
    for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y)) xs.push(xi + ((xj - xi) * (y - yi)) / (yj - yi)); }
    xs.sort((m, n) => m - n);
    for (let q = 0; q + 1 < xs.length; q += 2) {
      const xa = Math.max(xs[q], lon - vx), xb = Math.min(xs[q + 1], lon + vx);
      for (let x = Math.ceil((xa - 1e-9) / (step / cl)) * (step / cl); x < xb; x += step / cl) dots.push([x + (rnd() - 0.5) * step * 0.4, y + (rnd() - 0.5) * step * 0.4, rnd()]);
    }
  }
  return dots.length >= 300 ? { rings, dots } : null;
}

// 대표 도시: [위도, 경도, 주요(1이면 이름표), 한글, 영문]. 확대 화면에 꽂을 핀의 후보.
const DB = `-6.9,107.6,1,반둥,Bandung|-6.1,106.15,0|-6.7,106.8,0|-6.72,108.55,0|-7.0,110.42,1,스마랑,Semarang|-7.8,110.37,1,족자카르타,Yogyakarta|-7.25,112.75,1,수라바야,Surabaya|-7.98,112.63,0|-6.9,109.67,0|-5.45,105.27,0|-2.99,104.76,1,팔렘방,Palembang|-6.0,106.0,0|-8.65,115.22,1,덴파사르,Denpasar|3.59,98.67,1,메단,Medan|0.51,101.45,0|-0.95,100.35,0|-3.32,114.59,0|-5.15,119.43,1,마카사르,Makassar|1.48,124.84,0|-8.58,116.12,0|-1.27,116.83,0|-0.03,109.33,0|-6.97,107.0,0|-7.45,112.0,0|-8.2,114.37,0|-7.6,109.5,0
1.35,103.82,1,싱가포르,Singapore|3.14,101.69,1,쿠알라룸푸르,Kuala Lumpur|1.49,103.74,0|5.41,100.33,1,페낭,Penang|4.6,101.08,0|6.12,100.37,0|13.76,100.5,1,방콕,Bangkok|18.79,98.98,1,치앙마이,Chiang Mai|7.88,98.39,1,푸껫,Phuket|12.93,100.88,0|14.97,102.1,0|16.43,102.83,0|10.82,106.63,1,호치민,Ho Chi Minh City|21.03,105.85,1,하노이,Hanoi|16.05,108.2,1,다낭,Da Nang|10.03,105.78,0|20.85,106.68,0|12.25,109.19,0|11.56,104.92,1,프놈펜,Phnom Penh|13.36,103.86,0|17.97,102.63,0|16.87,96.2,1,양곤,Yangon|21.97,96.08,0|14.6,120.98,1,마닐라,Manila|10.32,123.89,1,세부,Cebu|7.07,125.61,1,다바오,Davao|16.4,120.6,0|10.7,122.56,0|4.9,114.94,0|-8.56,125.57,0
37.57,126.98,1,서울,Seoul|35.18,129.08,1,부산,Busan|35.69,139.69,1,도쿄,Tokyo|34.69,135.5,1,오사카,Osaka|35.18,136.91,1,나고야,Nagoya|43.06,141.35,1,삿포로,Sapporo|33.59,130.4,1,후쿠오카,Fukuoka|34.39,132.46,0|38.27,140.87,0|35.01,135.77,0|34.69,135.2,0|31.6,130.56,0|26.21,127.68,1,나하,Naha|25.03,121.57,1,타이베이,Taipei|22.63,120.3,1,가오슝,Kaohsiung|24.15,120.67,0|39.9,116.41,1,베이징,Beijing|31.23,121.47,1,상하이,Shanghai|23.13,113.26,1,광저우,Guangzhou|22.54,114.06,1,선전,Shenzhen|22.32,114.17,1,홍콩,Hong Kong|30.57,104.07,1,청두,Chengdu|29.56,106.55,1,충칭,Chongqing|30.59,114.31,1,우한,Wuhan|34.26,108.94,1,시안,Xi'an|32.06,118.78,0|30.27,120.16,0|39.13,117.2,0|36.07,120.38,0|38.91,121.61,0|41.8,123.43,0|45.75,126.65,0|47.89,106.91,1,울란바토르,Ulaanbaatar|24.47,118.09,0|26.07,119.3,0|28.2,112.97,0|25.04,102.71,0|36.65,117.0,0|34.75,113.62,0
28.61,77.21,1,뉴델리,New Delhi|19.08,72.88,1,뭄바이,Mumbai|12.97,77.59,1,벵갈루루,Bengaluru|13.08,80.27,1,첸나이,Chennai|22.57,88.36,1,콜카타,Kolkata|17.39,78.49,1,하이데라바드,Hyderabad|23.02,72.57,0|18.52,73.86,0|26.91,75.79,0|26.85,80.95,0|9.93,76.27,0|23.81,90.41,1,다카,Dhaka|27.72,85.32,1,카트만두,Kathmandu|6.93,79.86,1,콜롬보,Colombo|33.68,73.05,1,이슬라마바드,Islamabad|24.86,67.01,1,카라치,Karachi|31.55,74.34,1,라호르,Lahore|34.52,69.18,0|41.31,69.24,1,타슈켄트,Tashkent|43.24,76.95,1,알마티,Almaty|51.17,71.45,0
25.2,55.27,1,두바이,Dubai|24.45,54.38,1,아부다비,Abu Dhabi|25.29,51.53,1,도하,Doha|24.71,46.68,1,리야드,Riyadh|21.49,39.19,1,제다,Jeddah|29.38,47.99,0|26.23,50.59,0|23.59,58.41,1,무스카트,Muscat|35.69,51.39,1,테헤란,Tehran|33.31,44.37,1,바그다드,Baghdad|41.01,28.98,1,이스탄불,Istanbul|39.93,32.86,1,앙카라,Ankara|38.42,27.13,0|32.09,34.78,1,텔아비브,Tel Aviv|31.95,35.93,0|33.89,35.5,0|30.04,31.24,1,카이로,Cairo|31.2,29.92,0
51.51,-0.13,1,런던,London|53.48,-2.24,1,맨체스터,Manchester|55.95,-3.19,0|53.35,-6.26,1,더블린,Dublin|48.86,2.35,1,파리,Paris|43.3,5.37,0|45.76,4.84,0|43.6,1.44,0|52.52,13.4,1,베를린,Berlin|48.14,11.58,1,뮌헨,Munich|50.11,8.68,0|53.55,9.99,0|50.94,6.96,0|52.37,4.9,1,암스테르담,Amsterdam|50.85,4.35,1,브뤼셀,Brussels|47.37,8.54,0|46.95,7.45,0|48.21,16.37,1,빈,Vienna|50.08,14.44,1,프라하,Prague|52.23,21.01,1,바르샤바,Warsaw|47.5,19.04,1,부다페스트,Budapest|45.46,9.19,1,밀라노,Milan|41.9,12.5,1,로마,Rome|40.85,14.27,0|45.44,12.33,0|43.77,11.25,0|40.42,-3.7,1,마드리드,Madrid|41.39,2.17,1,바르셀로나,Barcelona|39.47,-0.38,0|37.39,-5.98,0|38.72,-9.14,1,리스본,Lisbon|41.15,-8.61,0|37.98,23.73,1,아테네,Athens|40.64,22.94,0|44.43,26.1,1,부쿠레슈티,Bucharest|42.7,23.32,0|59.33,18.07,1,스톡홀름,Stockholm|59.91,10.75,1,오슬로,Oslo|55.68,12.57,1,코펜하겐,Copenhagen|60.17,24.94,1,헬싱키,Helsinki|55.76,37.62,1,모스크바,Moscow|59.93,30.34,1,상트페테르부르크,Saint Petersburg|50.45,30.52,1,키이우,Kyiv|53.9,27.57,0
40.71,-74.01,1,뉴욕,New York|42.36,-71.06,1,보스턴,Boston|39.95,-75.17,0|38.91,-77.04,1,워싱턴 D.C.,Washington D.C.|25.76,-80.19,1,마이애미,Miami|33.75,-84.39,1,애틀랜타,Atlanta|41.88,-87.63,1,시카고,Chicago|42.33,-83.05,0|29.76,-95.37,1,휴스턴,Houston|32.78,-96.8,1,댈러스,Dallas|39.74,-104.99,1,덴버,Denver|33.45,-112.07,0|34.05,-118.24,1,로스앤젤레스,Los Angeles|32.72,-117.16,0|37.77,-122.42,1,샌프란시스코,San Francisco|47.61,-122.33,1,시애틀,Seattle|45.52,-122.68,0|36.17,-115.14,1,라스베이거스,Las Vegas|43.65,-79.38,1,토론토,Toronto|45.5,-73.57,1,몬트리올,Montreal|45.42,-75.7,0|49.28,-123.12,1,밴쿠버,Vancouver|51.05,-114.07,0|21.31,-157.86,1,호놀룰루,Honolulu|19.43,-99.13,1,멕시코시티,Mexico City|20.67,-103.35,0|25.69,-100.32,0|23.13,-82.38,1,아바나,Havana|18.47,-69.9,0|9.93,-84.08,0|8.98,-79.52,1,파나마시티,Panama City
-23.55,-46.63,1,상파울루,São Paulo|-22.91,-43.17,1,리우데자네이루,Rio de Janeiro|-15.78,-47.93,1,브라질리아,Brasília|-12.97,-38.51,0|-30.03,-51.23,0|-34.6,-58.38,1,부에노스아이레스,Buenos Aires|-31.42,-64.18,0|-34.9,-56.16,1,몬테비데오,Montevideo|-33.45,-70.67,1,산티아고,Santiago|-12.05,-77.04,1,리마,Lima|4.71,-74.07,1,보고타,Bogotá|6.24,-75.58,0|-0.18,-78.47,1,키토,Quito|10.48,-66.9,1,카라카스,Caracas|-16.5,-68.15,0|-25.26,-57.58,0|-19.92,-43.94,0|-8.05,-34.88,0|-3.73,-38.53,0
-33.87,151.21,1,시드니,Sydney|-37.81,144.96,1,멜버른,Melbourne|-27.47,153.03,1,브리즈번,Brisbane|-31.95,115.86,1,퍼스,Perth|-34.93,138.6,1,애들레이드,Adelaide|-35.28,149.13,0|-12.46,130.84,0|-36.85,174.76,1,오클랜드,Auckland|-41.29,174.78,1,웰링턴,Wellington|-43.53,172.64,0|-18.14,178.44,1,수바,Suva|13.44,144.79,1,괌,Guam|-9.44,147.18,0|-17.73,168.32,0
30.04,31.24,0|33.57,-7.59,1,카사블랑카,Casablanca|36.75,3.06,1,알제,Algiers|36.8,10.18,1,튀니스,Tunis|6.52,3.38,1,라고스,Lagos|9.08,7.4,1,아부자,Abuja|5.6,-0.19,1,아크라,Accra|14.69,-17.45,1,다카르,Dakar|9.03,38.74,1,아디스아바바,Addis Ababa|-1.29,36.82,1,나이로비,Nairobi|-6.79,39.21,1,다르에스살람,Dar es Salaam|0.35,32.58,0|-26.2,28.05,1,요하네스버그,Johannesburg|-33.92,18.42,1,케이프타운,Cape Town|-29.86,31.03,0|-25.97,32.57,0|-18.92,47.52,0|15.6,32.53,0|-4.44,15.27,1,킨샤사,Kinshasa`;
export const CITY_DB = DB.split(/\n|\|/).filter(Boolean).map((s) => { const [la, lo, mj, ko, en] = s.split(','); return [Number(la), Number(lo), mj === '1' ? 1 : 0, ko || '', en || '']; }).filter((c) => Number.isFinite(c[0]) && Number.isFinite(c[1]));

/** 확대 화면(보이는 범위)에 꽂을 핀: 첫 번째는 내 위치(main). 나머지는 주변 도시(주요 도시만 이름표) */
export function pinsFor(main, max = 40) {
  const cl = Math.max(0.35, Math.cos(main.lat * D2R));
  const pins = [[main.lat, main.lon, 1, main.ko || '', main.en || '', 0]];
  const near = CITY_DB.filter((c) => Math.abs(c[0] - main.lat) <= 2.8 && Math.abs(c[1] - main.lon) * cl <= 2.95 && distKm([c[0], c[1]], [main.lat, main.lon]) > 35)
    .sort((a, b) => distKm([a[0], a[1]], [main.lat, main.lon]) - distKm([b[0], b[1]], [main.lat, main.lon]));
  for (const c of near) {
    if (pins.length >= max) break;
    if (pins.some((p) => distKm([p[0], p[1]], [c[0], c[1]]) < 55)) continue; // 너무 붙은 핀은 건너뜀
    pins.push([c[0], c[1], c[2], c[3], c[4], 0]);
  }
  return pins;
}
