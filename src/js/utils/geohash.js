// geohash 인코딩/디코딩 + "반경 → 조회할 prefix 집합" 계산.
// 외부 라이브러리 없이 직접 구현 (≈1.5KB). 단위 테스트: tests/unit/core.test.mjs

import { GEO } from '../config/constants.js';

const B32 = '0123456789bcdefghjkmnpqrstuvwxyz';
const DEC = Object.fromEntries([...B32].map((c, i) => [c, i]));
const M_PER_DEG = 111320;
const toRad = (d) => (d * Math.PI) / 180;

export function encode(lat, lng, precision = GEO.STORE_PRECISION) {
  let latMin = -90, latMax = 90, lngMin = -180, lngMax = 180;
  let hash = '', idx = 0, bit = 0, even = true;
  while (hash.length < precision) {
    if (even) {
      const mid = (lngMin + lngMax) / 2;
      if (lng >= mid) { idx = idx * 2 + 1; lngMin = mid; } else { idx = idx * 2; lngMax = mid; }
    } else {
      const mid = (latMin + latMax) / 2;
      if (lat >= mid) { idx = idx * 2 + 1; latMin = mid; } else { idx = idx * 2; latMax = mid; }
    }
    even = !even;
    if (++bit === 5) { hash += B32[idx]; bit = 0; idx = 0; }
  }
  return hash;
}

export function decodeBounds(hash) {
  let latMin = -90, latMax = 90, lngMin = -180, lngMax = 180, even = true;
  for (const ch of hash) {
    const v = DEC[ch];
    if (v === undefined) throw new Error(`invalid geohash: ${hash}`);
    for (let b = 4; b >= 0; b--) {
      const bit = (v >> b) & 1;
      if (even) { const mid = (lngMin + lngMax) / 2; if (bit) lngMin = mid; else lngMax = mid; }
      else { const mid = (latMin + latMax) / 2; if (bit) latMin = mid; else latMax = mid; }
      even = !even;
    }
  }
  return { latMin, latMax, lngMin, lngMax };
}

export function decodeCenter(hash) {
  const b = decodeBounds(hash);
  return { lat: (b.latMin + b.latMax) / 2, lng: (b.lngMin + b.lngMax) / 2 };
}

/** precision p 격자의 크기(도). 5p 비트를 경도→위도 순으로 번갈아 배분. */
export function cellSizeDeg(p) {
  const bits = 5 * p;
  return { lng: 360 / 2 ** Math.ceil(bits / 2), lat: 180 / 2 ** Math.floor(bits / 2) };
}

/**
 * 반경 R 원 전체가 "내 격자 + 이웃 8칸"(3×3) 안에 들어오는 가장 정밀한 precision.
 * 격자의 가장 짧은 변 ≥ R 이면 3×3 으로 충분하다. (고위도에서는 경도 폭이 줄어드는 점 반영)
 */
export function precisionForRadius(radiusM, latDeg, maxP = GEO.STORE_PRECISION) {
  for (let p = maxP; p >= 1; p--) {
    const c = cellSizeDeg(p);
    const latM = c.lat * M_PER_DEG;
    const poleward = Math.min(Math.abs(latDeg) + c.lat, 89);
    const lngM = c.lng * M_PER_DEG * Math.cos(toRad(poleward));
    if (Math.min(latM, lngM) >= radiusM) return p;
  }
  return 1;
}

const clampLat = (v) => Math.max(-89.9999, Math.min(89.9999, v));
const wrapLng = (v) => ((((v + 180) % 360) + 360) % 360) - 180;

/** 조회해야 할 geohash prefix 목록(최대 9개, 중복 제거). */
export function coverPrefixes(lat, lng, radiusM) {
  const precision = precisionForRadius(radiusM, lat);
  const c = cellSizeDeg(precision);
  const set = new Set();
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      set.add(encode(clampLat(lat + i * c.lat), wrapLng(lng + j * c.lng), precision));
    }
  }
  return { precision, prefixes: [...set] };
}

/** prefix 하나를 한 글자 더 긴 자식 prefix 32개로 쪼갠다(밀집 지역에서 상한에 걸린 칸을 더 잘게 조회할 때). */
export const childPrefixes = (p) => [...B32].map((c) => p + c);

/**
 * 상한(limit)에 걸린 prefix 만 자식으로 쪼개 다시 조회한다(1단계). 상한에 안 걸린 prefix 의 결과는 그대로 쓴다.
 * fetch(prefix) → 행 배열. 저장 정밀도(maxLen)에 이미 도달한 prefix 는 더 쪼갤 수 없어 그대로 둔다.
 * 반환: { rows, saturated } — saturated 는 더 쪼갤 수 없는데도 상한에 걸린 prefix 수(운영 지표).
 */
export async function queryWithSplit(fetch, prefixes, limit, maxLen) {
  const first = await Promise.all(prefixes.map(async (p) => ({ p, rows: await fetch(p) })));
  const rows = []; let saturated = 0; const more = [];
  for (const r of first) {
    if (r.rows.length < limit) { rows.push(...r.rows); continue; }
    if (r.p.length < maxLen) more.push(...childPrefixes(r.p)); else { rows.push(...r.rows); saturated += 1; }
  }
  if (more.length) {
    const got = await Promise.all(more.map(async (p) => ({ p, rows: await fetch(p) })));
    for (const g of got) { rows.push(...g.rows); if (g.rows.length >= limit) saturated += 1; }
  }
  return { rows, saturated };
}
