# 아키텍처 (v1.0)

## 한눈에 보기

```
 index.html ─ main.js ─┬─ core/router ── routes.js ──▶ ui/views/*  (지연 로딩)
                       ├─ core/app (오케스트레이터) ──┬─ services/nearby    (근처 조회 엔진: 폴링/백오프/디듀프)
                       │      ▲ actions               ├─ services/presence  (내 격자 업로드: 조건부/하트비트)
                       │      │                       ├─ services/location  (geolocation: 저정밀/탭 숨김 시 중지)
   ui/views ── store ──┘      └──────────────────────▶└─ services/backend/{firebase|demo}  ← 같은 인터페이스
```

- **뷰는 백엔드를 모른다.** 뷰 → `actions`(core/actions.js) → `app.js` → `backend`. 백엔드 교체(Supabase 등)는 `services/backend/` 에 구현체 1개 추가로 끝납니다.
- **상태는 한 곳**(`core/state.js`). 뷰는 필요한 키만 구독하고 rAF 로 배치 렌더합니다.
- **화면 추가** = `ui/views/xxx.js`(`mount(root, params) → {unmount}`) + `routes.js` 1줄.

## Backend 계약 (firebase.js / demo.js 공통)

| 영역 | 메서드 |
|---|---|
| 인증 | `onAuth(cb)`, `signInGoogle()`, `signInGuest()`, `signOut()` |
| 프로필 | `getMyProfile(uid)`, `saveProfile(uid, profile, isNew)`, `deleteMyData(uid)` |
| 위치 | `publishLocation(uid, geohash, card)`, `removeLocation(uid)`, `queryNearby(lat, lng, radiusM)` |
| 인사 | `sendWave(to, from, card)`, `onWaves(uid, cb)`, `acceptWave(me, from)`, `declineWave(me, fromUid)` |
| 채팅 | `onChats(uid, cb)`, `onMessages(chatId, cb, onError)`, `sendMessage(chatId, uid, text, peerUid)` |
| 안전 | `onBlocks(uid, cb)`, `block(uid, target)`, `report({by,target,why})` |

`on*` 계열은 **구독 해제 함수**를 반환합니다.

## 데이터 모델 (Realtime Database)

| 경로 | 값 | 비고 |
|---|---|---|
| `users/{uid}` | `{n 닉네임, e 아바타, b 소개, i 관심사(쉼표 id), c 가입시각}` | 본인만 쓰기, 로그인 사용자 읽기 |
| `locations/{uid}` | `{g geohash6, t 서버시각, n, e, b, i}` | **카드 정보를 비정규화** → 목록에 N+1 읽기 없음. 연결이 끊기면 `onDisconnect` 로 자동 삭제 |
| `waves/{to}/{from}` | `{n, e, t}` | 받는 사람만 읽기. 같은 상대에게 10분에 1번 |
| `blocks/{uid}/{target}` | `true` | 차단하면 상대의 인사 쓰기가 Rules 에서 거부됨 |
| `chats/{a_b}` | `{a 수락자, f 요청자, members{uid:true}, t}` | 상대가 먼저 인사(wave)해야만 생성 가능(Rules 검증) |
| `messages/{chatId}/{id}` | `{u, x(≤500자), t}` | 멤버만 읽기/쓰기, 수정·삭제는 작성자만 |
| `userChats/{uid}/{chatId}` | `{w 상대uid, n, e, l 마지막메시지, t}` | 채팅 목록용 요약, `t` 인덱스 |
| `reports/{id}` | `{by, target, why, t}` | 쓰기 전용(읽기 불가) |

## 위치 조회 알고리즘

1. 내 위치(정확한 좌표)는 **메모리에만** 둡니다. 서버에는 `geohash` 6자리(≈1.2km×0.6km)만 올립니다.
2. 반경 R 을 받으면, **격자의 짧은 변 ≥ R** 인 가장 정밀한 precision `p` 를 고르고(고위도 경도 폭 감소 반영), 내 격자+이웃 8칸(최대 9개 prefix)을 구합니다 → `coverPrefixes()`.
3. prefix 마다 `orderByChild('g').startAt(p).endAt(p+'').limitToFirst(60)` 을 **병렬 1회성 get**.
4. 클라이언트에서 격자 중심 기준 거리로 정리(오차 슬랙 700m) → 거리순 상위 60명만 유지.
5. 표시 거리는 `1km 이내 / 약 N km` 로만 보여줍니다.

**검증:** 10개 지점(적도·고위도·날짜변경선·극 근처) × 7개 반경 × 400개 무작위 점, 총 28,000개 점에서 prefix 누락 0건 (`tests/unit/core.test.mjs`).

## 보안/프라이버시 모델과 알려진 한계 (v1.0)

설계 근거: 정밀 거리나 반경 필터를 노출한 위치 기반 앱들에서 삼변측량으로 위치가 특정된 사례가 있었습니다(`docs/BENCHMARKS.md`). 그래서 **서버가 거리 계산 결과를 돌려주지 않고**, 정확한 좌표를 저장하지 않으며, 거리를 거칠게 표시합니다.

한계 (솔직하게):
- `locations` 는 로그인 사용자 누구나 전체를 읽을 수 있습니다(Realtime DB 의 쿼리 방식 한계). 노출되는 정보는 **약 1km 격자 + 카드 정보**까지입니다. 격자 코드 자체는 숨길 수 없습니다. 강화하려면 Cloud Functions 로 조회를 대행(`docs/ROADMAP.md`).
- 위치 스푸핑으로 다른 지역을 "방문"하며 격자 단위 분포를 볼 수는 있습니다(격자보다 정밀해지지는 않음).
- 익명 로그인은 계정 생성이 쉬워 남용 가능 → App Check/가입 제한/서버 모더레이션이 필요합니다(로드맵).
- 신고(`reports`)는 쌓이기만 하며 자동 처리 로직은 없습니다.
- 서버 시각과 기기 시각 차이는 15분 `STALE_MS` 로 흡수합니다.
- **Rules 와 Firebase 백엔드는 실제 Firebase 프로젝트/에뮬레이터에 연결해 실행해 보지 않았습니다.** (JSON 유효성과 핵심 노드·상수 일치만 자동 테스트) 첫 연결 때 `docs/PERFORMANCE.md` 의 점검 목록으로 확인해 주세요.

## 확장 지점

- 새 화면: `ui/views/` + `routes.js`
- 새 백엔드: `services/backend/xxx.js` 구현 후 `backend/index.js` 에 선택 로직 추가
- 모임/이벤트, 사진, 알림, 다국어: `docs/ROADMAP.md`
