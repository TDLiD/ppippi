// 라우트 테이블. 새 화면 추가 = 뷰 파일 1개 + 여기에 1줄. (뷰는 지연 로딩되어 초기 번들에 포함되지 않음)
//  public: 로그인/프로필 완료 전에도 접근 가능
//  tab: 하단 탭 하이라이트 대상,  fullscreen: 하단 탭 숨김
export const routes = [
  { path: '/welcome', public: true, load: () => import('./ui/views/welcome.js') },
  { path: '/dashboard', tab: 'dashboard', load: () => import('./ui/views/dashboard.js') },
  { path: '/friends', tab: 'inbox', load: () => import('./ui/views/friends.js') },
  { path: '/nearby', tab: 'nearby', load: () => import('./ui/views/nearby.js') },
  { path: '/map', tab: 'map', load: () => import('./ui/views/map.js') },
  { path: '/inbox', tab: 'inbox', load: () => import('./ui/views/inbox.js') },
  { path: '/chat/:id', tab: 'inbox', fullscreen: true, load: () => import('./ui/views/chat.js') },
  { path: '/safety', tab: 'profile', load: () => import('./ui/views/safety.js') },
  { path: '/events', tab: 'nearby', load: () => import('./ui/views/events.js') },
  { path: '/reputation', tab: 'profile', load: () => import('./ui/views/reputation.js') },
  { path: '/privacy', public: true, load: () => import('./ui/views/legal.js') },
  { path: '/terms', public: true, load: () => import('./ui/views/legal.js') },
  { path: '/location-terms', public: true, load: () => import('./ui/views/legal.js') },
  { path: '/profile', tab: 'profile', load: () => import('./ui/views/profile.js') },
];
