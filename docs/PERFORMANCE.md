# 성능 설계와 예산 (CPU / 메모리 / 네트워크)

## 측정값 (v1.0.0, 로컬 헤드리스 Chrome + 데모 백엔드)

| 항목 | 값 |
|---|---|
| 앱 전체 JS (모든 화면+두 백엔드 포함) | 93.5KB raw / **30KB gzip** (외부 SDK 제외) |
| CSS | 16KB raw / 4.5KB gzip |
| 초기 로드에 포함되는 것 | 셸 + 코어 + 현재 화면 1개 + 선택된 백엔드 1개. 지도·채팅·인박스·프로필·(firebase 또는 demo)는 필요할 때 지연 로딩 |
| 가상 사용자 1,500명 / 반경 20km | 화면 카드 **60개**(상한), DOM **907 노드**, JS 힙 **≈4MB** |
| 조회 1회 | 최대 9 prefix × 60 = 540건 읽기 (데모 지연 60~180ms 포함 106~120ms) |

> 실제 Firebase 지연/전송량은 아직 측정하지 않았습니다. `?debug` 로 접속하면 힙·DOM·마지막 조회 시간/행 수가 우하단(상단바 아래)에 표시됩니다.

## 설계 원칙 → 구현

| 위험 | 대책 | 위치 |
|---|---|---|
| 상시 리스너로 인한 대역폭/메모리 | 실시간 리스너 대신 **폴링 + 1회성 get** (30초, 숨김 탭 중지, 실패 시 지수 백오프+지터, 최대 4분) | `services/nearby.js` |
| 동시 요청 폭주/낡은 응답 | in-flight 가드, `reqId` 로 오래된 응답 폐기, 수동 새로고침 3초 제한 | `services/nearby.js` |
| N+1 읽기 | 카드 정보를 `locations` 에 비정규화 → 사용자 수와 무관하게 쿼리 ≤ 9회 | `backend/firebase.js` |
| 쿼리 결과 폭발 | prefix 당 `limitToFirst(60)`, 화면/상태 상한 60명 | `constants.js` |
| 불필요한 렌더 | 결과 서명(sig) 비교로 변화 없으면 store 미갱신, store 마이크로태스크 배치, 뷰 rAF 배치 | `nearby.js`, `store.js`, `throttle.js` |
| 리스트 DOM 비용 | 키 기반 `reconcile`(노드 재사용·최소 이동), 값이 같으면 DOM 미접촉, `content-visibility:auto` | `utils/dom.js`, `components.css` |
| 배터리/GPS | `enableHighAccuracy:false`, 150m 이상 이동 시에만 반영, 탭 숨김 시 watch 해제 | `services/location.js` |
| 쓰기 비용 | 격자 변경(≥60초 간격)/카드 변경/4분 하트비트일 때만 업로드, 숨김 탭은 업로드 안 함, 종료 시 서버 `onDisconnect` 로 자동 삭제 | `services/presence.js` |
| 초기 로딩 | 뷰·백엔드·지도 라이브러리 지연 로딩, 빌드 없는 ES 모듈 | `routes.js`, `loader.js` |
| 지도 메모리 | Leaflet 캔버스 렌더러, 마커 재사용·60개 상한, 화면 이탈 시 `map.remove()` | `views/map.js` |
| 채팅 메모리 | 최근 50개 구독, DOM 200개 상한, 이탈 시 구독 해제 | `views/chat.js` |
| 토스트/오류 폭주 | 토스트 최대 3개, 전역 오류 알림 5초 제한 | `toast.js`, `main.js` |

## 튜닝 방법

모든 수치는 `src/js/config/constants.js` 에 모여 있습니다(`POLL`, `LIMITS`, `GEO`, `PRESENCE`, `LOC`). 사용자가 늘면 우선 `POLL.BASE_MS` 와 `GEO.PER_CELL_LIMIT` 를 조정하세요.

## 첫 Firebase 연결 시 점검 목록

1. 로그인 후 콘솔 *Realtime Database → 데이터* 에 `users/{uid}`, `locations/{uid}` 가 생기는지(위치 노드에 **좌표가 없고 `g` 6자리만** 있는지).
2. 탭을 닫으면 `locations/{uid}` 가 사라지는지(`onDisconnect`).
3. 두 계정으로: 인사 → 수락 → 채팅이 되는지, 차단 후 인사가 거부되는지.
4. 규칙 시뮬레이터로 타인의 `users/{uid}` 쓰기, 비멤버의 `messages` 읽기가 거부되는지.
5. `?debug` 의 조회 시간·행 수, 콘솔의 *사용량* 탭(다운로드 바이트)을 확인.
6. 규칙 로그에 `Index not defined` 경고가 없는지(`locations` 의 `g`, `userChats/$uid` 의 `t` 인덱스는 규칙에 포함됨).

## 무료(Spark) 플랜 감각

동시 접속 100, 저장 1GB, 월 다운로드 10GB. 폴링 방식은 사용자 1명이 30초마다 최대 540건(최악)을 읽으므로, 동시 사용자가 늘면 다운로드가 먼저 한계에 닿습니다. `PER_CELL_LIMIT`·폴링 주기 조정 또는 유료(Blaze) 전환을 검토하세요.
