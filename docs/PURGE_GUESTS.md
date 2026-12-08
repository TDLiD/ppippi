# 게스트 일괄 정리 (`purge-guests`, v5.2.13)

게스트(익명) 계정과 그 기록을 Auth + Realtime Database 에서 한꺼번에 삭제합니다. **삭제는 되돌릴 수 없습니다.**

## 준비
1. Firebase 콘솔 → Realtime Database → ⋮ → **JSON 내보내기**(백업).
2. PowerShell, `functions/` 폴더에서:
```
$env:GOOGLE_APPLICATION_CREDENTIALS="C:\Users\user\Desktop\keys\ppippi-key.json"
$env:GCLOUD_PROJECT="ppippi-b67b0"
$env:FIREBASE_DATABASE_URL="https://ppippi-b67b0-default-rtdb.asia-southeast1.firebasedatabase.app"
```

## 1) 미리보기(아무것도 지우지 않음)
```
npm run purge-guests -- --older-than 30
```
대상 수·제외 수·샘플이 나오고, 삭제 명령이 `DELETE-<N>-GUESTS` 확인 문구와 함께 표시됩니다.

## 2) 실제 삭제
```
npm run purge-guests -- --older-than 30 --execute --confirm DELETE-<N>-GUESTS
```
삭제한 UID 목록(개인정보 없음)이 `purge-guests-<시각>.json` 으로 저장됩니다. 일부 실패하면 다시 실행하면 남은 것만 처리합니다.

## 대상 기준
- 이메일·로그인 제공업체가 없는 Auth 계정 + (Auth 는 없고 DB 프로필만 남은 찌꺼기)
- **제외**: 정식 가입(`usernames`/`accounts`에 있음), 관리자(클레임/명단), 이메일·구글 계정, 최근 N일 안에 활동한 계정
- `--older-than 0` 은 기간 조건 없이 전부(현재 접속 중인 게스트의 세션도 사라짐)
- 게스트의 채팅·친구·모임·위치·IP 기록 등은 관리자 센터의 회원 삭제와 같은 로직으로 함께 지워집니다.

## 주의
- 삭제 직후 사용 중이던 게스트는 다음 접속에 새 게스트로 시작합니다.
- 삭제 로직이 일부 노드를 전수 조사하므로 게스트가 수천 명이면 오래 걸립니다(소규모 전제).
- 끝나면 환경변수를 지우고 키 파일을 삭제/교체하세요.
