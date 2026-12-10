# PPIPPI 현재 상태 · 단일 기준 문서 (v5.9.1, 2026-12-10)

이 문서가 최신 기준입니다. 과거 버전 문서(V1~V4, ROADMAP 등)의 "미완료" 표기는 이 문서와 다르면 이 문서를 따릅니다.

## 1. 외부 검토(2026-12-10)에 대한 판정

| 지적 | 사실 확인 | 이번 처리 |
|---|---|---|
| 위치(locations)·접속자(online)를 로그인 회원 누구나 통째로 읽을 수 있음 | 사실 | **규칙 수정**: 격자 prefix(3자 이상) + limitToFirst ≤ 60 쿼리만, 접속자는 상위 200 쿼리만 허용. 앱의 실제 쿼리는 이 범위 안 |
| 사진이 검수 전에 공개됨 | 사실 | **게이트 추가**: `settings/public/photoGate=true` 이면 운영자 승인(photoReview=ok) 사진만 남에게 보임. 기본은 꺼짐(기존 동작) |
| 메시지 위험 탐지가 클라이언트에만 있음 | 사실 | **규칙으로 서버 강제(일부)**: 가입 24시간 이내 계정은 링크·전화·SNS·이메일 문구 전송 거부. 가입 시각(users/c)은 위조·변경 불가 |
| 모임 정원 초과 가능 | 부분 사실(승인 수를 화면의 옛 값으로 계산) | **수정**: 승인 목록으로 다시 세어 정원 검사 + 규칙에서 정원 도달 시 승인 기록 거부 |
| 연령 확인이 자기 확인뿐 | 사실 | 보류(아래 4번) |
| Cloud Functions 미배포 / FCM·TURN 미설정 / Storage 전환 / 공식 규칙 테스트 미실행 | 사실 | 보류(아래 4번) |
| 약관 초안 | 사실(문서에 초안 표시) | 법률 검토 필요(아래 4번) |

## 2. 배포 전 반드시 할 일 (규칙 변경은 서버에 올려야 적용됨)
1. PC에서 `npm run test:rules` (공식 Emulator). v5.9 규칙 테스트가 모두 통과해야 합니다. 이 샌드박스에서는 Emulator를 받을 수 없어 근사 시뮬레이터(`npm run test:rules-sim`)로만 확인했습니다.
2. 통과하면 `firebase deploy --only database` 로 규칙 배포. **앱 코드(v5.9.0)를 먼저 올리고 규칙을 나중에 올리세요.** (앱의 기존 쿼리는 새 규칙을 이미 만족하지만, 순서를 지키면 오래된 화면이 한동안 남아도 안전합니다.)
3. 배포 직후 두 계정으로 「내 주변」이 보이는지, 「접속자(국가별)」가 보이는지 확인. 안 보이면 이전 규칙(`git revert` 후 재배포)으로 되돌립니다.
4. 사진 게이트는 별도 단계: `cd functions && npm run approve-existing-photos -- --dry-run` → 건수 확인 → `npm run approve-existing-photos` → Firebase 콘솔에서 `settings/public/photoGate = true`. (순서를 바꾸면 기존 회원 사진이 모두 사라집니다.)

## 3. 이번에 해결되지 않는 한계 (코드로 보이는 그대로)
- 위치 조회는 여전히 클라이언트가 격자 prefix로 직접 읽습니다. 규칙으로 **한 번에 읽는 양과 범위**는 제한했지만, 로그인 회원이 인접 격자를 반복 조회하는 것(스크래핑)은 막지 못합니다. 막으려면 서버 API(속도 제한·감사 로그)가 필요합니다 → Blaze 필요.
- 메시지 서버 검사는 규칙 정규식이라 전각 문자·띄어쓰기 변형·0폭 문자 등 우회가 가능합니다. 반복 스팸 탐지·위험도 점수는 서버 코드 없이는 불가능합니다.
- 신규 계정 인사(wave) 5회 제한은 여전히 클라이언트 검사만입니다.

## 4. Spark 요금제에서 할 수 없어 보류한 항목
| 항목 | 이유 | 현실적 대안 |
|---|---|---|
| 위치 검색 서버 API, 사용량 제한, 감사/이상 탐지 | Cloud Functions 필요 | Blaze 전환 또는 로컬/GitHub Actions 관리 도구 |
| App Check | reCAPTCHA/Play Integrity 키 설정과 콘솔 적용 필요 | 콘솔에서 키 발급 후 앱 초기화 코드 추가(별도 작업) |
| 메시지 위험도 서버 점수, 스팸 자동 제한 | 서버 코드 필요 | 위 규칙 + 관리자 신고 처리 |
| 사진 Storage 전환 | 새 Cloud Storage 버킷은 Blaze 필요 | RTDB Base64 유지(60KB 제한), 승인 게이트로 보완 |
| FCM 푸시 | 서버 발송 + VAPID 키 필요 | VAPID 키 발급 후 constants에 입력(키는 공개키라 저장소 가능) |
| 음성통화 TURN | TURN 서버(비용/자격증명) 필요 | 유료 TURN 서비스 계약 후 `constants.VOICE.ICE_SERVERS` 에 추가 |
| 연령·본인 확인 | 외부 인증 서비스(비용·법적 요건) | 생년월일 입력 UI + 약관 동의는 가능하지만 검증은 아님 |
| 약관·개인정보 | 법률 자문 필요(UU PDP, 국외 이전, 위치정보) | 자문 후 `src/js/config/legal.js` 갱신 |

## 5. 운영 상태 점검표
- 뉴스 캐시: GitHub Actions `refresh-news` (Secrets 두 개 필요) 또는 PC `functions/scripts/refresh-news.bat`
- 규칙 테스트: `npm run test:rules-sim` 통과 · `npm run test:rules` **PC에서 미실행**
- Cloud Functions: 코드 존재, 미배포(Spark)
