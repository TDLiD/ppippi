// 뷰가 호출하는 동작 모음(의존성 주입 지점). 실제 구현은 core/app.js 의 startApp() 에서 채워진다.
// 뷰는 backend 를 직접 알지 못한다 → 백엔드 교체(Firebase ↔ Supabase 등)가 쉬움.
export const actions = {};
