# 배포·설정 가이드 (v3.14.0 ~ v3.18.0)

코드는 모두 정적 파일(GitHub Pages) + Firebase RTDB/Auth 구조이며, 아래 **콘솔 작업은 직접** 해야 동작합니다. 이 환경에서는 실제 Firebase에 접속할 수 없어 데모 모드(단위+e2e)로만 검증했습니다.

## 0. 공통: 규칙 배포 (필수)
`firebase/database.rules.json` 이 이번 버전에서 바뀌었습니다(pv, pushTokens, 운영자 노드, calls/callInbox).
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

## 배포 체크리스트
1. 로컬 `npm test` + 데모 e2e 통과 확인
2. 규칙 시뮬레이터 확인 → `firebase deploy --only database`
3. (선택) functions 배포: `firebase deploy --only functions` (Blaze)
4. GitHub 에 커밋·푸시 → Pages 반영 후 `?v=` 캐시 갱신 확인(우측 상단 버전 v3.18.0)
5. 실기기: 전화 인증(테스트 번호) → 설치 → 알림 → 운영자 계정 → 추천 → 음성 통화

## 이 환경에서 검증하지 못한 것
Firebase Phone Auth 실제 SMS/reCAPTCHA, FCM 푸시 수신, 커스텀 클레임·규칙 실동작, 실제 두 기기 간 WebRTC/TURN, iOS 설치/푸시.
