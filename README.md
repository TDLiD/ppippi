# ppippi 📍 — 위치 기반 친구 만들기

내 근처에서 새 친구를 만나는 웹앱. **GitHub Pages(정적 호스팅) + Firebase(Auth + Realtime Database)** 만으로 동작하며, 빌드 도구 없이 ES 모듈로 구성돼 있습니다.

> 화면 상단(앱 바)에 **항상 버전이 표시**됩니다. 버전의 단일 출처는 `src/js/config/version.js` 이며, README 에는 버전 숫자를 적지 않습니다(옛 숫자가 남는 문제 방지). **현재 기능·변경 내역은 [`docs/STATUS.md`](docs/STATUS.md)** 를 보세요.

## 바로 체험 (Firebase 설정 없이)

`firebase-config.js` 가 비어 있으면 **데모 모드**(가상 이웃)로 실행됩니다. 로그인→근처→인사→채팅 흐름을 그대로 체험할 수 있어요.

```powershell
cd C:\Users\user\Desktop\Cursor\Gemini\Result\ppippi
python -m http.server 5173        # 또는: npx serve .
# 브라우저에서 http://localhost:5173/   (위치 권한 허용 또는 "도시 직접 선택")
```

유용한 쿼리 파라미터: `?demo=500` (가상 사용자 수, 부하 테스트) · `?debug` (성능 오버레이) · `?demo` (설정이 있어도 강제 데모)

## 실서비스 연결 (Firebase)

1. **Firebase 프로젝트 생성** → *Realtime Database* 만들기 (리전 `asia-southeast1` 권장) → 처음에는 "잠금 모드"로 시작.
2. **Authentication** → 로그인 방법에서 **Google**, **익명** 사용 설정. *설정 → 승인된 도메인* 에 `tdlid.github.io` 추가.
3. **웹 앱 등록** 후 나온 `firebaseConfig` 를 `src/js/config/firebase-config.js` 에 붙여 넣기 (`databaseURL` 포함).
4. **보안 규칙 배포**: 콘솔 *Realtime Database → 규칙* 에 `firebase/database.rules.json` 의 `rules` 내용을 붙여 넣고 게시.
   (또는 `npm i -g firebase-tools` → `firebase login` → `firebase use --add` → `firebase deploy --only database`)
5. 콘솔 *App Check* 에서 reCAPTCHA 등록 후 적용(남용 방지, 권장 — 현재 v1.0 코드는 아직 App Check 클라이언트를 켜지 않음. `docs/ROADMAP.md`).
6. 동작 확인 후 아래 배포.

## GitHub 배포 (저장소: https://github.com/TDLiD/ppippi)

```powershell
cd C:\Users\user\Desktop\Cursor\Gemini\Result\ppippi
git init
git branch -M main
git add .
git commit -m "ppippi v4.0.0: matching 2.0, message safety, timed ghost"
git remote add origin https://github.com/TDLiD/ppippi.git
git push -u origin main
```

그다음 GitHub 저장소 → **Settings → Pages → Branch: `main` / `/ (root)`** 저장 → `https://tdlid.github.io/ppippi/` 에서 열립니다.
`.nojekyll` 이 포함돼 있어 별도 빌드 없이 그대로 서빙됩니다. 위치 API 는 HTTPS 가 필요한데 GitHub Pages 가 HTTPS 를 제공합니다.

## 테스트

```powershell
npm test                              # 단위 테스트(120+개): 매칭·친화도·안전·규칙 JSON·버전 일치 등
python tests/e2e/v400a.py                # v4.0.0 매칭 2.0 (그 외 tests/e2e/*.py 전체)
python tests/e2e/smoke.py "C:\Program Files\Google\Chrome\Application\chrome.exe"   # E2E (pip install playwright, 서버 실행 중일 것)
```

## 폴더 구조

```
ppippi/
├─ index.html                 앱 셸 (상단바+버전, 뷰 영역, 하단 탭)
├─ manifest.webmanifest       홈 화면 추가(PWA 매니페스트)
├─ firebase.json              Firebase CLI 규칙 경로
├─ firebase/database.rules.json   Realtime Database 보안 규칙
├─ assets/icons/              아이콘
├─ src/
│  ├─ css/                    tokens(디자인 토큰) · layout(프레임) · components
│  └─ js/
│     ├─ main.js              진입점 (버전 표시 → 라우터 → 앱 시작)
│     ├─ routes.js            라우트 표 (뷰 지연 로딩)
│     ├─ config/              version · constants(모든 튜닝값) · firebase-config
│     ├─ core/                state(전역 상태) · store · router · actions · app(오케스트레이터)
│     ├─ services/            nearby(근처 엔진) · presence(내 위치 업로드) · location · loader
│     │  └─ backend/          index(선택기) · firebase · demo   ← 동일 인터페이스
│     ├─ utils/               geohash · geo · dom · throttle · storage
│     └─ ui/                  views(화면) · components · toast · sheet · debug
├─ tests/unit  tests/e2e
└─ docs/                      ARCHITECTURE · PERFORMANCE · BENCHMARKS · ROADMAP
```

자세한 설계: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) · 성능 예산: [`docs/PERFORMANCE.md`](docs/PERFORMANCE.md) · 벤치마킹 근거: [`docs/BENCHMARKS.md`](docs/BENCHMARKS.md) · 다음 계획: [`docs/ROADMAP.md`](docs/ROADMAP.md)

## 보안·운영 메모 (꼭 읽기)
- **Spark(무료) 요금제 전제**: Cloud Functions 는 배포하지 않습니다. 서버 쪽 강제는 `firebase/database.rules.json`(시각·횟수 검증)이 맡습니다. 규칙은 콘솔/CLI 에서 직접 배포합니다(`firebase deploy --only database`).
- **비밀은 저장소에 두지 않습니다**: API 키·서비스 계정 키·토큰·DB 백업(내보내기) 파일은 커밋 금지. `.gitignore` 에 `backup*`, `*serviceAccount*.json` 등이 들어 있습니다. 실수로 올렸다면 파일 삭제만으로는 부족하고 Git 이력 제거와 키 교체가 필요합니다.
- 알려진 한계(상세: `docs/LIMITATIONS_AND_ROADMAP_V4.md`): 통화는 STUN 만 사용(TURN 없음), App Check 미적용, 규칙은 공식 에뮬레이터 검증 전.

## 버전 올리기

`src/js/config/version.js` · `index.html`(정적 표기 + 3곳의 `?v=` 캐시 버스터) · `package.json` 을 같은 값으로 바꾸세요. `npm test` 가 세 곳의 일치를 검사합니다.

## v2.0.0-alpha.1 (친구 + 위치 공유)
- **먼저 `firebase/database.rules.json` 을 콘솔에 다시 게시**해야 친구/공유가 동작합니다 (v1 규칙의 상위집합).
- 문서: `docs/V1.0.0_*`, `docs/V2.0.0_*` (감사, 계획, DB 설계, 보안 감사, 테스트/배포/릴리스 노트).
- 알려진 한계: 실제 Firebase·규칙 실행 시험 미수행. 완료 현황은 `docs/V2.0.0_FEATURE_COMPLETION_REPORT.md`.

## v3.0.0-alpha.1 (설명 가능한 추천 + 프로필 확장)
- 규칙을 다시 게시해야 언어/활동 상태가 저장됩니다. 문서: `docs/V3.0.0_*`. 완료 현황: `docs/V3.0.0_FEATURE_COMPLETION_REPORT.md`.


## v3.1.0-alpha.1
PC 레이아웃(사이드바), 근처 필터, 채팅 개선, PWA 서비스 워커, 위치 게시/로그아웃/삭제 결함 수정. 상세·미구현 목록: `docs/V3.1.0_RELEASE_NOTES.md`

## 묶음·저장소 위생 (v4.0.0)

```powershell
bash scripts/pack.sh               # .git / node_modules / 테스트 산출물을 뺀 ../ppippi-<버전>.tar.gz 생성 (.git 이 들어가면 실패)
node scripts/audit-images.mjs      # 쓰이지 않는 이미지 · 150KB 넘는 비-WebP 이미지 점검
```

## 문서

- 최신 변경: [`docs/V4.0.0_MATCH2_TRUST.md`](docs/V4.0.0_MATCH2_TRUST.md) · 배포: [`docs/DEPLOY_GUIDE_V3.14-4.0.md`](docs/DEPLOY_GUIDE_V3.14-4.0.md)
- **검증 상태와 남은 과제(인프라 필요 항목)**: [`docs/LIMITATIONS_AND_ROADMAP_V4.md`](docs/LIMITATIONS_AND_ROADMAP_V4.md)
