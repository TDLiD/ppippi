// v6.20.1: 소셜 로그인(팝업) 환경 판별.
// - Safari/iOS(모든 iOS 브라우저는 WebKit): '버튼을 누른 직후'가 아니면 팝업을 막는다 → Firebase 가 로그인 창 준비(iframe)를 미리 해 두도록 해야 한다.
// - 카카오톡·페이스북·인스타그램·라인 등 앱 안 브라우저(인앱): Google 이 OAuth 를 아예 거부(disallowed_useragent)하고 팝업도 막힌다 → 외부 브라우저로 열도록 안내.
export const isIOS = (ua = navigator.userAgent, plat = navigator.platform, touch = navigator.maxTouchPoints) => /iP(hone|ad|od)/.test(ua) || (plat === 'MacIntel' && touch > 1);
export const isSafariLike = (ua = navigator.userAgent, plat = navigator.platform, touch = navigator.maxTouchPoints) => isIOS(ua, plat, touch) || (/Safari\//.test(ua) && !/Chrome|Chromium|CriOS|Android|Edg/.test(ua));
export const isInAppBrowser = (ua = navigator.userAgent) => /KAKAOTALK|FBAN|FBAV|FB_IAB|Instagram|Line\/|NAVER\(inapp|DaumApps|MicroMessenger|Snapchat|Twitter|; wv\)/i.test(ua) || (/iP(hone|ad|od)/.test(ua) && !/Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua));
