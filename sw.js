// ppippi 서비스 워커: 오프라인 앱 셸 + 버전별 캐시. 등록 URL 의 ?v= 값이 캐시 이름이 되어 새 버전이면 이전 캐시를 모두 지운다.
// 캐시 대상은 같은 출처 GET 만. Firebase(RTDB/Auth)·지도 타일·CDN 요청은 건드리지 않는다(실시간/개인 데이터를 캐시하지 않기 위함).
const VERSION = new URL(self.location).searchParams.get('v') || 'dev';
const CACHE = `ppippi-${VERSION}`;
const SDK_CACHE = 'sdk-firebase'; // 'ppippi-' 접두가 아니라 앱 버전이 바뀌어도 지워지지 않는다(URL 자체에 SDK 버전이 있음)
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'assets/icons/icon.svg'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL).then(() => c.put('__installed', new Response(String(Date.now()))))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('ppippi-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// v4.1.0: 느린 모바일망에서도 빨리 열리도록 요청 종류별 전략
//  · 이미지/아이콘(assets/): 캐시 우선(바뀔 일이 드묾) + 뒤에서 갱신
//  · 페이지/JS/CSS: 네트워크 우선이되 일정 시간(느린 망) 안에 못 받으면 캐시로 즉시 표시 → 재방문이 느려지지 않음
//    (버전이 바뀌면 캐시 이름이 달라 옛 파일이 섞이지 않는다)
let installedAt = null; // 이 버전이 설치된 시각 — 워커가 재시작돼도 유지되도록 캐시에 기록한다
const readInstalled = async () => { if (installedAt === null) { try { const r = await (await caches.open(CACHE)).match('__installed'); installedAt = r ? Number(await r.text()) || 0 : 0; } catch { installedAt = 0; } } return installedAt; };
const FRESH_MS = 20 * 60 * 1000;
const NET_TIMEOUT = { navigate: 3000, code: 4500 };
const fromNet = (req, ms, init) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('timeout')), ms);
  fetch(req, init).then((res) => { clearTimeout(timer); resolve(res); }, (e) => { clearTimeout(timer); reject(e); });
});
const store = (req, res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; };

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.searchParams.has('_')) return; // v6.1.0: 새 버전 확인용 요청(?_=시각)은 캐시에 쌓지 않고 그대로 네트워크로
  if (req.headers.has('range') || /\.(mp3|m4a|ogg|wav|mp4|webm)$/i.test(url.pathname)) return; // v6.0.11: 음원은 Range 요청이라 캐시 대상에서 제외(iOS Safari 재생 호환)
  // v5.2.2: Firebase SDK(버전 고정 URL = 내용 불변)는 캐시 우선 → 재방문 시 모바일망 왕복 없이 즉시 로드. 개인 데이터(RTDB/Auth API)는 다른 호스트라 건드리지 않는다.
  if (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/')) {
    e.respondWith(caches.open(SDK_CACHE).then(async (c) => {
      const hit = await c.match(req); if (hit) return hit;
      const res = await fetch(req); if (res.ok || res.type === 'opaque') c.put(req, res.clone()).catch(() => {}); return res;
    }));
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (/\/assets\/(img|icons)\//.test(url.pathname)) {
    e.respondWith(caches.match(req).then((hit) => {
      const net = fetch(req).then((res) => store(req, res)).catch(() => hit || Response.error());
      return hit || net;
    }));
    return;
  }
  const ms = req.mode === 'navigate' ? NET_TIMEOUT.navigate : NET_TIMEOUT.code;
  // v5.9.5: 배포 직후엔 브라우저 HTTP 캐시(GitHub Pages max-age=600)가 옛 모듈을 최대 10분 내줘서 '새 main.js + 옛 화면 파일'이 섞인다.
  // → 페이지(index.html)는 항상, JS/CSS 는 이 서비스 워커 버전이 설치된 뒤 20분 동안 서버에 재확인(변경 없으면 304 로 가볍게)한다.
  e.respondWith((async () => {
    const fresh = req.mode === 'navigate' || Date.now() - (await readInstalled()) < FRESH_MS;
    return fromNet(req, ms, fresh ? { cache: 'no-cache' } : undefined)
      .then((res) => store(req, res))
      .catch(async () => {
        const hit = (await caches.match(req)) || (req.mode === 'navigate' ? await caches.match('index.html') : null);
        if (hit) { fetch(req).then((res) => store(req, res)).catch(() => {}); return hit; } // 캐시로 먼저 보여 주고 뒤에서 갱신
        return fetch(req).catch(() => Response.error());
      });
  })());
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
