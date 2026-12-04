// 지도 화면: Leaflet 을 이 화면에 들어올 때만 지연 로딩. 캔버스 렌더러 + 마커 재사용 + 개수 상한.
// 타일: OpenStreetMap 공개 타일 서버(소규모/개발용). 트래픽이 늘면 전용 타일 제공자로 교체 (docs/ROADMAP.md).
import { h } from '../../utils/dom.js';
import { store } from '../../core/state.js';
import { actions } from '../../core/actions.js';
import { LIMITS } from '../../config/constants.js';
import { displayOffsetM, formatDistance, formatRadius } from '../../utils/geo.js';
import { rafOnce } from '../../utils/throttle.js';
import { loadCss, loadScript } from '../../services/loader.js';
import { t } from '../../i18n/index.js';
import { freshness } from '../../utils/freshness.js';
import { haversine, formatAgo } from '../../utils/geo.js';
import { avatarEl } from '../avatar.js';
import { genderEl } from '../gender.js';

const LEAFLET = {
  css: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
  cssSri: 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=',
  js: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
  jsSri: 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=',
};
const BRAND = '#ff5a4f';

export async function mount(root) {
  const holder = h('section', { class: 'page page-map' });
  const mapEl = h('div', { class: 'map', role: 'application', 'aria-label': t('map.label') });
  const hint = h('div', { class: 'map-hint', text: t('map.loading') });
  holder.append(mapEl, hint);
  root.append(holder);

  let dead = false;
  let map = null;
  let unsub = () => {};

  try {
    await Promise.all([
      loadCss(LEAFLET.css, { integrity: LEAFLET.cssSri, crossorigin: '' }),
      loadScript(LEAFLET.js, { integrity: LEAFLET.jsSri, crossorigin: '' }),
    ]);
  } catch {
    hint.replaceChildren(
      h('p', { text: t('map.failed') }),
      h('a', { class: 'btn btn-soft', href: '#/nearby', text: t('map.toList') }),
    );
    hint.classList.add('map-hint-error');
    return { unmount() {} };
  }
  if (dead) return { unmount() {} };

  const L = window.L;
  map = L.map(mapEl, { zoomControl: false, preferCanvas: true, attributionControl: true });
  L.control.zoom({ position: 'bottomright' }).addTo(map);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  }).addTo(map);
  const canvas = L.canvas({ padding: 0.3 });

  const markers = new Map();
  const friendMarkers = new Map(); // 친구 마커(친구가 동의해 공유한 실제 위치)
  let meMarker = null;
  let radiusCircle = null;
  let fitKey = '';
  const popup = L.popup({ closeButton: true, offset: [0, -6] });

  // 지도에서 바로 "채팅 요청": 이 앱의 채팅은 상대가 수락해야 열리므로 요청 = 인사(wave)이며, 수락되면 채팅방이 열린다
  function popupNode(p) {
    const s = store.get();
    const hasChat = s.chats.some((c) => c.w === p.uid);
    const waved = Boolean(s.sentWaves[p.uid] && Date.now() - s.sentWaves[p.uid] < LIMITS.WAVE_COOLDOWN_MS);
    const btn = h('button', {
      class: 'btn btn-primary btn-sm', type: 'button', dataset: { act: 'map-chat' }, disabled: !hasChat && waved,
      text: hasChat ? t('person.chat') : waved ? t('map.chatSent') : t('map.chatReq'),
      onclick: () => { if (hasChat) location.hash = `#/chat/${actions.chatIdWith(p.uid)}`; else { actions.wave(p); map.closePopup(); } },
    });
    return h('div', { class: 'map-popup' },
      h('div', { class: 'map-popup-head' }, avatarEl(p.e, 'avatar sm', p.uid), h('strong', { text: p.n || '' }), genderEl(p.gd)),
      h('p', { class: 'muted small', text: p.b || t('map.noBio') }),
      h('div', { class: 'map-popup-foot' }, h('span', { class: 'dist', text: formatDistance(p.dist) }), btn),
    );
  }
  function openUser(uid) {
    const cur = store.get().nearby.find((x) => x.uid === uid);
    const m = markers.get(uid);
    if (cur && m) { map.panTo(m.getLatLng()); popup.setLatLng(m.getLatLng()).setContent(popupNode(cur)).openOn(map); }
  }

  const render = rafOnce(() => {
    if (dead) return;
    const s = store.get();
    if (!s.me) {
      hint.hidden = false;
      hint.replaceChildren(h('p', { text: t('map.needLoc') }), h('a', { class: 'btn btn-primary', href: '#/nearby', text: t('map.setLoc') }));
      map.setView([0, 110], 3);
      return;
    }
    hint.hidden = true;
    const ll = [s.me.lat, s.me.lng];

    if (!meMarker) meMarker = L.circleMarker(ll, { renderer: canvas, radius: 8, color: '#fff', weight: 3, fillColor: '#2563eb', fillOpacity: 1 }).addTo(map);
    else meMarker.setLatLng(ll);
    if (!radiusCircle) radiusCircle = L.circle(ll, { renderer: canvas, radius: s.radius, color: BRAND, weight: 1.5, fillColor: BRAND, fillOpacity: 0.06, interactive: false }).addTo(map);
    else { radiusCircle.setLatLng(ll); radiusCircle.setRadius(s.radius); }

    const key = `${s.radius}|${s.me.source}`;
    if (key !== fitKey) {
      fitKey = key;
      // Circle.getBounds() 는 지도 뷰가 정해진 뒤에만 동작하므로, 반경 영역은 좌표에서 직접 계산한다
      map.fitBounds(L.latLng(ll).toBounds(s.radius * 2), { padding: [24, 24] });
    }

    const seen = new Set();
    for (const p of s.nearby.slice(0, LIMITS.MAP_MARKERS_MAX)) {
      if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) continue; // 위치가 없는 사용자(국가별 목록 등)는 마커를 만들지 않는다
      seen.add(p.uid);
      const o = displayOffsetM(p.uid);
      const pos = [p.lat + o.dy / 111320, p.lng + o.dx / (111320 * Math.cos((p.lat * Math.PI) / 180))];
      let m = markers.get(p.uid);
      if (!m) {
        m = L.circleMarker(pos, { renderer: canvas, radius: 10, color: '#fff', weight: 2, fillColor: BRAND, fillOpacity: 0.95 });
        m.on('click', () => openUser(p.uid));
        m.addTo(map);
        markers.set(p.uid, m);
      } else m.setLatLng(pos);
    }
    for (const [uid, m] of markers) if (!seen.has(uid)) { m.remove(); markers.delete(uid); }

    // 친구: 서버 규칙이 허용한(만료 전·친구·차단 없음) 위치만 도착한다. 신선도에 따라 흐리게 표시.
    const fseen = new Set();
    const now = Date.now();
    for (const f of s.friends) {
      const node = s.friendShares[f.uid];
      const fr = freshness(node, now);
      if (fr === 'unavailable') continue;
      fseen.add(f.uid);
      const pos = [node.la, node.lo];
      const opacity = fr === 'live' ? 1 : fr === 'recent' ? 0.8 : 0.45;
      let m = friendMarkers.get(f.uid);
      if (!m) {
        m = L.circleMarker(pos, { renderer: canvas, radius: 11, color: '#fff', weight: 3, fillColor: '#14b8a6', fillOpacity: 1 });
        m.on('click', () => {
          const cf = store.get().friends.find((x) => x.uid === f.uid);
          const cn = store.get().friendShares[f.uid];
          if (!cf || !cn) return;
          const cs = store.get();
          popup.setLatLng(m.getLatLng()).setContent(h('div', { class: 'map-friend-popup' },
            h('div', { class: 'map-popup-head' }, avatarEl(cf.e, 'avatar sm', cf.uid), h('strong', { text: cf.n || '' })),
            h('p', { class: `fresh fresh-${freshness(cn)}`, text: `${t(`fresh.${freshness(cn)}`)} · ${formatAgo(cn.t)}` }),
            cs.me && h('p', { class: 'muted small', text: formatDistance(haversine(cs.me.lat, cs.me.lng, cn.la, cn.lo)) }),
          )).openOn(map);
        });
        m.addTo(map);
        friendMarkers.set(f.uid, m);
      } else m.setLatLng(pos);
      m.setStyle({ fillOpacity: opacity, opacity });
    }
    for (const [uid, m] of friendMarkers) if (!fseen.has(uid)) { m.remove(); friendMarkers.delete(uid); }
  });

  unsub = store.subscribe(['me', 'nearby', 'radius', 'friends', 'friendShares'], render);
  const ticker = setInterval(render, 30 * 1000); // 만료/신선도 반영
  render();
  setTimeout(() => map?.invalidateSize(), 0);

  const badge = h('div', { class: 'map-badge' });
  const paintBadge = () => {
    const st = store.get();
    const nf = Object.keys(st.friendShares).filter((u) => freshness(st.friendShares[u]) !== 'unavailable').length;
    badge.textContent = t('map.badge', { r: formatRadius(st.radius), n: st.nearby.length }) + (nf ? ` · ${t('map.friendsOnMap', { n: nf })}` : '');
  };
  paintBadge();
  const unsubBadge = store.subscribe(['radius', 'nearby', 'friendShares'], paintBadge);
  // 상단 접속자 표시(작게): 가까운 순 최대 8명 — 아바타 + 닉네임 + 성별. 누르면 해당 위치로 이동해 카드를 연다
  const strip = h('div', { class: 'map-strip', role: 'list', 'aria-label': t('map.online') });
  let stripSig = '';
  const paintStrip = () => {
    const st = store.get();
    const list = st.nearby.slice(0, 8);
    const sig = list.map((u) => `${u.uid}|${u.n}|${u.e}|${u.gd}`).join('~');
    if (sig === stripSig) return;
    stripSig = sig;
    strip.hidden = list.length === 0;
    strip.replaceChildren(...list.map((u) => h('button', { type: 'button', class: 'strip-chip', role: 'listitem', dataset: { uid: u.uid }, onclick: () => openUser(u.uid) },
      avatarEl(u.e, 'avatar xs', u.uid), h('span', { class: 'strip-name', text: u.n || '' }), genderEl(u.gd))));
  };
  paintStrip();
  const unsubStrip = store.subscribe(['nearby'], paintStrip);
  holder.append(badge, strip);

  return {
    unmount() {
      dead = true;
      unsub();
      unsubBadge();
      unsubStrip();
      clearInterval(ticker);
      markers.clear();
      friendMarkers.clear();
      map?.remove(); // 지도 객체/이벤트/타일 메모리 해제
      map = null;
    },
  };
}
