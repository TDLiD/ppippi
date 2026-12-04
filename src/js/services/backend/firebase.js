// Firebase(Auth + Realtime Database) 백엔드. SDK 는 CDN ES 모듈을 필요할 때만 동적 로딩한다.
// DB 구조와 보안 규칙: docs/ARCHITECTURE.md, firebase/database.rules.json

import { firebaseConfig } from '../../config/firebase-config.js';
import { GEO, LIMITS } from '../../config/constants.js';
import { coverPrefixes } from '../../utils/geohash.js';
import { pairId } from '../../utils/geo.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.14.1/';

export async function createFirebaseBackend() {
  const [appMod, A, D] = await Promise.all([
    import(`${SDK}firebase-app.js`),
    import(`${SDK}firebase-auth.js`),
    import(`${SDK}firebase-database.js`),
  ]);
  const app = appMod.initializeApp(firebaseConfig);
  const auth = A.getAuth(app);
  const db = D.getDatabase(app);
  const root = D.ref(db);
  const ref = (path) => D.ref(db, path);
  const ts = () => D.serverTimestamp();

  return {
    kind: 'firebase',

    // ───── 인증 ─────
    onAuth(cb) {
      return A.onAuthStateChanged(auth, (u) => cb(u ? { uid: u.uid, name: u.displayName || '', anonymous: u.isAnonymous } : null));
    },
    async signInGoogle() { await A.signInWithPopup(auth, new A.GoogleAuthProvider()); },
    async signInGuest() { await A.signInAnonymously(auth); },
    async signOut() { await A.signOut(auth); },

    // ───── 프로필 ─────
    async getMyProfile(uid) {
      const s = await D.get(ref(`users/${uid}`));
      return s.exists() ? s.val() : null;
    },
    async saveProfile(uid, p, isNew) {
      // l/s/sx 는 비우면 null → 필드 삭제 (update 의 null = 삭제)
      const data = { n: p.n, e: p.e, b: p.b, i: p.i, l: p.l || null, s: p.s || null, sx: p.s ? p.sx : null };
      if (isNew) data.c = ts();
      await D.update(ref(`users/${uid}`), data);
    },
    async deleteMyData(uid, { friendUids = [], username = '' } = {}) {
      const u = auth.currentUser;
      // 최근 로그인 요구: 익명(게스트) 계정은 예외. 오래된 세션이면 데이터를 지우기 전에 중단한다(부분 삭제 방지).
      if (u && !u.isAnonymous && Date.now() - Date.parse(u.metadata.lastSignInTime || 0) > 5 * 60 * 1000) throw new Error('REAUTH_REQUIRED');
      const del = { [`userChats/${uid}`]: null, [`friendRequests/${uid}`]: null, [`users/${uid}`]: null, [`locations/${uid}`]: null, [`waves/${uid}`]: null, [`blocks/${uid}`]: null, [`friends/${uid}`]: null, [`shareState/${uid}`]: null, [`shares/${uid}`]: null };
      for (const f of friendUids) { del[`friends/${f}/${uid}`] = null; del[`shares/${f}/${uid}`] = null; }
      if (username) del[`usernames/${username}`] = null;
      await D.update(root, del);
      await A.deleteUser(auth.currentUser); // 실패 시 예외 → 호출자는 '삭제 완료'를 표시하지 않는다
    },

    // ───── 위치(격자) ─────
    async publishLocation(uid, g, card) {
      const r = ref(`locations/${uid}`);
      await D.set(r, { g, t: ts(), n: card.n, e: card.e, b: card.b, i: card.i, ...(card.l ? { l: card.l } : {}), ...(card.s ? { s: card.s, sx: card.sx } : {}) });
      await D.onDisconnect(r).remove(); // 연결이 끊기면 서버가 위치를 자동 삭제
    },
    async removeLocation(uid) {
      const r = ref(`locations/${uid}`);
      await D.onDisconnect(r).cancel();
      await D.remove(r);
    },
    /** geohash prefix 범위 쿼리 최대 9개를 병렬 get. 서버는 거리 계산을 하지 않는다(= 거리 오라클 없음). */
    async queryNearby(lat, lng, radiusM) {
      const { prefixes } = coverPrefixes(lat, lng, radiusM);
      const snaps = await Promise.all(
        prefixes.map((p) =>
          D.get(D.query(ref('locations'), D.orderByChild('g'), D.startAt(p), D.endAt(`${p}`), D.limitToFirst(GEO.PER_CELL_LIMIT))),
        ),
      );
      const out = [];
      const seen = new Set();
      for (const s of snaps) {
        s.forEach((c) => {
          if (seen.has(c.key)) return;
          seen.add(c.key);
          const v = c.val();
          if (v && typeof v.g === 'string') {
            const card = { uid: c.key, g: v.g, t: Number(v.t) || 0, n: v.n, e: v.e, b: v.b, i: v.i };
            if (typeof v.l === 'string') card.l = v.l.slice(0, 20);
            if (typeof v.s === 'string' && Number(v.sx) > Date.now()) { card.s = v.s; card.sx = Number(v.sx); } // 만료된 활동 상태는 버림
            out.push(card);
          }
        });
      }
      return out;
    },

    // ───── 인사(wave) ─────
    async sendWave(toUid, fromUid, card) {
      await D.set(ref(`waves/${toUid}/${fromUid}`), { n: card.n, e: card.e, t: ts() });
    },
    onWaves(uid, cb) {
      const q = D.query(ref(`waves/${uid}`), D.limitToLast(50));
      return D.onValue(q, (snap) => {
        const arr = [];
        snap.forEach((c) => { const v = c.val(); arr.push({ from: c.key, n: v.n, e: v.e, t: Number(v.t) || Date.now() }); });
        cb(arr.reverse());
      });
    },
    async declineWave(meUid, fromUid) {
      await D.remove(ref(`waves/${meUid}/${fromUid}`));
    },
    /** 수락: ①채팅방 생성 + 내 목록 + 인사 삭제 (원자적) → ②상대 목록 기록 */
    async acceptWave(me, from) {
      const chatId = pairId(me.uid, from.uid);
      const now = ts();
      await D.update(root, {
        [`chats/${chatId}`]: { a: me.uid, f: from.uid, members: { [me.uid]: true, [from.uid]: true }, t: now },
        [`userChats/${me.uid}/${chatId}`]: { w: from.uid, n: from.n, e: from.e, t: now, l: '' },
        [`waves/${me.uid}/${from.uid}`]: null,
      });
      await D.update(root, { [`userChats/${from.uid}/${chatId}`]: { w: me.uid, n: me.n, e: me.e, t: now, l: '' } });
      return chatId;
    },

    // ───── 채팅 ─────
    onChats(uid, cb) {
      const q = D.query(ref(`userChats/${uid}`), D.orderByChild('t'), D.limitToLast(50));
      return D.onValue(q, (snap) => {
        const arr = [];
        snap.forEach((c) => { const v = c.val(); arr.push({ id: c.key, w: v.w, n: v.n, e: v.e, l: v.l || '', t: Number(v.t) || 0 }); });
        arr.sort((x, y) => y.t - x.t);
        cb(arr);
      });
    },
    onMessages(chatId, cb, onError) {
      const q = D.query(ref(`messages/${chatId}`), D.limitToLast(LIMITS.CHAT_HISTORY));
      return D.onChildAdded(q, (s) => { const v = s.val(); cb({ id: s.key, u: v.u, x: v.x, t: Number(v.t) || Date.now() }); }, (err) => onError?.(err));
    },
    async sendMessage(chatId, uid, text, peerUid) {
      const key = D.push(ref(`messages/${chatId}`)).key;
      const now = ts();
      const preview = text.slice(0, 40);
      await D.update(root, {
        [`messages/${chatId}/${key}`]: { u: uid, x: text, t: now },
        [`userChats/${uid}/${chatId}/l`]: preview,
        [`userChats/${uid}/${chatId}/t`]: now,
        [`userChats/${peerUid}/${chatId}/l`]: preview,
        [`userChats/${peerUid}/${chatId}/t`]: now,
      });
    },

    // ───── v2: 사용자명 / 친구 ─────
    async claimUsername(uid, name, prev) {
      const up = { [`usernames/${name}`]: uid, [`users/${uid}/u`]: name };
      if (prev && prev !== name) up[`usernames/${prev}`] = null;
      await D.update(root, up); // 이미 사용 중이면 규칙이 거부 → 전체 실패(원자적)
    },
    async findByUsername(name) {
      const s = await D.get(ref(`usernames/${name}`));
      if (!s.exists()) return null;
      const uid = s.val();
      const u = await D.get(ref(`users/${uid}`));
      return u.exists() ? { uid, n: u.val().n, e: u.val().e, u: name } : null;
    },
    onFriendRequests(uid, cb) {
      const q = D.query(ref(`friendRequests/${uid}`), D.limitToLast(50));
      return D.onValue(q, (snap) => {
        const out = [];
        snap.forEach((c) => { out.push({ from: c.key, ...c.val() }); });
        cb(out.sort((a, b) => b.t - a.t));
      });
    },
    onFriends(uid, cb) {
      return D.onValue(ref(`friends/${uid}`), (snap) => {
        const out = [];
        snap.forEach((c) => { out.push({ uid: c.key, ...c.val() }); });
        cb(out);
      });
    },
    async sendFriendRequest(toUid, fromUid, card) {
      await D.set(ref(`friendRequests/${toUid}/${fromUid}`), { n: card.n, e: card.e, t: ts() });
    },
    async cancelFriendRequest(toUid, fromUid) { await D.remove(ref(`friendRequests/${toUid}/${fromUid}`)); },
    async declineFriendRequest(meUid, fromUid) { await D.remove(ref(`friendRequests/${meUid}/${fromUid}`)); },
    async acceptFriendRequest(me, from) {
      const t = ts();
      await D.update(root, { // 한 번의 원자적 쓰기: 양쪽 친구 목록 생성 + 요청 삭제
        [`friends/${me.uid}/${from.uid}`]: { n: from.n, e: from.e, t },
        [`friends/${from.uid}/${me.uid}`]: { n: me.n, e: me.e, t },
        [`friendRequests/${me.uid}/${from.uid}`]: null,
      });
    },
    async removeFriend(meUid, friendUid) {
      await D.update(root, {
        [`friends/${meUid}/${friendUid}`]: null, [`friends/${friendUid}/${meUid}`]: null,
        [`shares/${meUid}/${friendUid}`]: null, [`shares/${friendUid}/${meUid}`]: null,
      });
    },
    async setFavorite(meUid, friendUid, fav) { await D.update(ref(`friends/${meUid}/${friendUid}`), { f: Boolean(fav) }); },

    // ───── v2: 위치 공유 (수신자별 노드, 규칙이 수신자 본인만 읽게 강제) ─────
    async publishShares(ownerUid, viewerUids, pos, x) {
      const t = ts();
      const up = {};
      for (const v of viewerUids) up[`shares/${v}/${ownerUid}`] = { la: pos.lat, lo: pos.lng, t, x, ...(pos.acc ? { a: Math.round(pos.acc) } : {}) };
      if (Object.keys(up).length) await D.update(root, up);
    },
    async clearShares(ownerUid, viewerUids) {
      const up = {};
      for (const v of viewerUids) up[`shares/${v}/${ownerUid}`] = null;
      if (Object.keys(up).length) await D.update(root, up);
    },
    onShare(viewerUid, ownerUid, cb) {
      // 목록 전체가 아니라 친구별로 구독해야 노드 단위 읽기 규칙(만료/친구/차단)이 적용된다
      return D.onValue(ref(`shares/${viewerUid}/${ownerUid}`), (snap) => cb(snap.exists() ? snap.val() : null), () => cb(null));
    },
    async saveShareState(uid, st) { await D.set(ref(`shareState/${uid}`), { m: st.m, x: st.x ?? 0, t: ts() }); },
    async getShareState(uid) { const s = await D.get(ref(`shareState/${uid}`)); return s.exists() ? s.val() : null; },

    // ───── 안전 ─────
    onBlocks(uid, cb) {
      return D.onValue(ref(`blocks/${uid}`), (snap) => cb(snap.exists() ? Object.keys(snap.val()) : []));
    },
    async block(uid, targetUid) {
      await D.update(root, { [`blocks/${uid}/${targetUid}`]: true, [`waves/${uid}/${targetUid}`]: null });
    },
    async report({ by, target, why }) {
      await D.set(D.push(ref('reports')), { by, target, why: String(why).slice(0, 200), t: ts() });
    },
  };
}
