// 지도 화면: Leaflet 을 이 화면에 들어올 때만 지연 로딩. 캔버스 렌더러 + 마커 재사용 + 개수 상한.
// 타일: OpenStreetMap 공개 타일 서버(소규모/개발용). 트래픽이 늘면 전용 타일 제공자로 교체 (docs/ROADMAP.md).
import { createMapFog } from '../map-fog.js';
import { qlineEl } from '../qline.js';
import { parseQ } from '../../services/qcard.js';
import { h } from '../../utils/dom.js';
import { store } from '../../core/state.js';
import { actions } from '../../core/actions.js';
import { LIMITS, MAP_CLUSTER, RADII_M, DEFAULT_RADIUS_M } from '../../config/constants.js';
import { COUNTRY_GEO } from '../../config/country-geo.js';
import { createMiniGlobe } from '../components/mini-globe.js';
import { flagOf } from '../../utils/country.js';
import { isDefaultFilters, DEFAULT_FILTERS } from '../../services/filters.js';
import { displayOffsetM, formatDistance, formatRadius } from '../../utils/geo.js';
import { rafOnce } from '../../utils/throttle.js';
import { loadCss, loadScript } from '../../services/loader.js';
import { t } from '../../i18n/index.js';
import { freshness } from '../../utils/freshness.js';
import { haversine, formatAgo } from '../../utils/geo.js';
import { avatarEl } from '../avatar.js';
import { genderEl } from '../gender.js';
import { verifiedEl } from '../verified.js';
import { createWhoPanel } from '../components/who-panel.js';

// v6.0.1: Leaflet 을 앱과 같은 출처(assets/vendor/leaflet)에서 받는다 — unpkg 의 리다이렉트·DNS·TLS 왕복이 사라져 모바일에서 지도가 훨씬 빨리 뜬다(서비스 워커 캐시 대상이기도 함)
export const LEAFLET = {
  css: new URL('assets/vendor/leaflet/leaflet.css', document.baseURI).href, // v6.14.0: 번들(dist)에서도 같은 경로가 되도록 문서 기준
  js: new URL('assets/vendor/leaflet/leaflet.js', document.baseURI).href,
};
const BRAND = '#ff5a4f';

export async function mount(root) {
  const holder = h('section', { class: 'page page-map' });
  const mapEl = h('div', { class: 'map', role: 'application', 'aria-label': t('map.label') });
  const hint = h('div', { class: 'map-hint', text: t('map.loading') });
  holder.append(mapEl, hint, h('div', { class: 'map-titlechip', 'aria-hidden': 'true' }, h('span', { class: 'mb-dot' }), h('strong', { text: t('hero.map.t') }), h('small', { text: t('hero.map.s') })));
  root.append(holder);
  const fog = createMapFog(mapEl); // v6.24.0: 안개 속에서 나타나는 지도

  let dead = false;
  let map = null;
  let unsub = () => {};

  try {
    await Promise.all([
      loadCss(LEAFLET.css),
      loadScript(LEAFLET.js),
    ]);
  } catch {
    fog.destroy();
    hint.replaceChildren(
      h('p', { text: t('map.failed') }),
      h('a', { class: 'btn btn-soft', href: '#/nearby', text: t('map.toList') }),
    );
    hint.classList.add('map-hint-error');
    return { unmount() {} };
  }
  if (dead) return { unmount() {} };

  const L = window.L;
  let who = null; // 좌측 하단 접속자 패널(아래에서 만든다)
  let globe = null; let globeFocused = false; // 우측 하단 미니 지구본
  map = L.map(mapEl, { zoomControl: false, preferCanvas: true, attributionControl: true });
  L.control.zoom({ position: 'bottomright' }).addTo(map);
  // 배경 지도 3종(지도/위성/어둡게). 흰 지도가 너무 밝을 때 위성·어두운 지도로 바꿀 수 있고, 선택은 이 기기에 기억한다.
  const OSM = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
  const BASES = {
    map: () => [L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: OSM })],
    sat: () => [
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Tiles © Esri — Esri, Maxar, Earthstar Geographics' }),
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: '' }), // 지명·경계선 라벨(하이브리드)
    ],
    // CARTO 는 키 없는 무료 타일을 중단(API KEY REQUIRED 워터마크)했으므로, 키 없는 OSM 타일에 CSS 반전 필터(.tiles-dark)를 입혀 어둡게 만든다.
    dark: () => [L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: OSM, className: 'tiles-dark' })],
  };
  let baseKey = 'map'; try { const v = localStorage.getItem('ppippi-map-base'); if (BASES[v]) baseKey = v; } catch { /* 무시 */ }
  let baseLayers = [];
  const layerBtns = {};
  function setBase(k) {
    baseLayers.forEach((l) => l.remove());
    baseKey = k; baseLayers = BASES[k](); baseLayers.forEach((l, i) => { l.addTo(map); l.setZIndex?.(i); }); baseLayers[0].once('load', () => fog.ready());
    mapEl.dataset.base = k;
    for (const [id, b] of Object.entries(layerBtns)) { b.classList.toggle('on', id === k); b.setAttribute('aria-pressed', String(id === k)); }
    try { localStorage.setItem('ppippi-map-base', k); } catch { /* 무시 */ }
  }
  const canvas = L.canvas({ padding: 0.3 });

  const markers = new Map();
  const friendMarkers = new Map(); // 친구 마커(친구가 동의해 공유한 실제 위치)
  let meMarker = null;
  let radiusCircle = null;
  let fitKey = '';
  let programmatic = 0; // fitBounds 등 코드가 시킨 이동 횟수(그동안의 zoomend 는 사용자 줌이 아니다)
  // 팝업이 상단 배지/하단 탭·줌 버튼과 겹치지 않도록 자동 패닝 여백을 둔다
  const popup = L.popup({ closeButton: true, offset: [0, -34], maxWidth: 260, autoPanPaddingTopLeft: [12, 64], autoPanPaddingBottomRight: [12, 100] });
  const clusters = L.layerGroup().addTo(map);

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
      h('div', { class: 'map-popup-head' }, avatarEl(p.e, 'avatar sm', p.uid), h('strong', { text: p.n || '' }), genderEl(p.gd), verifiedEl(p.pv === true)),
      h('p', { class: 'muted small', text: p.b || t('map.noBio') }),
      qlineEl(p.q),
      h('div', { class: 'map-popup-foot' }, h('span', { class: 'dist', text: formatDistance(p.dist) }), btn),
    );
  }
  // 기본 표시: 위치 위에 작은 라벨(프로필 이미지 + 닉네임 + 성별). 누르면 상세 카드(채팅 요청)
  const pinSig = (p) => `${p.n}|${p.e}|${p.gd}|${p.pv ? 1 : 0}`;
  function pinIcon(p) {
    const el = h('div', { class: 'map-pin' },
      h('div', { class: 'pin-chip' }, avatarEl(p.e, 'avatar xs', p.uid), h('span', { class: 'pin-name', text: p.n || '' }), genderEl(p.gd), verifiedEl(p.pv === true)),
      h('span', { class: 'pin-dot' }));
    return L.divIcon({ html: el, className: 'map-pin-wrap', iconSize: [0, 0], iconAnchor: [0, 0] });
  }
  function openUser(uid) {
    const cur = store.get().nearby.find((x) => x.uid === uid);
    const m = markers.get(uid);
    if (cur && m) { popup.options.autoPanPaddingTopLeft = who?.isOpen() && window.innerWidth >= 700 ? [400, 64] : [12, 64]; map.panTo(m.getLatLng()); popup.setLatLng(m.getLatLng()).setContent(popupNode(cur)).openOn(map); }
  }

  // ── 클러스터링: 화면에서 가까이 겹치는 마커를 하나의 숫자 버블로 묶는다(줌/이동 때마다 다시 계산) ──
  function clusterNode(uids) {
    const cur = store.get().nearby;
    const rows = uids.map((u) => cur.find((x) => x.uid === u)).filter(Boolean).slice(0, 8);
    return h('div', { class: 'map-popup map-cluster-list' },
      h('strong', { text: t('map.clusterList', { n: uids.length }) }),
      rows.map((p) => h('div', { class: 'map-popup-head cl-row', dataset: { uid: p.uid } },
        avatarEl(p.e, 'avatar xs', p.uid), h('span', { class: 'pin-name', text: p.n || '' }), genderEl(p.gd),
        h('span', { class: 'spacer' }),
        h('button', { class: 'btn btn-soft btn-sm', type: 'button', text: '💬', 'aria-label': t('map.chatReq'), onclick: () => { map.closePopup(); openUser(p.uid); } }))));
  }
  function layout() {
    if (dead || !map) return;
    clusters.clearLayers();
    const cell = MAP_CLUSTER.CELL_PX;
    const buckets = new Map();
    for (const [uid, m] of markers) {
      const pt = map.latLngToContainerPoint(m.getLatLng());
      const k = `${Math.floor(pt.x / cell)}:${Math.floor(pt.y / cell)}`;
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k).push(uid);
    }
    for (const uids of buckets.values()) {
      if (uids.length === 1) { const m = markers.get(uids[0]); if (!map.hasLayer(m)) m.addTo(map); continue; }
      for (const u of uids) { const m = markers.get(u); if (map.hasLayer(m)) m.remove(); }
      const pts = uids.map((u) => markers.get(u).getLatLng());
      const c = L.latLng(pts.reduce((a, p) => a + p.lat, 0) / pts.length, pts.reduce((a, p) => a + p.lng, 0) / pts.length);
      const el = h('div', { class: 'map-cluster', role: 'button', 'aria-label': t('map.cluster', { n: uids.length }), text: String(uids.length) });
      const cm = L.marker(c, { icon: L.divIcon({ html: el, className: 'map-cluster-wrap', iconSize: [42, 42], iconAnchor: [21, 21] }), keyboard: false });
      cm.on('click', () => {
        const b = L.latLngBounds(pts);
        const degenerate = b.getNorthEast().distanceTo(b.getSouthWest()) < 15;
        if (!degenerate && map.getZoom() < map.getMaxZoom() - 1) map.fitBounds(b, { padding: [60, 60], maxZoom: map.getMaxZoom() - 1 });
        else popup.setLatLng(c).setContent(clusterNode(uids)).openOn(map);
      });
      cm.addTo(clusters);
    }
  }
  map.on('zoomend moveend', rafOnce(layout));

  // ── v5.4.0: 확대/축소에 맞춰 반경(1·3·5·10·20km)이 자동으로 바뀐다. 각 반경을 "화면에 딱 맞게" 보여 주는 줌 단계와 지금 줌을 비교해 가장 가까운 것을 고른다.
  const fitZoomOf = (ll, r) => map.getBoundsZoom(L.latLng(ll).toBounds(r * 2), false, L.point(24, 24));
  function radiusForZoom(ll, zoom, cur) {
    const zs = RADII_M.map((r) => [r, Math.abs(fitZoomOf(ll, r) - zoom)]); const best = Math.min(...zs.map((x) => x[1]));
    const cand = zs.filter((x) => x[1] === best).map((x) => x[0]);
    if (cand.includes(cur)) return cur; // 같은 줌 단계에 여러 반경이 걸리면 지금 반경을 유지
    return cand.sort((a, b) => Math.abs(Math.log(a / DEFAULT_RADIUS_M)) - Math.abs(Math.log(b / DEFAULT_RADIUS_M)))[0];
  }
  map.on('zoomend', () => {
    if (dead || programmatic) return;
    const s = store.get(); if (!s.me) return;
    const r = radiusForZoom([s.me.lat, s.me.lng], map.getZoom(), s.radius);
    if (r !== s.radius) { fitKey = `${r}|${s.me.source}`; actions.setRadius(r); } // 지도는 그대로 두고 반경 원·목록만 바꾼다
  });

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
    globe?.setMe(s.me.lat, s.me.lng);
    if (!globeFocused && globe) { globeFocused = true; globe.focus(s.me.lat, s.me.lng); }

    if (!meMarker) meMarker = L.circleMarker(ll, { renderer: canvas, radius: 8, color: '#fff', weight: 3, fillColor: '#2563eb', fillOpacity: 1 }).addTo(map);
    else meMarker.setLatLng(ll);
    if (!radiusCircle) radiusCircle = L.circle(ll, { renderer: canvas, radius: s.radius, color: BRAND, weight: 1.5, fillColor: BRAND, fillOpacity: 0.06, interactive: false }).addTo(map);
    else { radiusCircle.setLatLng(ll); radiusCircle.setRadius(s.radius); }

    const key = `${s.radius}|${s.me.source}`;
    if (key !== fitKey) {
      fitKey = key;
      // Circle.getBounds() 는 지도 뷰가 정해진 뒤에만 동작하므로, 반경 영역은 좌표에서 직접 계산한다
      programmatic += 1; map.fitBounds(L.latLng(ll).toBounds(s.radius * 2), { padding: [24, 24], animate: false }); programmatic = Math.max(0, programmatic - 1);
    }

    const seen = new Set();
    for (const p of s.nearby.slice(0, LIMITS.MAP_MARKERS_MAX)) {
      if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) continue; // 위치가 없는 사용자(국가별 목록 등)는 마커를 만들지 않는다
      seen.add(p.uid);
      const o = displayOffsetM(p.uid);
      const pos = [p.lat + o.dy / 111320, p.lng + o.dx / (111320 * Math.cos((p.lat * Math.PI) / 180))];
      let m = markers.get(p.uid);
      if (!m) {
        m = L.marker(pos, { icon: pinIcon(p), keyboard: false, riseOnHover: true });
        m._sig = pinSig(p);
        m.on('click', () => openUser(p.uid));
        markers.set(p.uid, m);
      } else {
        m.setLatLng(pos);
        const sig = pinSig(p);
        if (sig !== m._sig) { m._sig = sig; m.setIcon(pinIcon(p)); }
      }
    }
    for (const [uid, m] of markers) if (!seen.has(uid)) { m.remove(); markers.delete(uid); }
    layout();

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
    badge.textContent = t('map.badge', { r: formatRadius(st.radius), n: st.nearby.length }) + (nf ? ` · ${t('map.friendsOnMap', { n: nf })}` : '') + (isDefaultFilters(st.filters) ? '' : ` · 🔎 ${t('map.filtered')}`);
  };
  paintBadge();
  const unsubBadge = store.subscribe(['radius', 'nearby', 'friendShares', 'filters'], paintBadge);
  holder.append(badge);
  // v3.13.0: 좌측 하단 접속자 패널(반경 내 / 국가별)
  // v5.4.0: 우측 하단 미니 지구본 — 국가별 접속자가 있는 나라에 핀(인원 비례). 핀을 누르면 그 나라 접속자 목록
  const globeBox = h('div', { class: 'map-globe', 'aria-label': t('mg.title') }, h('div', { class: 'mg-cap' }, h('b', { class: 'mg-n', text: '0' }), h('span', { text: t('mg.cap') })));
  holder.append(globeBox);
  globe = createMiniGlobe(globeBox, { onPick: (cc) => who?.showCountry(cc), label: (pins) => t('mg.label', { c: pins.length, n: pins.reduce((a, p) => a + p.n, 0) }) });
  const paintGlobe = (list) => {
    const counts = new Map(); for (const p of list) if (COUNTRY_GEO[p.cc]) counts.set(p.cc, (counts.get(p.cc) || 0) + 1);
    globe?.update([...counts]); globeBox.querySelector('.mg-n').textContent = String(list.length);
    globeBox.dataset.countries = String(counts.size); globeBox.title = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([cc, n]) => `${flagOf(cc)} ${t(`cty.${cc}`)} ${n}`).join(' · ');
  };
  who = createWhoPanel({ onLocate: (uid) => openUser(uid), onOnline: paintGlobe });
  holder.append(who.el);

  // v5.4.0: 접속자 검색(닉네임·소개·관심사·언어·국가) + 반경 칩(1·3·5·10·20km). 확대/축소하면 칩이 따라 바뀐다.
  const search = h('input', { class: 'map-search-in', type: 'search', placeholder: t('map.searchPh'), 'aria-label': t('map.search'), autocomplete: 'off', maxlength: '30', id: 'map-search' });
  let sTimer = 0;
  search.addEventListener('input', () => { clearTimeout(sTimer); sTimer = setTimeout(() => who?.setQuery(search.value.trim()), 200); });
  search.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return; e.preventDefault(); clearTimeout(sTimer);
    const near = who.setQuery(search.value.trim());
    if (near[0] && markers.has(near[0].uid)) openUser(near[0].uid); // 반경 안 첫 일치자를 지도에서 보여 준다
  });
  const scale = h('div', { class: 'map-scale', role: 'radiogroup', 'aria-label': t('map.scale') }, RADII_M.map((m) => h('button', { type: 'button', class: 'ms-chip', role: 'radio', dataset: { radius: m }, text: formatRadius(m), onclick: () => actions.setRadius(m) })));
  const paintScale = () => { const r = store.get().radius; for (const b of scale.children) { const on = Number(b.dataset.radius) === r; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); } };
  paintScale(); const unsubScale = store.subscribe(['radius'], paintScale);
  // v5.4.1: 필터(예: '활동 상태가 있는 사람만')가 켜져 있으면 사람이 지도·목록에서 숨겨진다 → 한 번에 해제하는 칩
  const fltOff = h('button', { type: 'button', class: 'map-filter-off', dataset: { act: 'map-filter-off' }, hidden: true, onclick: () => actions.setFilter({ ...DEFAULT_FILTERS }) }, `🔎 ${t('map.filtered')} · ${t('map.filterOff')}`);
  const paintFlt = () => { fltOff.hidden = isDefaultFilters(store.get().filters); };
  paintFlt(); const unsubFlt = store.subscribe(['filters'], paintFlt);
  holder.append(h('div', { class: 'map-layers', role: 'group', 'aria-label': t('map.layer') }, [['map', '🗺', t('map.layer.map')], ['sat', '🛰', t('map.layer.sat')], ['dark', '🌙', t('map.layer.dark')]].map(([k, ic, lb]) => {
    const b = h('button', { type: 'button', class: 'ml-btn', title: lb, 'aria-label': lb, onclick: () => { if (k === baseKey) return; fog.replay(); setBase(k); } }, h('span', { 'aria-hidden': 'true', text: ic }), h('small', { text: lb }));
    layerBtns[k] = b; return b;
  })));
  setBase(baseKey);
  holder.append(h('div', { class: 'map-tools' }, fltOff, h('div', { class: 'map-search' }, h('span', { 'aria-hidden': 'true', text: '🔍' }), search), scale));

  return {
    unmount() {
      dead = true;
      fog.destroy();
      unsub();
      unsubBadge();
      unsubScale();
      unsubFlt();
      clearTimeout(sTimer);
      globe?.destroy();
      who.destroy();
      clearInterval(ticker);
      markers.clear();
      friendMarkers.clear();
      map?.remove(); // 지도 객체/이벤트/타일 메모리 해제
      map = null;
    },
  };
}
