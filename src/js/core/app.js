// 앱 오케스트레이터: 인증 상태 → 프로필 → 위치 → 근처 엔진/프레즌스 시작을 조율하고
// 뷰가 쓰는 actions 를 채운다. (뷰는 backend/서비스를 직접 import 하지 않는다)

import { store } from './state.js';
import { actions } from './actions.js';
import { createBackend } from '../services/backend/index.js';
import { createNearbyEngine } from '../services/nearby.js';
import { createPresence } from '../services/presence.js';
import { createSharing } from '../services/sharing.js';
import { createLocationWatcher, getCurrentPosition } from '../services/location.js';
import { SORTS, LANGUAGES, MAX_LANGS, STATUS_BY_ID, STATUS_DURATIONS, LIMITS, PRESETS, RADII_M, DEFAULT_RADIUS_M, SHARE_DURATIONS, FRIEND_LIMITS } from '../config/constants.js';
import { expiryFor } from '../utils/freshness.js';
import { t } from '../i18n/index.js';
import { pairId } from '../utils/geo.js';
import { FRESH_FILTERS, DEFAULT_FILTERS } from '../services/filters.js';
import { load, save, remove } from '../utils/storage.js';
import { toast } from '../ui/toast.js';

function normalizeProfile(p) {
  const n = String(p.n ?? '').trim().slice(0, LIMITS.NAME_MAX);
  if (!n) throw new Error(t('pf.needName'));
  const ids = String(p.i ?? '').split(',').filter(Boolean).slice(0, LIMITS.MAX_INTERESTS);
  const langs = String(p.l ?? '').split(',').filter((x) => LANGUAGES.some((l) => l.id === x)).slice(0, MAX_LANGS);
  const out = { n, e: String(p.e || 'a000000').slice(0, 8), b: String(p.b ?? '').trim().slice(0, LIMITS.BIO_MAX), i: ids.join(','), l: langs.join(',') };
  // 활동 상태(선택): 알려진 키 + 자동 만료. 기간 키가 오면 새로 시작, 없으면 기존 만료 유지
  if (p.s && STATUS_BY_ID[p.s]) {
    out.s = p.s;
    out.sx = p.sxKey && STATUS_DURATIONS[p.sxKey] ? Date.now() + STATUS_DURATIONS[p.sxKey] : Number(p.sx) || Date.now() + STATUS_DURATIONS['4h'];
  }
  return out;
}

export async function startApp() {
  const prefs = load('prefs', {});
  store.set({
    radius: RADII_M.includes(prefs.radius) ? prefs.radius : DEFAULT_RADIUS_M,
    visible: prefs.visible !== false,
    sort: SORTS.includes(prefs.sort) ? prefs.sort : 'closest',
    filters: { ...DEFAULT_FILTERS, ...(prefs.filters || {}), fresh: FRESH_FILTERS.includes(prefs.filters?.fresh) ? prefs.filters.fresh : 'any' },
    sentWaves: load('sentWaves', {}),
    outgoingReq: load('outgoingReq', {}),
  });
  addEventListener('online', () => store.set({ online: true }));
  addEventListener('offline', () => store.set({ online: false }));
  store.set({ online: navigator.onLine });

  let backend;
  try {
    backend = await createBackend();
  } catch (e) {
    console.error('[app] backend init failed', e);
    store.set({ phase: 'error', error: t('err.server') });
    return;
  }
  store.set({ backendKind: backend.kind });
  if (backend.kind === 'demo') (window.__ppippi ??= {}).backend = backend; // 테스트 전용 훅(데모에서만)

  const engine = createNearbyEngine({ backend, store });
  const presence = createPresence({ backend, store });
  const sharing = createSharing({ backend, store });
  const shareSubs = new Map(); // 친구 uid → 구독 해제 (친구별로 구독해야 서버 규칙이 노드 단위로 적용됨)
  let session = null; // { unsubs, watcher }

  const savePrefs = () => { const s = store.get(); save('prefs', { ...load('prefs', {}), radius: s.radius, visible: s.visible }); };

  function enter(user, profile) {
    session = { unsubs: [], watcher: null };
    store.set({ phase: 'ready', profile });
    session.unsubs.push(
      backend.onWaves(user.uid, (waves) => store.set({ waves })),
      backend.onChats(user.uid, (chats) => store.set({ chats })),
      backend.onBlocks(user.uid, (blocked) => store.set({ blocked })),
      backend.onFriendRequests(user.uid, (friendRequests) => store.set({ friendRequests })),
      backend.onFriends(user.uid, (friends) => { store.set({ friends }); syncFriendShares(); pruneOutgoing(); }),
    );
    sharing.start();
    engine.start();
    presence.start();
    autoLocate();
  }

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
    for (const off of shareSubs.values()) off();
    shareSubs.clear();
    sharing.teardown();
    session?.unsubs.forEach((u) => u());
    session?.watcher?.stop();
    session = null;
    engine.stop();
    presence.stop();
    store.set({ me: null, nearby: [], waves: [], chats: [], blocked: [], friends: [], friendRequests: [], friendShares: {}, share: { m: 'off', x: 0 }, locStatus: 'idle', nearbyStatus: 'idle', updatedAt: 0 });
  }

  function applyPosition(p, source) {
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

  async function autoLocate() {
    let state = 'prompt';
    try { state = (await navigator.permissions?.query({ name: 'geolocation' }))?.state ?? 'prompt'; } catch { /* 일부 브라우저 미지원 */ }
    if (state === 'granted') return actions.locate();
    const manual = load('prefs', {}).manualLoc;
    if (manual && PRESETS.some((x) => x.id === manual)) return actions.useManualLocation(manual);
    store.set({ locStatus: state === 'denied' ? 'denied' : 'idle' });
  }

  backend.onAuth(async (user) => {
    if (session) leave();
    if (!user) { store.set({ phase: 'signedOut', user: null, profile: null }); return; }
    store.set({ user });
    try {
      const profile = await backend.getMyProfile(user.uid);
      const pend = load('pendingCleanup', null);
      if (pend && pend.uid === user.uid) { // 이전 로그아웃에서 철회가 덜 끝났다면 재시도
        try { await backend.removeLocation(user.uid); remove('pendingCleanup'); setTimeout(() => sharing.stop().catch(() => {}), 3000); } catch (e) { console.warn('[cleanup] retry failed', e); } // 친구 목록 로드 후 공유 철회까지 재시도
      }
      if (profile) enter(user, profile);
      else store.set({ phase: 'needProfile', profile: null });
    } catch (e) {
      console.error('[app] profile load failed', e);
      store.set({ phase: 'error', error: t('err.profileLoad') });
    }
  });

  const safe = async (fn, failMsg) => {
    try { return await fn(); } catch (e) { console.warn('[action]', e); toast(failMsg || e.message || t('err.generic'), 'error'); return undefined; }
  };

  Object.assign(actions, {
    signInGoogle: () => safe(() => backend.signInGoogle(), t('err.signin')),
    signInGuest: () => safe(() => backend.signInGuest(), t('err.guest')),
    // 로그아웃: 위치 공유 철회 → 발견용 위치 삭제 → 로컬 상태 정리 → 세션 종료. 네트워크 실패 시 다음 로그인에서 재시도할 정리 표식을 남긴다.
    async signOut() {
      const st = store.get();
      const uid = st.user?.uid;
      let clean = true;
      if (uid) {
        try { await backend.clearShares(uid, st.friends.map((f) => f.uid)); } catch (e) { clean = false; console.warn('[logout] share revoke failed', e); }
        try { await sharing.stop(); } catch { clean = false; }
        try { await backend.removeLocation(uid); } catch (e) { clean = false; console.warn('[logout] location remove failed', e); }
        if (!clean) save('pendingCleanup', { uid, at: Date.now() });
      }
      presence.stop();
      for (const k of ['sentWaves', 'outgoingReq']) remove(k);
      store.set({ me: null, nearby: [], friendShares: {}, sentWaves: {}, outgoingReq: {}, share: { m: 'off', x: 0 } });
      try { await backend.signOut(); } catch (e) { console.warn('[logout] signOut failed', e); toast(t('err.generic'), 'error'); return false; }
      if (!clean) toast(t('err.logoutPartial'), 'error');
      return true;
    },

    async saveProfile(raw) {
      const s = store.get();
      let profile;
      try { profile = normalizeProfile(raw); } catch (e) { toast(e.message, 'error'); return false; }
      const isNew = s.phase === 'needProfile';
      const ok = await safe(() => backend.saveProfile(s.user.uid, profile, isNew).then(() => true), t('err.profileSave'));
      if (!ok) return false;
      if (isNew) enter(s.user, profile);
      else { const { s: _s, sx: _sx, l: _l, ...keep } = s.profile ?? {}; store.set({ profile: { ...keep, ...profile } }); } // 비운 상태/언어는 남지 않게 교체
      toast(isNew ? t('ok.welcome') : t('ok.saved'), 'ok');
      return true;
    },

    async locate() {
      store.set({ locStatus: 'asking' });
      try {
        const p = await getCurrentPosition();
        applyPosition(p, 'gps');
        startWatcher();
      } catch (e) {
        store.set({ locStatus: e.code === 'DENIED' ? 'denied' : 'unavailable', locError: e.message });
      }
    },
    useManualLocation(id) {
      const preset = PRESETS.find((x) => x.id === id);
      if (!preset) return;
      session?.watcher?.stop();
      applyPosition({ lat: preset.lat, lng: preset.lng, acc: 0 }, 'manual');
      save('prefs', { ...load('prefs', {}), manualLoc: id });
    },
    setRadius(m) { store.set({ radius: m }); savePrefs(); },
    setFilter(patch) {
      const f = { ...store.get().filters, ...patch };
      if (!FRESH_FILTERS.includes(f.fresh)) f.fresh = 'any';
      f.active = Boolean(f.active);
      store.set({ filters: f });
      save('prefs', { ...load('prefs', {}), filters: f });
    },
    setVisible(v) { store.set({ visible: v }); savePrefs(); },
    setSort(v) { if (!SORTS.includes(v)) return; store.set({ sort: v }); save('prefs', { ...load('prefs', {}), sort: v }); },
    refreshNearby: () => engine.refreshNow(),
    getMetrics: () => engine.metrics,

    async wave(person) {
      const s = store.get();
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
      const s = store.get();
      return safe(() => backend.acceptWave({ uid: s.user.uid, n: s.profile.n, e: s.profile.e }, { uid: w.from, n: w.n, e: w.e }), t('err.accept'));
    },
    chatIdWith: (uid) => pairId(store.get().user.uid, uid),
    findChatWith: (uid) => store.get().chats.find((c) => c.w === uid),

    subscribeMessages: (chatId, cb, onError) => backend.onMessages(chatId, cb, onError),
    async sendMessage(chatId, text) {
      const s = store.get();
      const chat = s.chats.find((c) => c.id === chatId);
      const clean = String(text).trim().slice(0, LIMITS.MSG_MAX);
      if (!clean || !chat) return false;
      return Boolean(await safe(() => backend.sendMessage(chatId, s.user.uid, clean, chat.w).then(() => true), t('err.send')));
    },

    async block(uid) {
      const me = store.get().user.uid;
      const ok = await safe(() => backend.block(me, uid).then(() => true), t('err.block'));
      if (ok && store.get().friends.some((f) => f.uid === uid)) await safe(() => backend.removeFriend(me, uid));
      if (ok) toast(t('ok.blocked'), 'ok');
    },
    async report(uid, why) {
      const ok = await safe(() => backend.report({ by: store.get().user.uid, target: uid, why }).then(() => true), t('err.report'));
      if (ok) toast(t('ok.reported'), 'ok');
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
    async removeFriend(uid) { await safe(() => backend.removeFriend(store.get().user.uid, uid), t('err.remove')); },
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
    async setGhost(on) {
      await safe(() => sharing.ghost(on));
      store.set({ visible: !on });
      savePrefs();
    },
    _sharing: sharing,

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
      toast(t('ok.dataDeleted'), 'ok');
      return true;
    },
  });
}
