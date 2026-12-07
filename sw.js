// ppippi 서비스 워커: 오프라인 앱 셸 + 버전별 캐시. 등록 URL 의 ?v= 값이 캐시 이름이 되어 새 버전이면 이전 캐시를 모두 지운다.
// 캐시 대상은 같은 출처 GET 만. Firebase(RTDB/Auth)·지도 타일·CDN 요청은 건드리지 않는다(실시간/개인 데이터를 캐시하지 않기 위함).
const VERSION = new URL(self.location).searchParams.get('v') || 'dev';
const CACHE = `ppippi-${VERSION}`;
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'assets/icons/icon.svg'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('ppippi-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // 네트워크 우선 → 실패 시 캐시(오프라인). 성공한 응답은 갱신 저장.
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      })
      .catch(async () => (await caches.match(req)) || (req.mode === 'navigate' ? caches.match('index.html') : Response.error())),
  );
});

// v3.15.0: 푸시(FCM 등) 수신 + 알림 클릭 시 앱 열기/이동
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  const n = d.notification || d.data || d;
  e.waitUntil(self.registration.showNotification(n.title || 'ppippi', { body: n.body || '', tag: n.tag || 'ppippi', data: { url: n.url || (d.data && d.data.url) || './' }, icon: 'assets/icons/icon.svg', badge: 'assets/icons/icon.svg' }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (list) => {
    for (const c of list) { if ('focus' in c) { await c.focus(); if ('navigate' in c && url !== c.url) { try { await c.navigate(url); } catch { /* 무시 */ } } return; } }
    return self.clients.openWindow(url);
  }));
});
