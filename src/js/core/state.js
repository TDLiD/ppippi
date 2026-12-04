import { createStore } from './store.js';
import { DEFAULT_RADIUS_M } from '../config/constants.js';

/**
 * 앱 전역 상태 (싱글턴).
 * phase: boot | signedOut | needProfile | ready | error
 * locStatus: idle | asking | ok | denied | unavailable
 * nearbyStatus: idle | loading | refreshing | ok | error
 */
export const store = createStore({
  phase: 'boot',
  error: '',
  backendKind: '',
  user: null, // {uid, name, anonymous}
  profile: null, // {n, e, b, i}
  me: null, // {lat, lng, acc, source}  ← 정확한 좌표는 메모리에만 존재, 서버로 보내지 않음
  locStatus: 'idle',
  locError: '',
  radius: DEFAULT_RADIUS_M,
  visible: true,
  nearby: [],
  nearbyStatus: 'idle',
  nearbyError: '',
  updatedAt: 0,
  waves: [], // 받은 인사
  chats: [], // 채팅방 요약
  blocked: [],
  sentWaves: {}, // {uid: timestamp}
  online: true,
  filters: { fresh: 'any', lang: '', interest: '', active: false }, // 근처 필터
  sort: 'closest', // 근처 정렬: closest | recommended | interests | recent
  // ───── v2 ─────
  friends: [], // [{uid, n, e, t, f?}]
  friendRequests: [], // 받은 요청 [{from, n, e, t}]
  outgoingReq: {}, // 보낸 요청(로컬 기록) {uid: {n, e, t}} — 서버는 받는 사람 기준 키라 보낸 목록을 조회할 수 없다
  friendShares: {}, // 친구가 나에게 공유 중인 위치 {uid: {la, lo, t, x, a?}}
  share: { m: 'off', x: 0 }, // 내 위치 공유 상태: m = off | on | paused | ghost, x = 만료 시각(ms, -1 = 중지할 때까지)
});
