// 앱 오케스트레이터: 인증 상태 → 프로필 → 위치 → 근처 엔진/프레즌스 시작을 조율하고
// 뷰가 쓰는 actions 를 채운다. (뷰는 backend/서비스를 직접 import 하지 않는다)
import { parseLangs } from '../services/langpair.js';
import { dayKey, isDayKey, summarize, normAdj } from '../services/attendance.js';
import { parseR, cleanR } from '../services/era.js';

import { parseM, cleanM } from '../services/plan.js';
import { loadAff, saveAff, learn, affinityScore, recentlyPassed } from '../services/affinity.js';
import { loadReviews, saveReviews, addReview, pendingReviews } from '../services/evreview.js';
import { store } from './state.js';
import { actions, markActionsReady } from './actions.js';
import { createBackend } from '../services/backend/index.js';
import { createNearbyEngine } from '../services/nearby.js';
import { createCountryEngine } from '../services/country.js';
import { isPhotoUri } from '../utils/image.js';
import { setPhotoLoader } from '../ui/avatar.js';
import { detectCountry, normalizeScope, validCountry } from '../utils/country.js';
import { createPresence } from '../services/presence.js';
import { createSharing } from '../services/sharing.js';
import { createLocationWatcher, getCurrentPosition } from '../services/location.js';
import { parseQ } from '../services/qcard.js';
import { cleanTrip, shouldAutoArrive, isLate, cleanTrusted, roundLoc } from '../services/safety.js';
import { cleanEvent, isLive } from '../services/events.js';
import { encode as geoEncode } from '../utils/geohash.js';
import { createCalls } from './call.js';
import { compatibility } from '../services/compat.js';
import { ensurePicks, markAct, loadState } from '../services/daily.js';
const loadDailyCard = (me, uid) => loadState(me).picks.find((p) => p.uid === uid) || null;
import { isNewAccount, newbieWaveLeft } from '../services/newaccount.js';
import { hasContactInfo } from '../services/msgguard.js';
import { resizeChatImage } from '../utils/image.js';
const cardCache = new Map(); // uid → {n,e}|null (v6.12.7)
import { NEWBIE, PHONE, COUNTRY_LIMITS, COUNTRY_ALL, SORTS, LANGUAGES, MAX_LANGS, STATUS_BY_ID, STATUS_DURATIONS, LIMITS, PRESETS, RADII_M, DEFAULT_RADIUS_M, SHARE_DURATIONS, FRIEND_LIMITS, REPORT, MEET, MAX_GROUP_INVITES, GEO, EVENTS, SAFETY } from '../config/constants.js';
import { expiryFor } from '../utils/freshness.js';
import { t } from '../i18n/index.js';
import { pairId } from '../utils/geo.js';
import { validId, validEmail, normalizeId, passwordChecks } from '../utils/validate.js';
import { FRESH_FILTERS, DEFAULT_FILTERS } from '../services/filters.js';
import { load, save, remove } from '../utils/storage.js';
import { spamOk, spamUndo } from '../utils/spam.js';
import { simInfo, clearSim, SIM_EVENT } from '../services/locsim.js';
import { toast } from '../ui/toast.js';
import { noticeSheet } from '../ui/sheet.js';
import { isInAppBrowser } from '../utils/browser.js';
import { noteText, restrictionText, canMessage, activeRes } from '../services/trust.js';

/** Firebase/데모 인증 오류 → 사용자 메시지 키 (계정 존재 여부를 구분하지 않는 일반 문구를 쓴다) */
export function authErrorKey(e) {
  const c = e?.code || e?.message || '';
  if (/id-taken/.test(c)) return 'auth.err.idTaken';
  if (/email-already-in-use/.test(c)) return 'auth.err.emailUsed';
  if (/weak-password/.test(c)) return 'auth.err.weakPw';
  if (/requires-recent-login/.test(c)) return 'prof.pwRecent';
  if (/invalid-credential|wrong-password|user-not-found|invalid-email|invalid-login/.test(c)) return 'auth.err.badCreds';
  if (/too-many-requests/.test(c)) return 'auth.err.tooMany';
  if (/operation-not-allowed|admin-restricted/.test(c)) return 'auth.err.notEnabled';
  if (/network/.test(c)) return 'auth.err.network';
  return 'auth.err.generic';
}

function normalizeProfile(p) {
  const n = String(p.n ?? '').trim().slice(0, LIMITS.NAME_MAX);
  if (!n) throw new Error(t('pf.needName'));
  const ids = String(p.i ?? '').split(',').filter(Boolean).slice(0, LIMITS.MAX_INTERESTS);
  const langs = String(p.l ?? '').split(',').filter((x) => LANGUAGES.some((l) => l.id === x)).slice(0, MAX_LANGS);
  const cc = String(p.cc ?? '').toUpperCase();
  const out = { n, e: String(p.e || 'm01').slice(0, 8), b: String(p.b ?? '').trim().slice(0, LIMITS.BIO_MAX), i: ids.join(','), l: langs.join(',') };
  { const q = parseQ(p.q); if (q) out.q = `${q.id}|${q.a}`; } // 질문 카드(선택)
  { const m = cleanM(parseM(p.m).goals, parseM(p.m).times); if (m) out.m = m; } // 친구 목적·활동 시간대(선택)
  { const w = parseLangs(p.w); if (w.length) out.w = w.join(','); } // 배우고 싶은 언어(선택)
  { const r = parseR(p.r); if (r) out.r = cleanR(r.yy, r.kind, r.text); } // 그 시절 카드(선택)
  if (p.gd !== 'm' && p.gd !== 'f') throw new Error(t('pf.needGender')); // 성별은 필수
  out.gd = p.gd;
  if (p.photo === null || isPhotoUri(p.photo)) out.photo = p.photo; // 문자열=새 사진 업로드, null=사진 삭제, 없음=변경 없음
  if (validCountry(cc)) out.cc = cc; // 자기 선언 국가(선택). 인증된 위치가 아님
  // 활동 상태(선택): 알려진 키 + 자동 만료. 기간 키가 오면 새로 시작, 없으면 기존 만료 유지
  if (p.s && STATUS_BY_ID[p.s]) {
    out.s = p.s;
    out.sx = p.sxKey && STATUS_DURATIONS[p.sxKey] ? Date.now() + STATUS_DURATIONS[p.sxKey] : Number(p.sx) || Date.now() + STATUS_DURATIONS['4h'];
  }
  return out;
}

function phoneErrKey(e) {
  const c = e?.code || e?.message || '';
  if (/invalid-phone/.test(c)) return 'phone.err.invalid';
  if (/too-many|quota/.test(c)) return 'phone.err.tooMany';
  if (/invalid-verification|code-expired|no-pending/.test(c)) return 'phone.err.code';
  if (/already-in-use|provider-already-linked|account-exists/.test(c)) return 'phone.err.used';
  if (/captcha|recaptcha/.test(c)) return 'phone.err.captcha';
  return 'phone.err.generic';
}

const profileCache = new Map(); // v6.13.2
export async function startApp() {
  const prefs = load('prefs', {});
  store.set({
    radius: RADII_M.includes(prefs.radius) ? prefs.radius : DEFAULT_RADIUS_M,
    visible: prefs.visible !== false,
    autoRadius: prefs.autoRadius !== false,
    radiusAuto: null,
    sort: SORTS.includes(prefs.sort) ? prefs.sort : 'closest',
    filters: { ...DEFAULT_FILTERS, ...(prefs.filters || {}), fresh: FRESH_FILTERS.includes(prefs.filters?.fresh) ? prefs.filters.fresh : 'any' },
    sentWaves: load('sentWaves', {}),
    outgoingReq: load('outgoingReq', {}),
  });
  addEventListener('online', () => store.set({ online: true }));
  addEventListener('offline', () => store.set({ online: false }));
  store.set({ online: navigator.onLine });

  // v5.2.3: 캐시 기반 즉시 부팅 — 이전 로그인 기록과 저장된 내 프로필이 있으면 Firebase 확인(모바일에서 수 초)을 기다리지 않고 바로 앱 화면을 보여 준다.
  // 이후 Firebase 가 로그인 상태를 확인하면 실제 세션으로 교체되고, 로그아웃/만료/다른 계정이면 시작 화면으로 돌아간다. 캐시는 로그아웃·삭제 시 지운다.
  const bc = load('bootCache', null);
  if (load('authHint', null) === 'in' && bc?.uid && bc.profile && Date.now() - (bc.t || 0) < 30 * 864e5 && !store.get().user) {
    store.set({ phase: 'ready', user: { uid: bc.uid, name: '', anonymous: bc.anon === true, email: '', phone: '' }, profile: bc.profile, optimistic: true });
  }
  let backend;
  let ghostTimer = 0;
  try {
    backend = await createBackend();
  } catch (e) {
    console.error('[app] backend init failed', e);
    store.set({ phase: 'error', early: false, optimistic: false, error: t('err.server') });
    return;
  }
  store.set({ backendKind: backend.kind });
  setPhotoLoader((uid) => backend.getPhoto(uid));
  if (backend.kind === 'demo') (window.__ppippi ??= {}).backend = backend; // 테스트 전용 훅(데모에서만)

  const engine = createNearbyEngine({ backend, store });
  const countryEngine = createCountryEngine({ backend, store });
  const presence = createPresence({ backend, store });
  const sharing = createSharing({ backend, store });
  const shareSubs = new Map(); // 친구 uid → 구독 해제 (친구별로 구독해야 서버 규칙이 노드 단위로 적용됨)
  let session = null; // { unsubs, watcher }
  let safetyTimer = 0; let lastSos = 0;
  const calls = createCalls({ store, getBackend: () => backend, toast, t });

  const savePrefs = () => { const s = store.get(); save('prefs', { ...load('prefs', {}), radius: s.radius, visible: s.visible, autoRadius: s.autoRadius }); };

  // v3.4.0: 차단한 상대의 채팅방과 '숨긴' 채팅방(새 메시지가 오면 다시 나타남)은 목록에서 뺀다
  const PIN_MAX = 5;
  let rawChats = [];
  const paintChats = () => {
    const b = new Set(store.get().blocked);
    // v6.13.4: 내가 붙인 이름(pn)이 있으면 그 이름으로, 상단 고정(pin)은 맨 위(고정한 순서 최신 먼저), 나머지는 최근 메시지 순
    const list = rawChats.filter((c) => !b.has(c.w) && !(c.h && c.t <= c.h)).map((c) => (c.pn ? { ...c, n: c.pn, on: c.n } : c));
    list.sort((x, y) => ((y.pin > 0) - (x.pin > 0)) || (x.pin > 0 && y.pin > 0 ? y.pin - x.pin : y.t - x.t));
    store.set({ chats: list });
  };

  const pubInflight = new Set();
  // 새 신뢰 알림(보상·경고·제한·이의 결과)을 한 번만 토스트로 알린다. 마지막으로 본 시각은 이 기기에 저장.
  function announceTrustNotes(uid, notes) {
    const key = `trustSeen.${uid}`; const seen = load(key, null); const latest = notes.reduce((m, n) => Math.max(m, Number(n.t) || 0), 0);
    if (seen == null) { save(key, latest); return; } // 첫 로드: 과거 알림은 목록에만 두고 토스트는 띄우지 않는다
    const fresh = notes.filter((n) => Number(n.t) > seen).sort((a, b) => a.t - b.t).slice(-3);
    if (latest > seen) save(key, latest);
    fresh.forEach((n) => toast(noteText(n, t), ['warn', 'restrict', 'deduct'].includes(n.k) ? 'error' : 'ok'));
  }

  function enter(user, profile) {
    rawChats = [];
    session = { unsubs: [], watcher: null };
    store.set({ phase: 'ready', profile, optimistic: false });
    save('bootCache', { uid: user.uid, profile, anon: user.anonymous === true, t: Date.now() });
    session.unsubs.push(
      backend.onWaves(user.uid, (waves) => store.set({ waves })),
      backend.onChats(user.uid, (chats) => { rawChats = chats; paintChats(); }),
      backend.onBlocks(user.uid, (blocked) => { store.set({ blocked }); paintChats(); }),
      backend.onInvites(user.uid, (invites) => store.set({ invites })),
      backend.onAlerts?.(user.uid, (alerts) => store.set({ alerts })) ?? (() => {}),
      backend.onFriendRequests(user.uid, (friendRequests) => store.set({ friendRequests })),
      backend.onFriends(user.uid, (friends) => { store.set({ friends }); syncFriendShares(); pruneOutgoing(); }),
      // v5.6.0 신뢰·평판: 전부 읽기 전용 구독(서버가 쓴 값을 보여 줄 뿐, 클라이언트는 쓸 수 없다)
      backend.onTrust?.(user.uid, (raw) => store.set({ trust: raw })) ?? (() => {}),
      backend.onTrustTx?.(user.uid, (trustTx) => store.set({ trustTx })) ?? (() => {}),
      backend.onTrustWarns?.(user.uid, (trustWarns) => store.set({ trustWarns })) ?? (() => {}),
      backend.onAppeals?.(user.uid, (trustAppeals) => store.set({ trustAppeals })) ?? (() => {}),
      backend.onTrustNotes?.(user.uid, (trustNotes) => { store.set({ trustNotes }); announceTrustNotes(user.uid, trustNotes); }) ?? (() => {}),
    );
    backend.getTrustPolicy?.().then((trustPolicy) => { if (trustPolicy) store.set({ trustPolicy }); }).catch(() => {});
    sharing.start();
    calls.watchInbox(); // v3.18.0: 수신 전화 대기
    store.set({ safety: load(`safety.${user.uid}`, { trusted: [], trip: null }), aff: loadAff(user.uid), evRev: loadReviews(user.uid) });
    safetyTimer = setInterval(() => actions.safetyTick(), SAFETY.CHECK_MS);
    store.set({ ghostUntil: Number(load('prefs', {}).ghostUntil) || 0 }); // 시간 제한 고스트: 앱을 다시 열었을 때 만료됐으면 해제
    setTimeout(() => actions._armGhost(), 800); // sharing.start() 가 저장된 고스트 상태를 복원한 뒤
    // 국가: 프로필 값 → (없으면) 시간대/언어로 추정해 저장. 위치 권한과 무관하며 사용자가 프로필에서 바꿀 수 있다
    let cc = validCountry(profile.cc) ? profile.cc : '';
    if (!cc && !load('prefs', {}).ccOff) { // 사용자가 일부러 비운 경우(ccOff)에는 다시 채우지 않는다
      cc = detectCountry();
      if (cc) {
        profile = { ...profile, cc };
        store.set({ profile });
        backend.saveProfile(user.uid, profile, false).catch((e) => console.warn('[country] auto save failed', e));
      }
    }
    const pf = load('prefs', {});
    store.set({ country: normalizeScope(pf.country) || 'ALL', countryPick: validCountry(pf.countryPick) ? pf.countryPick : '', scope: pf.scope === 'country' ? 'country' : 'nearby' });
    engine.start();
    countryEngine.start();
    presence.start();
    autoLocate();
    const uidNow = store.get().user?.uid; if (uidNow && backend.reportNetwork) (typeof requestIdleCallback === 'function' ? requestIdleCallback : (f) => setTimeout(f, 1500))(() => backend.reportNetwork(uidNow));
  }

  store.subscribe(['profile'], () => { const st = store.get(); if (st.phase === 'ready' && !st.optimistic && st.user && st.profile) save('bootCache', { uid: st.user.uid, profile: st.profile, anon: st.user.anonymous === true, t: Date.now() }); });

  function syncFriendShares() {
    const uid = store.get().user?.uid;
    if (!uid) return;
    const want = new Set(store.get().friends.map((f) => f.uid));
    for (const [f, off] of shareSubs) if (!want.has(f)) { off(); shareSubs.delete(f); const { [f]: _, ...rest } = store.get().friendShares; store.set({ friendShares: rest }); }
    for (const f of want) {
      if (shareSubs.has(f)) continue;
      shareSubs.set(f, backend.onShare(uid, f, (node) => {
        const cur = store.get().friendShares;
        if (node) store.set({ friendShares: { ...cur, [f]: node } });
        else if (f in cur) { const { [f]: _, ...rest } = cur; store.set({ friendShares: rest }); }
      }));
    }
  }
  function pruneOutgoing() { // 친구가 된 상대는 "보낸 요청" 기록에서 제거
    const { friends, outgoingReq } = store.get();
    const next = { ...outgoingReq };
    let changed = false;
    for (const f of friends) if (next[f.uid]) { delete next[f.uid]; changed = true; }
    if (changed) { store.set({ outgoingReq: next }); save('outgoingReq', next); }
  }

  function leave() {
    calls.stopWatching();
    clearInterval(safetyTimer); safetyTimer = 0; store.set({ safety: { trusted: [], trip: null }, alerts: [], checkins: {}, myCheckin: 0, aff: { n: 0, w: {}, passed: {} }, evRev: {} });
    for (const off of shareSubs.values()) off();
    shareSubs.clear();
    sharing.teardown();
    session?.unsubs.forEach((u) => u());
    session?.watcher?.stop();
    session = null;
    engine.stop();
    countryEngine.stop();
    presence.stop();
    store.set({ nearOnline: [], locPub: null, countryUsers: [], countryCounts: [], countryPick: '', invites: [], countryStatus: 'idle', scope: 'nearby', me: null, nearby: [], waves: [], chats: [], blocked: [], friends: [], friendRequests: [], friendShares: {}, share: { m: 'off', x: 0 }, locStatus: 'idle', nearbyStatus: 'idle', updatedAt: 0 });
  }

  let cachedFix = false; // 저장해 둔 직전 위치로 먼저 시작했는가(실제 GPS 확인 전)
  function applyPosition(p, source) {
    if (source === 'gps') { cachedFix = false; save('lastFix', { lat: Math.round(p.lat * 1000) / 1000, lng: Math.round(p.lng * 1000) / 1000, t: Date.now() }); } // 대략 100m 단위(앱이 어차피 약 1km 격자만 공유)
    store.set({ me: { lat: p.lat, lng: p.lng, acc: p.acc ?? 0, source }, locStatus: 'ok', locError: '' });
  }

  function startWatcher() {
    session?.watcher?.stop();
    if (!session) return;
    session.watcher = createLocationWatcher(
      (p) => applyPosition(p, 'gps'),
      (e) => console.warn('[location] watch error', e.code),
    );
  }

  let locRetry = null; let locTries = 0;
  const LOC_RETRY_MS = [4000, 12000, 30000];
  // 앱으로 돌아왔는데 위치가 아직 없으면(백그라운드 중 실패 등) 다시 확인
  document.addEventListener('visibilitychange', () => {
    const s = store.get();
    if (!document.hidden && s.user && s.phase === 'ready' && !s.me && s.locStatus !== 'asking' && s.locStatus !== 'denied' && load('prefs', {}).locOk) { locTries = 0; actions.locate(true); }
  });
  /** 테스트 위치 안내 띠(관리자 확인용). 켜져 있는 동안 화면 아래쪽에 떠 있고 '해제'로 끈다 */
  function paintSimBanner() {
    document.getElementById('sim-banner')?.remove(); const sim = simInfo(); if (!sim) return;
    const b = document.createElement('div'); b.id = 'sim-banner'; b.className = 'sim-banner'; b.setAttribute('role', 'status');
    const sp = document.createElement('span'); sp.textContent = t('sim.banner', { n: `${sim.ko} (${sim.cc})` });
    const bt = document.createElement('button'); bt.type = 'button'; bt.textContent = t('sim.off'); bt.addEventListener('click', () => clearSim());
    b.append(sp, bt); document.body.append(b);
  }
  window.addEventListener(SIM_EVENT, () => { paintSimBanner(); if (!store.get().user) return; if (simInfo()) actions.applyTestLocation(); else actions.clearTestLocation(); });
  paintSimBanner();
  async function autoLocate() {
    if (simInfo()) { actions.applyTestLocation(); return; } // 관리자 테스트 위치가 켜져 있으면 실제 위치 대신 사용(게시·공유 안 함)
    if (load('prefs', {}).locOk && store.get().locStatus !== 'ok') store.set({ locStatus: 'asking' }); // 허용한 적 있는 기기: 권한 조회가 끝나기 전에 '내 위치 켜기' 버튼이 번쩍 보이지 않게
    let state = 'prompt';
    try { state = (await navigator.permissions?.query({ name: 'geolocation' }))?.state ?? 'prompt'; } catch { /* 일부 브라우저 미지원 */ }
    // iOS Safari 등은 허용한 뒤에도 permissions.query 가 'prompt' 를 돌려주고, 탭이 백그라운드에서 폐기돼 다시 열릴 때마다 위치 상태(메모리)가 초기화된다.
    // 그래서 "이전에 위치 확인에 성공한 적이 있으면" 안내 화면 없이 바로 다시 위치를 확인한다(이미 허용돼 있으면 팝업 없이 조용히 성공).
    if (state === 'granted' || (state !== 'denied' && load('prefs', {}).locOk)) {
      // v6.0.1: 30분 이내에 확인한 위치가 있으면 그 위치로 즉시 시작(내 주변·접속자 게시가 GPS 응답(수 초)을 기다리지 않는다) → 곧바로 실제 위치로 갱신
      const lf = load('lastFix', null);
      if (lf && Number.isFinite(lf.lat) && Number.isFinite(lf.lng) && Date.now() - Number(lf.t) < 30 * 60 * 1000 && !store.get().me) { cachedFix = true; store.set({ me: { lat: lf.lat, lng: lf.lng, acc: 0, source: 'gps' }, locStatus: 'ok', locError: '' }); }
      return actions.locate();
    }
    const manual = load('prefs', {}).manualLoc;
    if (manual && PRESETS.some((x) => x.id === manual)) return actions.useManualLocation(manual);
    store.set({ locStatus: state === 'denied' ? 'denied' : 'idle' });
  }

  backend.onAuth(async (user) => {
    if (session) leave();
    save('authHint', user ? 'in' : 'out');
    if (store.get().early) store.set({ early: false });
    if (!user) { remove('bootCache'); remove('lastUid'); remove('lastFix'); store.set({ phase: 'signedOut', user: null, profile: null, account: null, isAdmin: false, optimistic: false }); return; }
    save('lastUid', user.uid); // 다음 실행 때 Firebase 인증과 병렬로 프로필을 미리 읽는 데 쓴다
    if (store.get().optimistic && store.get().user?.uid !== user.uid) store.set({ profile: null, user: null }); // 다른 계정이면 캐시 화면 폐기
    store.set({ user });
    if (backend.isAdmin) backend.isAdmin().then((v) => { if (store.get().user?.uid === user.uid) store.set({ isAdmin: v === true }); }).catch(() => {});
    try {
      // v4.1.0: 계정 정보와 프로필을 동시에 읽는다(직렬 왕복 제거)
      const accountP = user.email && backend.getAccount ? backend.getAccount(user.uid).catch(() => null) : Promise.resolve(null); // 계정 정보는 선택
      const [account, profile] = await Promise.all([accountP, backend.getMyProfile(user.uid)]);
      store.set({ account });
      const pend = load('pendingCleanup', null);
      if (pend && pend.uid === user.uid) { // 이전 로그아웃에서 철회가 덜 끝났다면 재시도
        try { await backend.removeLocation(user.uid); remove('pendingCleanup'); setTimeout(() => sharing.stop().catch(() => {}), 3000); } catch (e) { console.warn('[cleanup] retry failed', e); } // 친구 목록 로드 후 공유 철회까지 재시도
      }
      if (profile) enter(user, profile);
      else store.set({ phase: 'needProfile', profile: null, optimistic: false });
    } catch (e) {
      console.error('[app] profile load failed', e);
      store.set({ phase: 'error', error: t('err.profileLoad'), optimistic: false });
    }
  });

  const safe = async (fn, failMsg) => {
    try { return await fn(); } catch (e) { console.warn('[action]', e); toast(failMsg || e.message || t('err.generic'), 'error'); return undefined; }
  };

  /** v6.18.0: 소셜 로그인 공통 — 팝업을 닫은 경우는 조용히 넘기고, 같은 이메일이 다른 방식으로 가입돼 있으면 안내한다 */
  let socialBusy = false;
  const socialSignIn = async (fn) => {
    if (socialBusy) return undefined; // v6.18.1: 팝업이 열려 있는 동안 또 눌러도 두 번째 팝업을 열지 않는다(Firebase 내부 오류 방지)
    socialBusy = true;
    save('consentAt', Date.now());
    try { return await fn(); } catch (e) {
      const c0 = String(e?.code || e?.message || '');
      if (/popup-blocked/.test(c0)) { console.warn('[action]', e); toast(isInAppBrowser() ? t('err.signin.inapp') : t('err.signin.popup'), 'error', 0); return undefined; }
      const c = String(e?.code || e?.message || '');
      console.warn('[action]', e);
      if (/popup-closed-by-user|cancelled-popup-request|user-cancelled/.test(c)) return undefined;
      // v6.20.2: 일반 실패 문구에 오류 코드를 붙여 원인을 알 수 있게 하고, Safari 에서 흔한 저장소 차단은 따로 안내한다. 0 = 직접 닫을 때까지 표시(v6.18.2)
      const code = (c.match(/auth\/[a-z-]+/) || [])[0] || '';
      const msg = /account-exists-with-different-credential/.test(c) ? t('err.signin.other') : /operation-not-allowed/.test(c) ? t('err.signin.off')
        : /web-storage-unsupported|operation-not-supported-in-this-environment/.test(c) ? t('err.signin.storage')
        : /unauthorized-domain/.test(c) ? t('err.signin.domain') : t('err.signin');
      toast(code ? `${msg} (${code})` : msg, 'error', 0);
      return undefined;
    } finally { socialBusy = false; }
  };

  Object.assign(actions, {
    // 동의 체크 후 시작하는 모든 경로(Google/게스트/회원가입)는 동의 시각을 기록해 두었다가 프로필 생성 시 users/{uid}/ag 로 저장한다
    signInGoogle() {
      // v6.20.1: 앱 안 브라우저(카카오톡 등)에서는 Google 이 로그인을 거부한다 — 시도하지 않고 외부 브라우저로 안내
      if (isInAppBrowser()) { toast(t('err.signin.inapp'), 'error', 0); return undefined; }
      return socialSignIn(() => backend.signInGoogle());
    },
    signInFacebook() { return socialSignIn(() => backend.signInFacebook()); },
    signInGuest() { save('consentAt', Date.now()); return safe(() => backend.signInGuest(), t('err.guest')); },
    // 이메일 계정: 성공 시 null, 실패 시 메시지 문자열 반환(폼 안에 표시)
    /** 이메일 중복 확인: 'ok' | 'taken' | 'bad' | 'error' */
    async checkEmail(email) {
      const eml = String(email).trim();
      if (!validEmail(eml)) return 'bad';
      if (!backend.checkEmailAvailable) return 'ok';
      try { return (await backend.checkEmailAvailable(eml)) ? 'ok' : 'taken'; } catch (e) { console.warn('[auth] email check', e); return 'error'; }
    },
    async checkId(id) {
      if (!validId(id)) return 'bad';
      try { return (await backend.checkIdAvailable(normalizeId(id))) ? 'ok' : 'taken'; } catch (e) { console.warn('[auth] id check', e); return 'error'; }
    },
    async signUp({ email, id, password, agree, news = false }) {
      const eml = String(email).trim();
      if (!agree) return t('auth.err.agree');
      if (!validEmail(eml)) return t('auth.emailBad');
      if (!validId(id)) return t('auth.idBad');
      if (!passwordChecks(password).ok) return t('auth.err.weakPw');
      save('consentAt', Date.now()); save('consentVer', '2026-12'); save('consentNews', news === true); // 동의 기록(필수 약관 시각·버전, 선택 항목)
      try { await backend.signUpEmail({ id: normalizeId(id), email: eml, password }); return null; } catch (e) { console.warn('[auth] signUp', e); return t(authErrorKey(e)); }
    },
    async resendVerification() { try { await backend.resendVerification?.(); toast(t('ver.sent'), 'ok'); return true; } catch (e) { console.warn('[auth] resend', e); toast(t('ver.fail'), 'error'); return false; } },
    async refreshVerified() {
      try { const ok = await backend.refreshVerified?.(); const s = store.get(); if (ok && s.user && s.user.emailVerified !== true) store.set({ user: { ...s.user, emailVerified: true } }); return ok === true; } catch (e) { console.warn('[auth] refreshVerified', e); return false; }
    },
    async login(idOrEmail, password) {
      if (!String(idOrEmail).trim() || !password) return t('auth.err.badCreds');
      try { await backend.signInWithId(idOrEmail, password); return null; } catch (e) { console.warn('[auth] login', e); return t(authErrorKey(e)); }
    },
    /** 비밀번호 변경: 성공이면 null, 실패면 사용자 메시지 */
    async changePassword(current, next) {
      if (!current) return t('prof.pwWrong');
      if (!passwordChecks(next).ok) return t('auth.err.weakPw');
      if (next === current) return t('prof.pwSame');
      try { await backend.changePassword(current, next); return null; } catch (e) {
        console.warn('[auth] changePassword', e);
        return t(/invalid-credential|wrong-password/.test(e?.code || e?.message || '') ? 'prof.pwWrong' : authErrorKey(e));
      }
    },
    async resetPassword(idOrEmail) {
      const v = String(idOrEmail).trim();
      if (!v || (v.includes('@') && !validEmail(v))) return { error: t('auth.emailBad') };
      try { const r = await backend.sendPasswordReset(v); return { sent: true, demo: Boolean(r?.demo) }; } catch (e) { console.warn('[auth] reset', e); return { error: t(authErrorKey(e)) }; }
    },
    // 로그아웃: 위치 공유 철회 → 발견용 위치 삭제 → 로컬 상태 정리 → 세션 종료. 네트워크 실패 시 다음 로그인에서 재시도할 정리 표식을 남긴다.
    async signOut() {
      const st = store.get();
      const uid = st.user?.uid;
      let clean = true;
      if (uid) {
        try { await backend.clearShares(uid, st.friends.map((f) => f.uid)); } catch (e) { clean = false; console.warn('[logout] share revoke failed', e); }
        try { await sharing.stop(); } catch { clean = false; }
        try { await backend.removeLocation(uid); } catch (e) { clean = false; console.warn('[logout] location remove failed', e); }
        try { await backend.removeOnline(uid); } catch (e) { clean = false; console.warn('[logout] online remove failed', e); }
        if (!clean) save('pendingCleanup', { uid, at: Date.now() });
      }
      presence.stop();
      countryEngine.stop();
      for (const k of ['sentWaves', 'outgoingReq']) remove(k);
      store.set({ me: null, nearby: [], friendShares: {}, sentWaves: {}, outgoingReq: {}, share: { m: 'off', x: 0 }, trust: null, trustTx: [], trustWarns: [], trustNotes: [], trustAppeals: {} });
      try { await backend.signOut(); } catch (e) { console.warn('[logout] signOut failed', e); toast(t('err.generic'), 'error'); return false; }
      if (!clean) toast(t('err.logoutPartial'), 'error');
      return true;
    },

    async saveProfile(raw) {
      const s = store.get();
      let profile;
      try { profile = normalizeProfile(raw); } catch (e) { toast(e.message, 'error'); return false; }
      const photo = profile.photo; delete profile.photo; // 큰 데이터는 store 에 넣지 않는다
      const isNew = s.phase === 'needProfile';
      if (isNew) { // 사용자 종속 정보: 동의 시각/만 18세 확인(users/{uid}), 이메일 가입이면 아이디도 함께
        const ag = load('consentAt', 0);
        if (ag) { profile.ag = ag; profile.a18 = true; }
        if (s.account?.id) profile.u = s.account.id;
      }
      save('prefs', { ...load('prefs', {}), ccOff: !profile.cc });
      const ok = await safe(() => backend.saveProfile(s.user.uid, profile, isNew, photo).then(() => true), t('err.profileSave'));
      if (!ok) return false;
      if (isNew) enter(s.user, profile);
      else { const { s: _s, sx: _sx, l: _l, w: _w, r: _r, cc: _cc, q: _q, m: _m, ...keep } = s.profile ?? {}; store.set({ profile: { ...keep, ...profile } }); } // 비운 상태/언어는 남지 않게 교체
      toast(isNew ? t('ok.welcome') : t('ok.saved'), 'ok');
      return true;
    },

    async locate(relaxed = false) {
      if (simInfo()) { actions.applyTestLocation(); toast(t('sim.active', { n: simInfo().ko })); return; } // 테스트 위치 중에는 실제 위치로 덮어쓰지 않는다
      store.set({ locStatus: 'asking' });
      try {
        const p = await getCurrentPosition(relaxed ? { maximumAge: 10 * 60 * 1000, timeout: 20000 } : undefined);
        locTries = 0;
        applyPosition(p, 'gps');
        startWatcher();
        save('prefs', { ...load('prefs', {}), locOk: true });
      } catch (e) {
        if (e.code === 'DENIED') {
          store.set({ locStatus: 'denied', locError: e.message });
          save('prefs', { ...load('prefs', {}), locOk: false }); remove('lastFix');
          if (cachedFix) { cachedFix = false; store.set({ me: null }); } // 저장 위치로 시작했지만 권한이 거부됐다면 위치를 거둔다
          return;
        }
        // v6.3.0: 이미 허용한 적이 있는 기기의 일시적 실패(시간 초과/신호 없음)는 '내 위치 켜기' 버튼을 띄우지 않고 상태를 '확인 중'으로 둔 채 최대 3번 조용히 다시 시도한다(실내·터널·백그라운드 복귀 직후에 흔함)
        if (load('prefs', {}).locOk && locTries < LOC_RETRY_MS.length && store.get().user) {
          const wait = LOC_RETRY_MS[locTries]; locTries += 1;
          store.set({ locStatus: 'asking', locError: e.message });
          clearTimeout(locRetry);
          locRetry = setTimeout(() => { locRetry = null; if (store.get().locStatus !== 'ok' && store.get().user) actions.locate(true); }, wait);
          return;
        }
        store.set({ locStatus: 'unavailable', locError: e.message });
      }
    },
    /** 관리자 테스트 위치(locsim)를 내 위치로 적용. source 'manual' 이라 서버에 게시되지 않는다 */
    applyTestLocation() {
      const sim = simInfo(); if (!sim) return;
      session?.watcher?.stop();
      applyPosition({ lat: sim.lat, lng: sim.lng, acc: 0 }, 'manual');
      store.set({ simLoc: sim.cc });
    },
    clearTestLocation() { store.set({ simLoc: '', me: null, locStatus: 'idle' }); if (store.get().user) autoLocate(); },
    useManualLocation(id) {
      const preset = PRESETS.find((x) => x.id === id);
      if (!preset) return;
      session?.watcher?.stop();
      applyPosition({ lat: preset.lat, lng: preset.lng, acc: 0 }, 'manual');
      save('prefs', { ...load('prefs', {}), manualLoc: id, locOk: false }); // 직접 고른 지역을 우선(다음 접속 때 GPS 로 덮어쓰지 않음)
    },
    setRadius(m) { store.set({ radius: m, radiusAuto: null }); savePrefs(); },
    setAutoRadius(on) { store.set({ autoRadius: Boolean(on), radiusAuto: null }); savePrefs(); },
    setFilter(patch) {
      const f = { ...store.get().filters, ...patch };
      if (!FRESH_FILTERS.includes(f.fresh)) f.fresh = 'any';
      f.active = Boolean(f.active);
      f.verified = Boolean(f.verified);
      f.country = validCountry(f.country) ? f.country : '';
      f.purpose = STATUS_BY_ID[f.purpose] ? f.purpose : '';
      store.set({ filters: f });
      save('prefs', { ...load('prefs', {}), filters: f });
    },
    setVisible(v) { store.set({ visible: v }); savePrefs(); },
    /** 목록 범위: nearby | country */
    setScope(v) {
      if (v !== 'nearby' && v !== 'country') return;
      store.set({ scope: v });
      save('prefs', { ...load('prefs', {}), scope: v });
    },
    /** 국가별 목록의 조회 국가('ALL' 또는 alpha-2) */
    setCountry(v) {
      const c = normalizeScope(v);
      if (!c) return;
      store.set({ country: c });
      save('prefs', { ...load('prefs', {}), country: c });
    },
    /** 국가별 '전체' 목록에서 칩으로 국가를 좁힌다(서버 재조회 없이 기기에서 필터). '' = 전체 */
    setCountryPick(v) {
      const c = validCountry(v) ? v : '';
      store.set({ countryPick: c });
      save('prefs', { ...load('prefs', {}), countryPick: c });
    },
    refreshCountry: () => countryEngine.refreshNow(),
    /** v3.14.0: 전화 인증. phone 은 E.164(+62…). 실패하면 { ok:false, key } 로 i18n 키를 돌려준다 */
    async phoneStart(phone) {
      const p = String(phone || '').replace(/[\s-]/g, '');
      if (!PHONE.RE.test(p)) return { ok: false, key: 'phone.err.invalid' };
      try { await backend.phoneStart(p, 'phone-recaptcha'); return { ok: true }; } catch (e) { return { ok: false, key: phoneErrKey(e) }; }
    },
    async phoneConfirm(code) {
      const c = String(code || '').trim();
      if (!PHONE.CODE_RE.test(c)) return { ok: false, key: 'phone.err.code' };
      try {
        const phone = await backend.phoneConfirm(c);
        const s = store.get();
        await safe(() => backend.setPhoneVerified(s.user.uid), t('err.profileSave'));
        store.set({ user: { ...s.user, phone }, profile: { ...(s.profile ?? {}), pv: true } });
        toast(t('phone.done'), 'ok');
        return { ok: true };
      } catch (e) { return { ok: false, key: phoneErrKey(e) }; }
    },
    /** v3.13.0: 지도 접속자 패널용 — 모든 국가의 접속자(나·차단·오래된 하트비트 제외). 목록 화면의 범위/국가 선택과 무관하다. */
    async loadOnlineAll() {
      const cur = store.get();
      if (!cur.user) return [];
      const rows = await backend.queryCountry(COUNTRY_ALL, COUNTRY_LIMITS.MAX_RESULTS);
      const blocked = new Set(cur.blocked);
      const now = Date.now();
      return rows
        .filter((r) => r.uid !== cur.user.uid && !blocked.has(r.uid) && validCountry(r.cc) && now - r.t <= COUNTRY_LIMITS.STALE_MS)
        .map((r) => ({ uid: r.uid, cc: r.cc, gd: r.gd || '', t: r.t, n: r.n, e: r.e, b: r.b || '', q: r.q || '', m: r.m || '', i: r.i || '', l: r.l || '', s: r.s || '', sx: r.sx || 0, pv: r.pv === true }))
        .sort((a, b) => b.t - a.t);
    },
    /** 알림을 켠 뒤 FCM 토큰 등록(구성돼 있을 때만) */
    async registerPush() { const u = store.get().user; return u ? backend.registerPush(u.uid) : { ok: false }; },
    // ───── v3.20.0 안전 약속 · SOS ─────
    safetySave(patch) { const u = store.get().user; if (!u) return; const next = { ...store.get().safety, ...patch }; store.set({ safety: next }); save(`safety.${u.uid}`, next); },
    safetySetTrusted(uids) { const s = store.get(); actions.safetySave({ trusted: cleanTrusted(uids, s.friends.map((f) => f.uid)) }); },
    /** 안전 연락처(친구)에게 알림 전송. 반환: 보낸 사람 수 */
    async safetyNotify(kind, extra = {}) {
      const s = store.get(); const me = { uid: s.user.uid, n: s.profile?.n || '', e: s.profile?.e || '' };
      const targets = cleanTrusted(s.safety.trusted, s.friends.map((f) => f.uid));
      let n = 0;
      for (const to of targets) { try { await backend.alertSend(to, me, { k: kind, ...extra }); n += 1; } catch { /* 한 명 실패해도 계속 */ } }
      return n;
    },
    async tripStart(form) {
      const s = store.get();
      if (!cleanTrusted(s.safety.trusted, s.friends.map((f) => f.uid)).length) { toast(t('sf.needTrusted'), 'error'); return false; }
      const c = cleanTrip(form); if (!c.ok) { toast(t(c.key), 'error'); return false; }
      actions.safetySave({ trip: c.trip });
      const n = await actions.safetyNotify('start', { p: c.trip.place, at: c.trip.at });
      toast(t('sf.started', { n }), 'ok'); return true;
    },
    async tripMark(kind) { // 'arrive' | 'home'
      const tr = store.get().safety.trip; if (!tr) return false;
      const key = kind === 'arrive' ? 'arrived' : 'home';
      if (tr[key]) return true;
      actions.safetySave({ trip: { ...tr, [key]: Date.now() } });
      await actions.safetyNotify(kind, { p: tr.place, at: tr.at });
      toast(t(kind === 'arrive' ? 'sf.arrivedSent' : 'sf.homeSent'), 'ok');
      return true;
    },
    tripEnd() { actions.safetySave({ trip: null }); },
    tripPrefill: (p) => { try { sessionStorage.setItem('ppippi.tripPrefill', JSON.stringify(p)); } catch { /* 무시 */ } },
    /** 1분마다: 귀가 확인 지연 알림 + 자동 도착(약속 장소 좌표가 있을 때) */
    async safetyTick() {
      const s = store.get(); const tr = s.safety?.trip; if (!tr || s.phase !== 'ready') return;
      if (shouldAutoArrive(tr, s.me)) await actions.tripMark('arrive');
      else if (isLate(tr)) { actions.safetySave({ trip: { ...tr, late: Date.now() } }); await actions.safetyNotify('late', { p: tr.place, at: tr.at }); toast(t('sf.lateSent'), 'error'); }
    },
    async sosSend() {
      const s = store.get(); if (Date.now() - lastSos < SAFETY.SOS_COOLDOWN_MS) { toast(t('sf.sosWait')); return 0; }
      if (!cleanTrusted(s.safety.trusted, s.friends.map((f) => f.uid)).length) { toast(t('sf.needTrusted'), 'error'); return 0; }
      lastSos = Date.now();
      const extra = s.me ? { a: roundLoc(s.me.lat), o: roundLoc(s.me.lng) } : {};
      const n = await actions.safetyNotify('sos', extra);
      toast(t('sf.sosSent', { n }), 'ok'); return n;
    },
    // ───── v3.21.0 안부 확인 ─────
    async checkinLoad() {
      const s = store.get(); if (!s.user) return;
      const [mine, ...others] = await Promise.all([backend.checkinGet(s.user.uid), ...s.friends.map((f) => backend.checkinGet(f.uid))]);
      const map = {}; s.friends.forEach((f, i) => { map[f.uid] = others[i]; });
      store.set({ checkins: map, myCheckin: mine });
    },
    async checkinNow() {
      const s = store.get(); if (!s.user) return false;
      try { await backend.checkinSet(s.user.uid); } catch { toast(t('ck.fail'), 'error'); return false; }
      store.set({ myCheckin: Date.now() });
      const n = await actions.safetyNotify('fine', {});
      toast(t(n ? 'ck.done' : 'ck.doneSolo', { n }), 'ok'); return true;
    },
    // ───── v6.11.0 출석 체크인: 오늘 날짜(기기 현지)를 하루 한 번 기록, 횟수·계급·개근은 날짜 목록에서 계산 ─────
    async attendLoad() {
      const s = store.get(); if (!s.user || s.user.anonymous) return null;
      const [days, adj] = await Promise.all([backend.attendLoad(s.user.uid), backend.attendAdjLoad?.(s.user.uid)]);
      if (days) store.set({ attend: { days: days.filter(isDayKey), adj: normAdj(adj), loaded: true, err: false } });
      else store.set({ attend: { ...s.attend, loaded: true, err: true } });
      return days;
    },
    /** 'ok' | 'exists' | 'fail' | 'guest'. 성공하면 계급이 오르는지(rankUp)도 알림으로 보여 준다. */
    async attendNow() {
      const s = store.get(); if (!s.user || s.user.anonymous) return 'guest';
      const key = dayKey(); const before = summarize(s.attend.days, key, s.attend.adj);
      const r = await backend.attendCheckIn(s.user.uid, key);
      if (r === 'fail') { toast(t('att.fail'), 'error'); return r; }
      const days = s.attend.days.includes(key) ? s.attend.days : [...s.attend.days, key];
      store.set({ attend: { days, adj: s.attend.adj, loaded: true, err: false } });
      const after = summarize(days, key, s.attend.adj);
      if (r === 'ok') {
        const up = after.rank.lv > before.rank.lv;
        toast(up ? t('att.rankUp', { r: t(`att.rank.${after.rank.id}`) }) : after.weekFull && !before.weekFull ? t('att.weekFull') : t('att.done', { n: after.total }), 'ok');
      }
      return r;
    },
    placeData: (cc, pair) => backend.placeData?.(cc, pair) ?? null,
    alertClear: (id) => backend.alertClear?.(store.get().user.uid, id),
    // ───── v3.19.0 동네 모임 ─────
    /** 내 주변 + 내가 연 모임. 각 항목에 my('' | 'req' | 'ok' | 'host'), reqs(주최자: 신청 목록) 부착 */
    async eventsLoad() {
      const s = store.get(); if (!s.user) return { list: [], noLoc: true };
      const uid = s.user.uid;
      const warn = (k) => (e) => { console.warn(`[events] ${k} 조회 실패(규칙 확인):`, e?.code || e?.message || e); return []; }; // v6.0.6: 실패를 조용히 삼키지 않는다
      const [near, mine] = await Promise.all([s.me ? backend.eventsNearby(s.me.lat, s.me.lng, Math.max(s.radius, 5000)).catch(warn('근처')) : [], backend.eventsMine(uid).catch(warn('내 모임'))]);
      const seen = new Set(); const blocked = new Set(s.blocked);
      const all = [...mine, ...near].filter((e) => !seen.has(e.id) && seen.add(e.id) && !blocked.has(e.h));
      const rows = all.filter((e) => isLive(e));
      const endedRows = all.filter((e) => !isLive(e) && Date.now() - Number(e.at) <= 7 * 24 * 3600000); // v5.8.0: 후기 대상(끝난 지 7일 이내)
      const list = await Promise.all(rows.map(async (e) => {
        if (e.h === uid) { const j = await backend.eventJoinList(e.id).catch(() => []); return { ...e, my: 'host', reqs: j }; }
        const j = await backend.eventJoinGet(e.id, uid).catch(() => null);
        return { ...e, my: j?.s || '' };
      }));
      const endedAll = await Promise.all(endedRows.map(async (e) => {
        if (e.h === uid) return { ...e, my: 'host' };
        const j = await backend.eventJoinGet(e.id, uid).catch(() => null);
        return { ...e, my: j?.s || '' };
      }));
      const ended = pendingReviews(endedAll, store.get().evRev || {});
      return { list: list.sort((a, b) => a.at - b.at), ended, noLoc: !s.me };
    },
    /** v5.8.0 모임 후기(이 기기에만 저장). r: 1 좋았어요 · 0 보통 · -1 별로. 좋았던 주최자/주제는 다음 추천에서 위로 */
    eventReview(ev, r) {
      const s = store.get(); if (!s.user || !ev?.id) return false;
      const next = addReview(s.evRev || {}, ev, r);
      store.set({ evRev: next }); saveReviews(s.user.uid, next);
      toast(t(r > 0 ? 'evr.thanksUp' : r < 0 ? 'evr.thanksDown' : 'evr.thanks'), 'ok');
      return true;
    },
    async eventCreate(form) {
      const s = store.get();
      if (!s.me) { toast(t('ev.needLoc'), 'error'); return false; }
      const c = cleanEvent(form); if (!c.ok) { toast(t(c.key), 'error'); return false; }
      const mine = await backend.eventsMine(s.user.uid).catch(() => []);
      if (mine.filter(isLive).length >= EVENTS.MAX_ACTIVE_PER_HOST) { toast(t('ev.err.max', { n: EVENTS.MAX_ACTIVE_PER_HOST }), 'error'); return false; }
      const ev = { ...c.ev, h: s.user.uid, hn: s.profile.n, he: s.profile.e, g: geoEncode(s.me.lat, s.me.lng, GEO.STORE_PRECISION), pv: s.profile.pv === true };
      const r = await safe(() => backend.eventCreate(ev), t('ev.err.create'));
      const id = r && typeof r === 'object' ? r.id : r;
      if (id) toast(r?.noGroup ? t('ev.createdNoChat') : t('ev.created'), r?.noGroup ? 'info' : 'ok');
      return Boolean(id);
    },
    async eventJoin(ev) {
      const s = store.get();
      if (PHONE.REQUIRE_FOR_WAVE && !s.user?.phone) { toast(t('phone.needForWave'), 'error'); location.hash = '#/profile'; return false; }
      const ok = await safe(() => backend.eventJoinSet(ev.id, s.user.uid, { n: s.profile.n, e: s.profile.e }).then(() => true), t('ev.err.join'));
      if (ok) toast(t('ev.requested'), 'ok');
      return Boolean(ok);
    },
    eventLeave: (ev) => safe(() => backend.eventJoinDel(ev.id, store.get().user.uid).then(() => true), t('err.generic')),
    eventDecide: (ev, target, ok) => safe(() => backend.eventDecide(ev, target, ok, { uid: store.get().user.uid, n: store.get().profile.n, e: store.get().profile.e }).then(() => true), t('err.generic')),
    eventCancel: (ev) => safe(() => backend.eventCancel(ev.id).then(() => true), t('err.generic')),
    // ───── v3.18.0 음성 통화 ─────
    callStart: (chatId) => (actions.guestGate('call') ? undefined : calls.start(chatId)),
    callAccept: () => calls.accept(),
    callDecline: () => calls.decline(),
    callHangup: () => calls.hangup(),
    callMute: () => calls.toggleMute(),
    // ───── v3.17.0 매일 추천 · 서로 좋아요 ─────
    /** 오늘의 추천 목록(하루 고정). 반환: {picks:[{...card, act}], left} */
    dailyPicks() {
      const s = store.get();
      if (!s.user || s.phase !== 'ready') return { picks: [], left: 0 };
      const ex = new Set([s.user.uid, ...s.blocked, ...Object.keys(s.aff?.passed || {}).filter((u) => recentlyPassed(s.aff, u)), ...s.friends.map((f) => f.uid), ...s.chats.filter((c) => !c.g).map((c) => c.w)]);
      const seen = new Set(s.nearby.map((u) => u.uid));
      const cands = [...s.nearby, ...s.countryUsers.filter((u) => !seen.has(u.uid) && seen.add(u.uid)), ...s.dailyPool.filter((u) => !seen.has(u.uid) && seen.add(u.uid))];
      const stored = loadState(s.user.uid);
      // 첫 목록이 로딩되는 중(후보가 일부뿐)에는 오늘 추천을 확정하지 않는다: 품질이 떨어진 5명이 하루 동안 고정되는 것을 막음
      if (!stored.picks.length && !s.dailyPoolAt) return { picks: [], left: 0 };
      const st = ensurePicks(s.user.uid, cands, { excluded: ex });
      const picks = st.picks.filter((p) => !s.blocked.includes(p.uid)).map((p) => ({ ...p, act: st.acts[p.uid] || '' }));
      return { picks, left: picks.filter((p) => !p.act).length };
    },
    /** 추천 후보 풀 갱신(전체 접속자 조회 → 호환성 점수 계산). 60초 이내 재호출은 무시 */
    async refreshDailyPool() {
      const s = store.get();
      if (!s.user || s.phase !== 'ready' || Date.now() - s.dailyPoolAt < 60000) return;
      store.set({ dailyPoolAt: Date.now() });
      try {
        const rows = await actions.loadOnlineAll();
        const me = { i: s.profile?.i, l: s.profile?.l, s: s.profile?.s, sx: s.profile?.sx, m: s.profile?.m, cc: s.profile?.cc };
        const now = Date.now();
        store.set({ dailyPool: rows.map((u) => ({ ...u, compat: compatibility(me, u, { radius: s.radius, now, affinity: (o) => affinityScore(store.get().aff, o) }) })) });
      } catch { store.set({ dailyPool: [] }); }
    },
    /** 좋아요: 상대가 이미 나에게 인사했다면 곧바로 수락 → 대화방 열림(match). 아니면 인사를 보낸다(상대가 수락하면 연결). 반환: 'match' | 'liked' | '' */
    async dailyLike(uid) {
      const s = store.get();
      const card = s.nearby.find((u) => u.uid === uid) || s.countryUsers.find((u) => u.uid === uid) || s.dailyPool.find((u) => u.uid === uid) || loadDailyCard(s.user.uid, uid);
      if (!card) return '';
      const incoming = s.waves.find((w) => w.from === uid);
      if (incoming) {
        const chatId = await actions.acceptWave(incoming);
        if (!chatId) return '';
        markAct(s.user.uid, uid, 'match'); actions._learn(card, 'match'); store.set({ dailyTick: (store.get().dailyTick || 0) + 1 });
        return { result: 'match', chatId, card };
      }
      const before = store.get().sentWaves[uid];
      await actions.wave(card);
      if (store.get().sentWaves[uid] === before) return ''; // 실패(또는 대기 시간 중)
      markAct(s.user.uid, uid, 'like'); actions._learn(card, 'like'); store.set({ dailyTick: (store.get().dailyTick || 0) + 1 });
      return { result: 'liked', card };
    },
    /** 온디바이스 취향 학습(서버로 보내지 않음) */
    _learn(card, act) { const s = store.get(); if (!s.user || !card) return; const next = learn(s.aff, card, act); store.set({ aff: next }); saveAff(s.user.uid, next); },
    dailyPass(uid) {
      const s = store.get(); markAct(s.user.uid, uid, 'pass');
      const card = s.dailyPool.find((u) => u.uid === uid) || loadDailyCard(s.user.uid, uid); actions._learn(card ? { ...card, uid } : null, 'pass');
      store.set({ dailyTick: (s.dailyTick || 0) + 1 });
    },
    // ───── v3.16.0 운영자 ─────
    getPhoto: (uid) => backend.getPhoto(uid),
    /** v6.12.7: 대화방 참여자 카드(이름·아바타). 한 번 읽은 사람은 세션 동안 캐시 */
    async memberCards(uids) {
      const miss = [...new Set(uids)].filter((u) => u && !cardCache.has(u));
      if (miss.length && backend?.getCards) { const got = await backend.getCards(miss).catch(() => ({})); miss.forEach((u) => cardCache.set(u, got[u] || null)); }
      const out = {}; uids.forEach((u) => { const c = cardCache.get(u); if (c) out[u] = c; }); return out;
    },
    publicSettings: () => (backend?.getPublicSettings ? backend.getPublicSettings() : Promise.resolve({})),
    setSort(v) { if (!SORTS.includes(v)) return; store.set({ sort: v }); save('prefs', { ...load('prefs', {}), sort: v }); },
    refreshNearby: () => engine.refreshNow(),
    getMetrics: () => engine.metrics,

    /** 게스트(익명)는 둘러보기만 가능: 메시지·대화·인사·친구요청·통화는 회원가입을 유도한다. 게스트면 true */
    guestGate(why = '') {
      if (!store.get().user?.anonymous) return false;
      store.set({ guestGate: { why, at: Date.now() } });
      return true;
    },
    async wave(person) {
      if (actions.guestGate('wave')) return;
      const s = store.get();
      if (PHONE.REQUIRE_FOR_WAVE && !s.user?.phone) { toast(t('phone.needForWave'), 'error'); location.hash = '#/profile'; return; }
      if (newbieWaveLeft(s.profile, s.sentWaves) <= 0) { toast(t('newbie.waveLimit', { n: NEWBIE.MAX_WAVES }), 'error'); return; }
      const last = s.sentWaves[person.uid];
      if (last && Date.now() - last < LIMITS.WAVE_COOLDOWN_MS) { toast(t('wave.already')); return; }
      const ok = await safe(() => backend.sendWave(person.uid, s.user.uid, { n: s.profile.n, e: s.profile.e }).then(() => true), t('wave.fail'));
      if (!ok) return;
      const sentWaves = { ...s.sentWaves, [person.uid]: Date.now() };
      store.set({ sentWaves });
      save('sentWaves', sentWaves);
      toast(t('wave.sent', { name: person.n }), 'ok');
    },
    declineWave: (w) => safe(() => backend.declineWave(store.get().user.uid, w.from)),
    async acceptWave(w) {
      if (actions.guestGate('chat')) return undefined;
      const s = store.get();
      // v5.9.7: 이미 이 사람과 대화방이 있으면(규칙상 chats 는 새로 만들 수만 있다) 방을 다시 만들지 않고 인사만 지우고 기존 방으로 연결한다
      const ex = s.chats.find((c) => c.w === w.from && !c.g);
      if (ex) { await safe(() => backend.declineWave(s.user.uid, w.from), t('err.accept')); return ex.id; }
      return safe(() => backend.acceptWave({ uid: s.user.uid, n: s.profile.n, e: s.profile.e }, { uid: w.from, n: w.n, e: w.e }), t('err.accept'));
    },
    chatIdWith: (uid) => pairId(store.get().user.uid, uid),
    findChatWith: (uid) => store.get().chats.find((c) => c.w === uid),

    subscribeMessages: (chatId, cb, onError) => backend.onMessages(chatId, cb, onError),
    /** 상대 평판 배지(공개 노드) 지연 조회. 징계 정보는 공개 노드에 없다. */
    async loadTrustPub(uids) {
      const cur = store.get().trustPub; const need = [...new Set(uids)].filter((u) => u && !(u in cur) && !pubInflight.has(u)); if (!need.length || !backend.getTrustPub) return;
      need.forEach((u) => pubInflight.add(u));
      const got = await backend.getTrustPub(need).catch(() => ({})); need.forEach((u) => pubInflight.delete(u)); store.set({ trustPub: { ...store.get().trustPub, ...Object.fromEntries(need.map((u) => [u, got[u] || null])) } });
    },
    async submitAppeal(wid, why, ev = '') {
      const s = store.get(); if (!String(why).trim()) return false;
      const ok = await safe(() => backend.submitAppeal(s.user.uid, wid, { why: String(why).trim(), ev }).then(() => true), t('trust.appealFail'));
      if (ok) toast(t('trust.appealSent'), 'ok'); return Boolean(ok);
    },
    async sendFeedback(chatId, toUid, cats) {
      const s = store.get(); if (!cats.length) return false;
      const ok = await safe(() => backend.submitFeedback(chatId, s.user.uid, toUid, cats).then(() => true), t('trust.fbFail'));
      if (ok) toast(t('trust.fbSent'), 'ok'); return Boolean(ok);
    },
    hasFeedback: (chatId) => backend.getFeedback?.(chatId, store.get().user?.uid) ?? null,
    async sendMessage(chatId, text, reply) {
      if (actions.guestGate('chat')) return false;
      const s = store.get();
      const chat = s.chats.find((c) => c.id === chatId);
      const clean = String(text).trim().slice(0, LIMITS.MSG_MAX);
      if (!clean || !chat) return false;
      if (isNewAccount(s.profile) && hasContactInfo(clean)) { toast(t('newbie.noContact'), 'error'); return false; }
      const res = activeRes(s.trust?.res); // 안내용 사전 확인 — 실제 차단은 DB 규칙(서버)이 한다. 화면을 조작해도 전송은 서버에서 거부된다.
      if (!canMessage(res)) { toast(restrictionText(res, t), 'error'); return false; }
      if (!spamOk()) { toast(t('chat.slow'), 'error'); return false; } // v6.13.0: 짧은 시간에 너무 많이 보내면 잠깐 멈춤(화면 쪽 안내, 서버 규칙은 별도)
      const sent = Boolean(await safe(() => backend.sendMessage(chatId, s.user.uid, clean, chat.w, { group: Boolean(chat.g), name: s.profile?.n, reply }).then(() => true), t('err.send')));
      if (!sent) spamUndo();
      return sent;
    },
    /** v6.13.0: 읽음 처리(대화방을 보고 있을 때만). 읽음 표시 끄기를 쓰면 상대에게는 알리지 않고 내 안 읽음만 지운다 */
    markRead(chatId) { const s = store.get(); if (!s.user || s.user.anonymous) return; const quiet = Boolean(load('prefs', {}).noReadRcpt); return backend.markRead?.(chatId, s.user.uid, { quiet })?.catch?.(() => {}); },
    /** v6.13.2: 상대 프로필(팝업용, 60초 캐시) */
    async getProfile(uid) {
      const hit = profileCache.get(uid); if (hit && Date.now() - hit.t < 60000) return hit.p;
      const p = await backend.getProfile?.(uid).catch(() => null); if (p) profileCache.set(uid, { p, t: Date.now() }); return p || null;
    },
    subscribeReactions: (chatId, cb) => backend.onReactions?.(chatId, cb) || (() => {}),
    /** v6.13.2: 공감 남기기/취소. 한 사람이 한 메시지에 최대 3개(화면 확인 + 서버 규칙) */
    async setReaction(chatId, mid, emoji, on) {
      if (actions.guestGate('chat')) return false;
      const s = store.get(); const res = activeRes(s.trust?.res); if (on && !canMessage(res)) { toast(restrictionText(res, t), 'error'); return false; }
      return Boolean(await safe(() => backend.setReaction(chatId, s.user.uid, mid, emoji, on).then(() => true), t('err.send')));
    },
    subscribeReads: (chatId, cb) => backend.onReads?.(chatId, cb) || (() => {}),
    /** v6.13.0: 내 메시지 삭제(표시만 가림) */
    async deleteMessage(chatId, m) {
      const s = store.get(); const chat = s.chats.find((c) => c.id === chatId); if (!chat || m.u !== s.user.uid) return false;
      const ok = await safe(() => backend.deleteMessage(chatId, s.user.uid, m.id, { img: m.k === 'img', last: Boolean(m.t >= chat.t), peerUid: chat.w, group: Boolean(chat.g) }).then(() => true), t('err.send'));
      if (ok) toast(t('msg.deleted'), 'ok'); return Boolean(ok);
    },

    /** v6.12.8: 채팅 이미지 보내기(복사·붙여넣기/사진 선택). 가입 24시간 이내 계정은 보낼 수 없다(규칙도 막음). 480px JPEG 로 줄여 EXIF 제거 */
    async sendImage(chatId, file) {
      if (actions.guestGate('chat')) return false;
      const s = store.get(); const chat = s.chats.find((c) => c.id === chatId); if (!chat) return false;
      if (isNewAccount(s.profile)) { toast(t('chat.img.newbie'), 'error'); return false; }
      const res = activeRes(s.trust?.res); if (!canMessage(res)) { toast(restrictionText(res, t), 'error'); return false; }
      let uri; try { uri = await resizeChatImage(file); } catch { toast(t('chat.img.bad'), 'error'); return false; }
      return Boolean(await safe(() => backend.sendImage(chatId, s.user.uid, uri, chat.w, { group: Boolean(chat.g), name: s.profile?.n }).then(() => true), t('err.send')));
    },

    /** 차단: 친구·위치 공유·친구요청·인사·채팅방 표시를 한 번에 정리(서버에서 원자적으로 처리) */
    async block(uid) {
      const s = store.get();
      const me = s.user.uid;
      const chat = (rawChats.find((c) => c.w === uid)) || null;
      const ok = await safe(() => backend.block(me, uid, { chatId: chat?.id }).then(() => true), t('err.block'));
      if (!ok) return;
      const { [uid]: _w, ...sentWaves } = store.get().sentWaves;
      const { [uid]: _r, ...outgoingReq } = store.get().outgoingReq;
      store.set({ sentWaves, outgoingReq }); save('sentWaves', sentWaves); save('outgoingReq', outgoingReq);
      toast(t('ok.blocked'), 'ok');
    },
    /** 신고: 사유 + 검토용 컨텍스트(프로필 요약, 상대의 최근 메시지 일부)를 함께 기록. 짧은 시간 연속 신고는 막는다 */
    async report(uid, why, src = 'chat', desc = '') {
      const now = Date.now();
      const log = (load('reportLog', []) || []).filter((x) => now - x < REPORT.WINDOW_MS);
      if (log.length >= REPORT.MAX_PER_WINDOW) { toast(t('report.limit'), 'error'); return false; }
      const s = store.get();
      const known = s.nearby.find((u) => u.uid === uid) || s.countryUsers.find((u) => u.uid === uid) || s.friends.find((f) => f.uid === uid) || s.chats.find((c) => c.w === uid && { uid, n: c.n, e: c.e }) || {};
      const chat = rawChats.find((c) => c.w === uid);
      const c = { src };
      if (known.n) c.n = String(known.n).slice(0, 20);
      if (known.e) c.e = String(known.e).slice(0, 8);
      if (known.gd === 'm' || known.gd === 'f') c.gd = known.gd;
      if (validCountry(known.cc)) c.cc = known.cc;
      if (known.b) c.b = String(known.b).slice(0, REPORT.BIO_CHARS);
      if (known.e && /^p[0-9a-z]{7}$/.test(known.e)) c.ph = true; // 사진 아바타 사용 중(내용은 운영 도구에서 photos/{uid} 로 확인)
      let msgs = [];
      if (chat) msgs = await backend.getRecentMessages(chat.id, uid, REPORT.MAX_MSGS).catch(() => []);
      const ok = await safe(() => backend.report({ by: s.user.uid, target: uid, why, d: String(desc || '').trim().slice(0, 300), ctx: c, msgs: msgs.map((m) => ({ x: String(m.x).slice(0, REPORT.MSG_CHARS), t: m.t })) }).then(() => true), t('err.report'));
      if (ok) { save('reportLog', [...log, now]); toast(t('ok.reported'), 'ok'); }
      return Boolean(ok);
    },
    /** v6.13.4: 대화방 이름 바꾸기(내 화면에서만. 빈 값이면 원래 이름으로) */
    async setChatName(chatId, name) {
      const pn = String(name || '').trim().slice(0, 20);
      const ok = await safe(() => backend.setChatMeta(store.get().user.uid, chatId, { pn }).then(() => true), t('err.generic'));
      if (ok) toast(t(pn ? 'inbox.renamed' : 'inbox.renameReset'), 'ok');
      return Boolean(ok);
    },
    /** v6.13.4: 상단 고정/해제(최대 PIN_MAX 개) */
    async setChatPin(chatId, on) {
      if (on && rawChats.filter((c) => c.pin > 0 && c.id !== chatId).length >= PIN_MAX) { toast(t('inbox.pinMax', { n: PIN_MAX }), 'error'); return false; }
      const ok = await safe(() => backend.setChatMeta(store.get().user.uid, chatId, { pin: on }).then(() => true), t('err.generic'));
      if (ok) toast(t(on ? 'inbox.pinned' : 'inbox.unpinned'), 'ok');
      return Boolean(ok);
    },
    /** 대화방 숨기기(나가기): 내 목록에서만 사라지고 새 메시지가 오면 다시 나타난다. 상대에게는 알리지 않는다 */
    async leaveChat(chatId) {
      const g = rawChats.find((c) => c.id === chatId)?.g;
      const ok = await safe(() => (g ? backend.leaveGroup(store.get().user.uid, chatId) : backend.leaveChat(store.get().user.uid, chatId)).then(() => true), t('err.generic'));
      if (ok) toast(t('ok.left'), 'ok');
      return Boolean(ok);
    },
    // ───── v3.5.0: 그룹 대화 ─────
    /** 현재 대화에 사람을 더 초대한다. 1:1 이면 상대 + 새 사람으로 새 그룹방을 만들고, 이미 그룹이면 그 방에 초대한다. 초대받은 사람이 수락해야 참여한다 */
    async addToChat(chatId, uids) {
      if (actions.guestGate('chat')) return null;
      const s = store.get();
      const chat = rawChats.find((c) => c.id === chatId);
      const picked = [...new Set(uids)].filter((u) => u && u !== s.user.uid && !s.blocked.includes(u));
      if (!chat || !picked.length) return null;
      if (picked.length > MAX_GROUP_INVITES) { toast(t('grp.tooMany', { n: MAX_GROUP_INVITES }), 'error'); return null; }
      const me = { uid: s.user.uid, n: s.profile.n, e: s.profile.e };
      const title = (chat.g ? chat.n : t('grp.defaultTitle')).slice(0, 20);
      const ok = await safe(async () => {
        if (chat.g) { await backend.inviteToGroup(me, chat.id, title, picked); return chat.id; }
        return backend.createGroup(me, title, [...new Set([chat.w, ...picked])]);
      }, t('grp.err'));
      if (ok) toast(t('grp.sent'), 'ok');
      return ok || null;
    },
    getMembers: (chatId) => backend.getMembers(chatId).catch(() => []),
    async acceptInvite(inv) {
      const s = store.get();
      const gid = await safe(() => backend.acceptInvite({ uid: s.user.uid, n: s.profile.n, e: s.profile.e }, inv), t('err.accept'));
      return gid || null;
    },
    declineInvite: (inv) => safe(() => backend.declineInvite(store.get().user.uid, inv.gid)),
    /** 만남 제안 카드: 시간·장소·메모(+선택적으로 대략적 위치, 소수 3자리≈100m로 뭉갠다) */
    async sendMeetup(chatId, { at, place, note, loc }) {
      if (actions.guestGate('chat')) return false;
      const s = store.get();
      const chat = s.chats.find((c) => c.id === chatId);
      const p = String(place || '').trim().slice(0, MEET.PLACE_MAX);
      if (!chat) return false;
      if (!p) { toast(t('meet.needWhere'), 'error'); return false; }
      if (!Number.isFinite(at) || at <= Date.now() || at > Date.now() + MEET.MAX_AHEAD_MS) { toast(t('meet.needWhen'), 'error'); return false; }
      const card = { at, place: p, note: String(note || '').trim().slice(0, MEET.NOTE_MAX) };
      if (isNewAccount(s.profile) && hasContactInfo(`${p} ${card.note}`)) { toast(t('newbie.noContact'), 'error'); return false; } // 장소·메모는 본문이 아니라 카드 필드라 규칙이 못 거르므로 여기서 확인
      if (loc && Number.isFinite(loc.lat) && Number.isFinite(loc.lng)) {
        const r = (v) => Number(v.toFixed(MEET.COORD_DIGITS));
        card.la = r(loc.lat); card.lo = r(loc.lng);
      }
      return Boolean(await safe(() => backend.sendMeetup(chatId, s.user.uid, card, chat.w, { group: Boolean(chat.g), name: s.profile?.n }).then(() => true), t('err.meet')));
    },
    // ───── v2: 친구 ─────
    async setUsername(raw) {
      const name = String(raw).trim().toLowerCase();
      if (!FRIEND_LIMITS.USERNAME_RE.test(name)) { toast(t('friends.nameHint'), 'error'); return false; }
      const s = store.get();
      const ok = await safe(() => backend.claimUsername(s.user.uid, name, s.profile?.u).then(() => true), t('friends.nameTaken'));
      if (ok) store.set({ profile: { ...s.profile, u: name } });
      return Boolean(ok);
    },
    async searchUser(raw) {
      const name = String(raw).trim().toLowerCase().replace(/^@/, '');
      if (!FRIEND_LIMITS.USERNAME_RE.test(name)) return { error: t('friends.notFound') };
      const found = await backend.findByUsername(name).catch(() => null);
      if (!found) return { error: t('friends.notFound') };
      const s = store.get();
      if (found.uid === s.user.uid) return { error: t('friends.self') };
      if (s.friends.some((f) => f.uid === found.uid)) return { error: t('friends.already'), user: found };
      return { user: found };
    },
    async sendFriendRequest(user) {
      if (actions.guestGate('friend')) return false;
      const s = store.get();
      if (s.friends.length >= FRIEND_LIMITS.MAX_FRIENDS) { toast(t('err.friendLimit'), 'error'); return false; }
      const ok = await safe(() => backend.sendFriendRequest(user.uid, s.user.uid, { n: s.profile.n, e: s.profile.e }).then(() => true), t('err.friendReq'));
      if (!ok) return false;
      const outgoingReq = { ...s.outgoingReq, [user.uid]: { n: user.n, e: user.e, t: Date.now() } };
      store.set({ outgoingReq });
      save('outgoingReq', outgoingReq);
      toast(t('friends.sent'), 'ok');
      return true;
    },
    async cancelFriendRequest(uid) {
      const s = store.get();
      await safe(() => backend.cancelFriendRequest(uid, s.user.uid));
      const { [uid]: _, ...rest } = s.outgoingReq;
      store.set({ outgoingReq: rest });
      save('outgoingReq', rest);
    },
    acceptFriend(r) {
      const s = store.get();
      return safe(() => backend.acceptFriendRequest({ uid: s.user.uid, n: s.profile.n, e: s.profile.e }, { uid: r.from, n: r.n, e: r.e }), t('err.accept'));
    },
    declineFriend: (r) => safe(() => backend.declineFriendRequest(store.get().user.uid, r.from)),
    async removeFriend(uid) {
      const ok = await safe(() => backend.removeFriend(store.get().user.uid, uid).then(() => true), t('err.remove'));
      if (!ok) return;
      const { [uid]: _r, ...outgoingReq } = store.get().outgoingReq; // 보냈던 친구요청 표시도 정리
      const { [uid]: _s, ...friendShares } = store.get().friendShares;
      store.set({ outgoingReq, friendShares }); save('outgoingReq', outgoingReq);
    },
    toggleFavorite(f) { return safe(() => backend.setFavorite(store.get().user.uid, f.uid, !f.f)); },

    // ───── v2: 위치 공유 ─────
    async shareBegin(key) {
      const s = store.get();
      if (!(key in SHARE_DURATIONS)) return;
      if (!s.friends.length) { toast(t('share.noFriends')); return; }
      if (s.me?.source !== 'gps') { toast(t('share.needGps')); return; }
      await safe(() => sharing.begin(expiryFor(SHARE_DURATIONS[key])), t('err.shareStart'));
    },
    sharePause: () => safe(() => sharing.pause()),
    shareResume: () => safe(() => sharing.resume()),
    shareStop: () => safe(() => sharing.stop()),
    /** 고스트(숨기기). ms>0 이면 그 시간이 지나면 자동으로 해제된다(앱이 열려 있는 동안 타이머, 다시 열 때는 만료 확인) */
    async setGhost(on, ms = 0) {
      await safe(() => sharing.ghost(on));
      const until = on && ms > 0 ? Date.now() + ms : 0;
      store.set({ visible: !on, ghostUntil: until });
      save('prefs', { ...load('prefs', {}), ghostUntil: until });
      savePrefs();
      actions._armGhost();
    },
    _armGhost() {
      clearTimeout(ghostTimer);
      const u = store.get().ghostUntil || 0;
      if (!u || store.get().visible) return;
      const left = u - Date.now();
      if (left <= 0) { actions.setGhost(false); return; }
      ghostTimer = setTimeout(() => actions.setGhost(false), Math.min(left, 2147000000));
    },
    _sharing: sharing,

    reauthKind() { return backend.reauthKind?.() ?? 'anonymous'; },
    /** v6.19.0: 탈퇴 전 본인 확인. 성공하면 null, 실패하면 사용자에게 보일 문구 */
    async reauth(password) {
      try { await backend.reauthenticate?.(password); return null; } catch (e) {
        const c = String(e?.code || e?.message || ''); console.warn('[auth] reauth', c);
        if (/popup-closed-by-user|cancelled-popup-request/.test(c)) return t('err.reauthCancel');
        if (/invalid-credential|wrong-password|invalid-login/.test(c)) return t('err.reauthPw');
        if (/too-many-requests/.test(c)) return t('auth.err.tooMany');
        if (/user-mismatch/.test(c)) return t('err.reauthMismatch');
        return t('err.reauthFail');
      }
    },
    async deleteMyData() {
      const st = store.get();
      const uid = st.user.uid;
      await sharing.stop().catch(() => {});
      try {
        await backend.deleteMyData(uid, { friendUids: st.friends.map((f) => f.uid), username: st.profile?.u || '' });
      } catch (e) {
        console.warn('[delete]', e);
        toast(e.message === 'REAUTH_REQUIRED' ? t('err.reauth') : t('err.remove'), 'error');
        return false; // 실제로 완료된 경우에만 성공 알림
      }
      remove('pendingCleanup');
      noticeSheet({ title: t('ok.deletedTitle'), message: t('ok.deletedMsg') }); // 로그아웃돼도 남는 완료 팝업(확인을 눌러야 닫힘)
      return true;
    },
  });
  markActionsReady();
}
