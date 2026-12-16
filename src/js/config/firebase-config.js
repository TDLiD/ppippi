// Firebase 콘솔 → 프로젝트 설정 → 일반 → "내 앱(웹)"의 firebaseConfig 값을 붙여 넣으세요.
// 웹 API 키는 비밀 값이 아닙니다(보안은 firebase/database.rules.json 이 담당).
// 값이 비어 있으면 앱은 자동으로 "데모 모드"(가상 사용자)로 동작합니다.
//
// databaseURL 예) https://<프로젝트ID>-default-rtdb.asia-southeast1.firebasedatabase.app
//   → 인도네시아/한국 사용자가 대상이면 DB 리전을 asia-southeast1(싱가포르)로 만드는 것을 권장.
export const firebaseConfig = {
  apiKey: 'AIzaSyBzfLAbXUN7d8MyJww2PpaMg58ckNj9lEY',
  authDomain: 'ppippi-b67b0.firebaseapp.com',
  databaseURL: 'https://ppippi-b67b0-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'ppippi-b67b0',
  appId: '1:767734553847:web:b676247d945512720607f2',
};

// App Check(Fraud Defense = reCAPTCHA Enterprise) 사이트 키. 공개용 값이며 비밀 키는 없다.
// 빈 문자열이면 App Check 를 건너뛴다. 키는 Google Cloud 콘솔 → Fraud Defense → 키(도메인: tdlid.github.io).
export const appCheckSiteKey = '6LdZIEguAAAAAEQ4OErcV51UIEhO0knTiThmumTR';

export function isFirebaseConfigured() {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.databaseURL && firebaseConfig.projectId);
}

// 관리자 센터 서버 주소. Cloud Functions(Blaze 필요) 대신 '내 PC에서 실행하는 관리자 서버'(functions/scripts/admin-server.js)를 쓸 때 지정한다.
// 빈 문자열이면 Cloud Functions(httpsCallable)를 쓴다. 비밀 값이 아니다(서버는 ID 토큰의 admin 클레임과 서버 명단을 다시 검사한다).
// 관리자 센터 연결 방식: 'browser'(기본·서버 불필요: Firebase 로그인 + DB 규칙) | 'server'(내 PC 관리자 서버, adminApiBase) | 'functions'(Cloud Functions, Blaze 필요)
export const adminMode = 'browser';
export const adminApiBase = adminMode === 'server' ? 'http://127.0.0.1:8787' : '';
