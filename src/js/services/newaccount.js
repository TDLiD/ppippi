// 신규 계정 안전 제한 (v5.7.0). 사기·스팸 계정은 대부분 가입 직후 대량 인사/외부 연락처 유도를 한다.
// 클라이언트 정책이므로 변조된 클라이언트는 우회할 수 있다 → 서버(Rules/Functions) 강제는 별도 과제.
import { NEWBIE } from '../config/constants.js';

/** 프로필 생성 시각(c)이 있고 24시간 이내이면 신규. c 가 없으면(데모·구버전) 제한하지 않는다. */
export function isNewAccount(profile, now = Date.now()) {
  const c = Number(profile?.c);
  return Number.isFinite(c) && c > 0 && now - c < NEWBIE.WINDOW_MS;
}
/** 신규 계정이 가입 후 보낸 인사 수(sentWaves: uid → 시각) */
export function wavesSinceJoin(profile, sentWaves = {}) {
  const c = Number(profile?.c) || 0;
  return Object.values(sentWaves).filter((ts) => Number(ts) >= c).length;
}
export const newbieWaveLeft = (profile, sentWaves, now = Date.now()) => (isNewAccount(profile, now) ? Math.max(0, NEWBIE.MAX_WAVES - wavesSinceJoin(profile, sentWaves)) : Infinity);
