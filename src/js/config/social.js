// v6.20.3: 소셜 로그인을 Firebase 중간 페이지(firebaseapp.com)를 거치지 않고 Google/Facebook 에 직접 연결하기 위한 공개 값.
// 둘 다 비밀 값이 아니다(클라이언트 ID·앱 ID 는 화면 주소창에도 노출되는 공개 식별자). 앱 시크릿은 절대 여기에 넣지 않는다.
// 빈 문자열이면 해당 방식은 건너뛰고 기존 Firebase 팝업 방식으로 로그인한다.
//
// googleClientId  : Firebase 콘솔 → Authentication → 로그인 방법 → Google → 웹 SDK 구성 → '웹 클라이언트 ID' (…apps.googleusercontent.com)
//                   + Google Cloud 콘솔 → API 및 서비스 → 사용자 인증 정보 → 그 클라이언트 → '승인된 JavaScript 원본'에 https://tdlid.github.io 추가
// facebookAppId   : Meta 개발자 앱 대시보드의 앱 ID (숫자)
//                   + Meta 앱 → Facebook 로그인 → 설정 → '자바스크립트 SDK 로 로그인' 켜기, '허용된 도메인'에 https://tdlid.github.io 추가
export const SOCIAL = {
  googleClientId: '767734553847-es361la957e4km5h99idnbdrq3q6jasq.apps.googleusercontent.com',
  facebookAppId: '',
  facebookApiVersion: 'v24.0',
};
