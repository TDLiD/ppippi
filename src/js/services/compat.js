// 설명 가능한 호환성 점수 (규칙 기반, 외부 AI 호출 없음, 모든 계산은 이 기기에서).
//
// 입력은 "상대가 스스로 공개한" 필드뿐이다: 관심사(i), 언어(l), 활동 상태(s, 만료 전), 거리(대략).
// 쓰지 않는 것: 성별/나이/민족/종교 등 보호 특성, 개인 메시지, 정밀 위치 기록.
//
// 구성요소와 초기 가중치(COMPAT_WEIGHTS)
//   interests 30 · activity 20 · mutual 15 · language 10 · social 15 · distance 10
// 데이터가 양쪽 모두에 없는 요소(현재 mutual/social: 친구 그래프·선호 유형 필드가 아직 없음)는
// 제외하고 남은 가중치로 정규화한다 — 없는 데이터를 0점이나 가짜 점수로 채우지 않는다.
// reasons 에는 "양쪽이 공통으로 가진 것"만 담는다(상대의 비공개 선호는 드러나지 않음).
import { COMPAT_WEIGHTS, STATUS_BY_ID } from '../config/constants.js';

const csv = (v) => String(v || '').split(',').filter(Boolean);

function activeStatus(p, now) {
  if (!p.s || !STATUS_BY_ID[p.s]) return null;
  if (typeof p.sx === 'number' && p.sx > 0 && p.sx <= now) return null; // 만료
  return STATUS_BY_ID[p.s];
}

/**
 * @param me     { i, l, s, sx }
 * @param other  { i, l, s, sx, dist }
 * @param ctx    { radius, now, weights }
 * @returns {{ score:number, confidence:number, reasons:Array<{k:string, n?:number}>, parts:object }}
 */
export function compatibility(me, other, ctx = {}) {
  const w = { ...COMPAT_WEIGHTS, ...(ctx.weights || {}) };
  const now = ctx.now ?? Date.now();
  const parts = {}; // 요소 → 0..1 (데이터 있을 때만)
  const reasons = [];

  const mi = csv(me.i); const oi = csv(other.i);
  if (mi.length && oi.length) {
    const common = mi.filter((x) => oi.includes(x));
    const union = new Set([...mi, ...oi]).size;
    parts.interests = common.length / union; // 자카드 유사도
    if (common.length) reasons.push({ k: 'interest', n: common.length, ids: common });
  }

  const ml = csv(me.l); const ol = csv(other.l);
  if (ml.length && ol.length) {
    const common = ml.filter((x) => ol.includes(x));
    parts.language = common.length ? 1 : 0;
    if (common.length) reasons.push({ k: 'language', n: common.length, ids: common });
  }

  const ms = activeStatus(me, now); const os = activeStatus(other, now);
  if (ms && os && ms.open && os.open) {
    parts.activity = me.s === other.s ? 1 : 0.4; // 같은 활동이면 만점, 둘 다 만날 의향이면 부분 점수
    reasons.push({ k: me.s === other.s ? 'sameStatus' : 'bothOpen', id: other.s });
  } else if (os?.open) {
    // 상대만 만날 의향을 밝힘: 내 상태가 없으면 활동 요소는 제외하되 "지금 가능"은 이유로 안내
    reasons.push({ k: 'openNow', id: other.s });
  }

  if (typeof other.dist === 'number' && ctx.radius > 0) {
    parts.distance = Math.max(0, Math.min(1, 1 - other.dist / ctx.radius));
    if (other.dist <= 1500) reasons.push({ k: 'close' });
  }

  let sum = 0; let total = 0; let all = 0;
  for (const k of Object.keys(w)) {
    all += w[k];
    if (parts[k] == null) continue;
    sum += w[k] * parts[k];
    total += w[k];
  }
  const score = total > 0 ? Math.round((sum / total) * 100) : 0;
  return { score, confidence: all > 0 ? total / all : 0, reasons: reasons.slice(0, 4), parts };
}

/**
 * 다양성: 같은 첫 번째 관심사로 연속되지 않게 라운드로빈 섞기(점수 순서는 대체로 유지).
 * 점수 차가 gap 이내인 후보끼리만 자리를 바꾼다.
 */
export function diversify(items, key, gap = 5, window = 3) {
  const out = [];
  const rest = [...items];
  while (rest.length) {
    const head = rest[0];
    const last = out.slice(-1)[0];
    let pickIdx = 0;
    if (last && key(last) && key(last) === key(head)) {
      const alt = rest.slice(1, 1 + window).findIndex((x) => key(x) !== key(head) && head.compat.score - x.compat.score <= gap);
      if (alt >= 0) pickIdx = alt + 1;
    }
    out.push(rest.splice(pickIdx, 1)[0]);
  }
  return out;
}
