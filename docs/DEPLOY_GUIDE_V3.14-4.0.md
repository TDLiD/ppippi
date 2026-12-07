# 배포·설정 가이드 (v3.14.0 ~ v4.0.0)

코드는 모두 정적 파일(GitHub Pages) + Firebase RTDB/Auth 구조이며, 아래 **콘솔 작업은 직접** 해야 동작합니다. 이 환경에서는 실제 Firebase에 접속할 수 없어 데모 모드(단위+e2e)로만 검증했습니다.

## 0. 공통: 규칙 배포 (필수)
`firebase/database.rules.json` 이 이번 버전에서 바뀌었습니다(pv, pushTokens, 운영자 노드, calls/callInbox, **events, eventJoin, alerts, checkins, users/online/locations 의 q · m**).
```
firebase deploy --only database
```
배포 전 Firebase 콘솔 → Realtime Database → 규칙 → **규칙 시뮬레이터**로 아래 항목을 먼저 확인하세요.
- 일반 사용자가 `reports` 를 읽으면 거부, `moderation/{uid}` 쓰기 거부
- 본인이 아닌 uid 로 `pv:true` 쓰기 거부 / 전화 인증 없는 계정의 `pv:true` 거부
- 같은 대화방 참여자가 아닌 사용자가 `calls/{chatId}` 읽기 거부

## 1. v3.14.0 전화 인증
1. Authentication → Sign-in method → **전화** 사용 설정
2. Authentication → Settings → 승인된 도메인에 `tdlid.github.io` 추가
3. SMS 지역 정책에서 인도네시아(+62)·한국(+82) 등 허용, 요금제/SMS 한도 확인(SMS는 유료일 수 있음)
4. 테스트 전화번호(콘솔 "테스트용 전화번호")로 먼저 시험
5. 선택: `PHONE.REQUIRE_FOR_WAVE = true` 로 인증 전 인사 차단

## 2. v3.15.0 설치·알림
- 설치 버튼/알림 켜기는 설정 없이 동작(HTTPS 필요 — GitHub Pages OK).
- 앱이 닫혀 있을 때 푸시(선택): 콘솔 → 프로젝트 설정 → 클라우드 메시징 → 웹 푸시 인증서 → 공개 키를 `PUSH.VAPID_KEY` 에 입력, Blaze 요금제에서 `functions/` 배포(`pushOnMessage`, `pushOnWave`).
- iOS 는 홈 화면에 설치한 PWA(iOS 16.4+)에서만 웹 푸시 가능.

## 3. v3.16.0 운영자 화면
- 운영자 지정(서비스 계정이 있는 환경에서 1회): `admin.auth().setCustomUserClaims('<UID>', { admin: true })` 후 해당 계정 재로그인.
- 운영자 화면: 프로필 탭 → "운영자 화면 열기"(`#/admin`). 일반 계정은 접근해도 규칙이 막습니다.
- 정지(suspended) 사용자의 인사·요청 차단은 아직 규칙에 연결되지 않음(목록 노출 제한만).

## 4. v3.17.0 매일 추천
- 설정 불필요. 추천 기록은 기기(localStorage)별.

## 5. v3.18.0 음성 채팅
- 규칙 배포 필수. **TURN 서버 권장**(`VOICE.ICE_SERVERS`). 없으면 일부 네트워크에서 연결 실패.
- 실기기 2대(서로 다른 네트워크)로 발신/수신/거절/끊기 확인.

## 6. v3.19.0 동네 모임
- 규칙 `events`(g·h 인덱스), `eventJoin`. 참여가 승인되면 모임 그룹 대화방 초대(`invites`)로 들어갑니다(최대 8명).
- 시뮬레이터 확인: 주최자가 아닌 사용자가 `eventJoin/{id}/{uid}` 를 's:ok' 로 쓰기 거부, 타인 이름으로 신청 거부.
- 한계: 지난 모임은 목록에서만 숨김(서버 자동 삭제 없음).

## 7. v3.20.0 도착·귀가 알림, SOS
- 규칙 `alerts/{받는이}/{id}`: 보내는 사람은 **서로 친구**여야 하고 받는 사람만 읽고 지울 수 있음. 시뮬레이터로 친구 아닌 uid → 거부 확인.
- 한계: 귀가 지연(약속+3시간) 판단과 자동 도착 감지는 **앱이 열려 있을 때만** 동작(서버 함수 없음). 연타 방지(SOS 30초)는 클라이언트에서만 적용. 앱이 닫혀 있을 때의 푸시 도착은 v3.15 푸시 설정(functions)에 알림 트리거를 추가해야 함(미구현).

## 8. v3.21.0 안부 확인
- 규칙 `checkins/{uid}`: 본인만 쓰기, 친구(차단 제외)만 읽기. 알림 종류 `fine` 추가.
- 친구가 며칠째 소식이 없는지는 **보는 사람의 화면**에서 마지막 시각을 비교해 표시합니다(서버 판단 없음).

## 9. v3.22.0 큰 글씨 · 간단 모드 / v3.23.0 질문 카드
- 둘 다 설정 불필요. 글자 크기·간단 모드는 기기별(localStorage). 질문 카드는 `users/online/locations` 의 `q`("q3|답변") 로 공개되며, 규칙이 형식(`q1~q5|…`, 60자 이하)을 검사합니다.

## 10. v3.24.0 상단 '내 정보' 칩 · 시작 화면 · 회전 갤러리
- 설정·규칙 변경 없음(화면만 변경). 홍보 사진을 더 넣으려면 `assets/img/` + `welcome.js` 의 `CARDS` 배열 + i18n `promo.<id>.t/d`.

## 배포 체크리스트
1. 로컬 `npm test` + 데모 e2e 통과 확인
2. 규칙 시뮬레이터 확인 → `firebase deploy --only database`
3. (선택) functions 배포: `firebase deploy --only functions` (Blaze)
4. GitHub 에 커밋·푸시 → Pages 반영 후 `?v=` 캐시 갱신 확인(우측 상단 버전 v3.24.0)
5. 실기기: 전화 인증(테스트 번호) → 설치 → 알림 → 운영자 계정 → 추천 → 음성 통화 → 모임 신청/승인 → 안전 약속·SOS(친구 2대) → 안부 확인

## 이 환경에서 검증하지 못한 것
Firebase Phone Auth 실제 SMS/reCAPTCHA, FCM 푸시 수신, 커스텀 클레임·규칙 실동작, 실제 두 기기 간 WebRTC/TURN, 모임·알림·안부의 실제 규칙 동작(시뮬레이터 확인 필요), iOS 설치/푸시.

## v4.0.0 (매칭 2.0 · 메시지 안전 · 시간 제한 고스트)
- 규칙: `users/online/locations` 에 `m`(목적|시간대, 40자 이하) 검증이 추가되고, **`emailIdx/$hash`**(이메일 중복 확인 색인: 로그인한 누구나 읽기, 본인 uid 로 1회만 쓰기)가 새로 생겼음 → **`firebase deploy --only database` 필요**. 배포 전에 시뮬레이터에서 `m` 에 41자 문자열을 쓰면 거부되는지 확인하세요.
- 새 설정/서버 작업은 없습니다. 취향 학습(`aff.<uid>`)·패스 기록·메시지 점검·고스트 만료는 모두 **이 기기 안에서만** 동작합니다(서버에 보내지 않음).
- 이미지: 쓰이지 않던 `assets/img/ppippi-hero.jpg·.webp` 를 저장소에서 제거했습니다. PC 폴더에 남아 있으면 직접 삭제하세요.
- 묶음 만들기: `bash scripts/pack.sh` (`.git` 포함 시 실패).
