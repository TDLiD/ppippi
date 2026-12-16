# 안드로이드 APK 만들기 (지인 배포용)

ppippi 는 웹앱(PWA)이라서 APK 는 "사이트를 앱 모양으로 띄우는 껍데기(TWA)"입니다. 웹을 고치면 앱에도 바로 반영됩니다(APK 재빌드 불필요).

## 사전 준비
1. 최신 코드를 GitHub 에 push 해서 https://tdlid.github.io/ppippi/ 에 반영(마스커블 아이콘 포함 매니페스트가 올라가야 함).
2. 휴대폰 크롬에서 위 주소를 열어 정상 동작 확인.

## 방법 A — PWABuilder (설치 없음, 권장)
1. PC 크롬에서 https://www.pwabuilder.com 접속 → 주소 `https://tdlid.github.io/ppippi/` 입력 → Start.
2. 점수 화면에서 **Package for stores → Android → Generate Package**.
3. 설정(처음 값 그대로 두고 아래만 확인):
   - Package ID: `io.github.tdlid.ppippi`
   - App name: `ppippi` / Launcher name: `ppippi`
   - App version: `1.0.0` / version code: `1` (다음 빌드부터 숫자 +1)
   - Signing key: **Create new**
4. Download → zip 압축 해제 → `.apk` 파일(서명됨)과 `signing.keystore`, `signing-key-info.txt` 가 들어 있음.
   - **keystore·info 파일은 안전한 곳에 보관.** git·채팅에 올리지 말 것. 잃어버리면 같은 앱으로 업데이트할 수 없음.
5. `.apk` 를 지인에게 전달(구글 드라이브·텔레그램 링크 권장. 카카오톡은 apk 전송이 막힐 수 있음).

## 설치하는 사람(안드로이드)
1. 받은 APK 를 열면 "출처를 알 수 없는 앱" 허용 안내 → 설정에서 그 앱(드라이브·크롬 등)에 허용.
2. Play 프로텍트가 "앱 검사" 를 물으면 **검사 없이 설치/계속** 선택(스토어 앱이 아니라서 뜨는 안내).
3. 설치 후 실행 → 위치 권한 허용.

## 알아 둘 점
- 상단에 주소 표시줄이 보일 수 있음: 사이트가 `github.io/ppippi` 하위 경로라 Digital Asset Links(`/.well-known/assetlinks.json`)를 걸 수 없기 때문. 정상 동작이며, 없애려면 자체 도메인이 필요.
- 푸시 알림은 아직 없음(서버 필요 — 별도 결정). 앱이 열려 있을 때만 알림.
- 아이콘·이름을 바꾸거나 패키지 옵션을 바꿀 때만 APK 를 다시 만들면 됨.
- 스토어 등록이 아니므로 Play 개발자 계정 불필요.

## 방법 B — Bubblewrap (PC 에서 직접 빌드, 고급)
PowerShell:
```
npm i -g @bubblewrap/cli
mkdir apk; cd apk
bubblewrap init --manifest=https://tdlid.github.io/ppippi/manifest.webmanifest
bubblewrap build
```
처음 실행하면 JDK·Android SDK 다운로드 여부를 묻는다(Y). 결과: `app-release-signed.apk`. keystore 보관 주의는 동일.
