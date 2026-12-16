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
  optimistic: false, // v5.2.3: 캐시 프로필로 먼저 그린 상태(서버 확인 전)
  early: false, // v4.1.0: 백엔드 준비 전에 시작 화면을 먼저 보여 주는 중(버튼은 잠깐 비활성)
  error: '',
  backendKind: '',
  user: null, // {uid, name, anonymous}
  dailyPool: [], dailyPoolAt: 0, // v3.17.0: 추천 후보 풀(전체 접속자 — 반경 밖 사람도 포함)
  safety: { trusted: [], trip: null }, alerts: [], checkins: {}, myCheckin: 0, attend: { days: [], adj: { pa: 0, lv: 0 }, loaded: false, err: false }, aff: { n: 0, w: {}, passed: {} }, evRev: {}, // v3.20.0: 안전 연락처·진행 중 약속 / 받은 안전 알림
  call: null, incomingCall: null, // v3.18.0: 진행 중 통화 / 수신 전화
  dailyTick: 0, // v3.17.0: 오늘의 추천 처리 변경 알림용
  isAdmin: false, // v3.16.0: 운영자 클레임(규칙이 최종 방어선, 이 값은 화면 표시용)
  profile: null, // {n, e, b, i}
  me: null, // {lat, lng, acc, source}  ← 정확한 좌표는 메모리에만 존재, 서버로 보내지 않음
  locStatus: 'idle',
  locError: '',
  radius: DEFAULT_RADIUS_M,
  visible: true,
  guestGate: null, // 게스트가 제한된 기능을 누르면 {why, at} → 가입 안내 시트
  ghostUntil: 0, // 시간 제한 고스트의 해제 시각(ms), 0 = 직접 끌 때까지
  nearby: [],
  nearbyStatus: 'idle',
  nearbyError: '',
  updatedAt: 0,
  waves: [], // 받은 인사
  chats: [], // 채팅방 요약
  blocked: [],
  trust: null, trustTx: [], trustWarns: [], trustNotes: [], trustAppeals: {}, trustPolicy: null, trustPub: {}, // v5.6.0 신뢰·평판(읽기 전용 미러)
  sentWaves: {}, // {uid: timestamp}
  online: true,
  invites: [], countryPick: '', countryCounts: [], // v3.5.0: 국가별 전체 목록에서 칩으로 고른 국가 / 국가별 인원
  filters: { fresh: 'any', lang: '', interest: '', active: false, country: '', purpose: '', verified: false }, // 근처 필터
  sort: 'closest', // 근처 정렬: closest | recommended | interests | recent
  // ───── v3.3.2: 국가별 접속자 ─────
  scope: 'nearby', // 목록 범위: nearby(내 주변) | country(국가별 접속자 — 위치 권한 불필요)
  country: 'ALL', // 국가별 목록의 조회 국가: 'ALL' 또는 ISO alpha-2
  countryUsers: [], // 접속자(거리 없음)
  nearOnline: [], // v6.0.2: 같은 나라에서 접속 중이지만 위치를 올리지 않은 사람(거리 목록 밖)
  locPub: null, // v6.0.2: 내 위치 게시 상태 { st: ok|manual|nogps|ghost|error, at, err }
  countryStatus: 'idle', // idle | loading | refreshing | ok | error
  countryError: '',
  countryAt: 0,
  // ───── v2 ─────
  friends: [], // [{uid, n, e, t, f?}]
  friendRequests: [], // 받은 요청 [{from, n, e, t}]
  outgoingReq: {}, // 보낸 요청(로컬 기록) {uid: {n, e, t}} — 서버는 받는 사람 기준 키라 보낸 목록을 조회할 수 없다
  account: null, // 이메일 가입 계정 정보 {id, email} (본인만 읽을 수 있는 accounts/{uid})
  friendShares: {}, // 친구가 나에게 공유 중인 위치 {uid: {la, lo, t, x, a?}}
  share: { m: 'off', x: 0 }, // 내 위치 공유 상태: m = off | on | paused | ghost, x = 만료 시각(ms, -1 = 중지할 때까지)
});
