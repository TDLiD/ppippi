// 데모 백엔드: Firebase 설정 없이도 전체 흐름(로그인→근처→인사→채팅)을 체험/테스트할 수 있다.
// 실제 백엔드와 같은 인터페이스 + 같은 geohash prefix 쿼리 경로(coverPrefixes)를 사용하므로
// 반경/격자 로직과 성능(?demo=500 같은 부하 시나리오)을 그대로 검증할 수 있다.

import { GEO, INTERESTS, EMOJIS, PHONE } from '../../config/constants.js';
import { randomPortraitCode } from '../../ui/portraits.js';
import { coverPrefixes, encode } from '../../utils/geohash.js';
import { pairId } from '../../utils/geo.js';
import { sleep } from '../../utils/throttle.js';
import { load, save, remove } from '../../utils/storage.js';
import { t } from '../../i18n/index.js';
import { randomAvatarCode } from '../../ui/avatar.js';
import { VoiceCall } from '../voice.js';

const pk = () => { const a = load('demo.account'); return a ? `demo.profile.${a.id}` : 'demo.profile'; };

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const NAMES = ['민지', 'Dewi', 'Budi', '지호', 'Sari', 'Raka', '서연', 'Putri', 'Adi', '하준', 'Nadia', 'Rizky', '유나', 'Agus', 'Maya', '도윤', 'Lina', 'Fajar', '수아', 'Kevin'];
const QS = ['q1|바둑과 산책이에요', 'q2|첫 월급 받던 날이요', 'q3|된장찌개와 냉면', 'q4|제주도 올레길', 'q5|건강이 최고지요', 'q3|Nasi goreng', 'q1|Jalan pagi'];
const MS = ['walk,cafe|morn,wknd', 'sport|morn', 'meal,talk|eve', 'cafe|noon,wknd', 'lang,talk|eve,wknd', 'hobby|wknd', 'walk|morn,eve', 'cafe,meal|eve'];
const BIOS = [
  '주말에 같이 카페 갈 친구 구해요 ☕',
  '러닝 크루 찾는 중! 아침형 인간',
  'Hobi fotografi, ngobrol santai yuk',
  '언어교환 환영해요 (한국어 ↔ Bahasa)',
  '맛집 탐방이 취미예요 🍜',
  '새로 이사 와서 동네 친구가 필요해요',
  'Suka main board game bareng',
  '조용한 산책 좋아해요',
  '영화 얘기 같이 해요 🎬',
  '운동 메이트 구합니다 💪',
];
const GREETINGS = ['안녕하세요! 인사 반가워요 😊', 'Halo! Senang bertemu denganmu 👋', '반가워요~ 이 근처 사세요?'];
const REPLIES = ['좋아요! 😄', '오 저도요!', 'Boleh banget!', '주말에 시간 괜찮으세요?', '그 근처 좋은 카페 알아요 ☕', 'ㅎㅎ 맞아요', '다음에 같이 가요!'];

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createDemoBackend({ count = 24 } = {}) {
  const rnd = mulberry32(20261204);
  const demoEra = (n) => `${['78', '75', '80', '72'][n % 4]}${['s', 'w', 'a'][n % 3]}|${['학교 앞 음악다방', '카세트테이프', '삐삐 시절', 'Bioskop kampus'][n % 4]}`; // v6.2.0 데모용(난수 비사용 → 기존 데모 데이터 순서 불변)
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const authCbs = new Set();
  const waveCbs = new Set();
  const chatCbs = new Set();
  const blockCbs = new Set();
  const msgCbs = new Map(); // chatId → Set<cb>
  const readsMap = new Map(); const readCbs = new Map(); // v6.13.0
  const reactMap = new Map(); const reactCbs = new Map(); // v6.13.2

  let user = null;
  let demoPhone = '';
  let tmpGd = 'm';
  let fakes = null;
  let ccFakes = null; // 국가별 접속자용 가짜 사용자(위치 없음) — KR/ID/JP/US/TW/SG
  const selfOnline = { cc: '', card: null }; // 내 접속 게시 상태(테스트 확인용)
  const waves = [];
  const chats = new Map();
  const messages = new Map();
  const blocks = new Set();
  const reportsLog = [];
  const trustCbs = { trust: new Set(), tx: new Set(), warns: new Set(), notes: new Set(), appeals: new Set() };
  const tr = { node: { g: 50, lv: 'normal', v: 1 }, tx: [{ id: 'init', k: 'init', p: 50, b: 0, a: 50, r: 'initial', t: Date.now() }], warns: [], notes: [], appeals: {}, policy: null, pub: {}, fb: new Map() };
  const trEmit = () => { trustCbs.trust.forEach((f) => f(tr.node)); trustCbs.tx.forEach((f) => f(tr.tx)); trustCbs.warns.forEach((f) => f(tr.warns)); trustCbs.notes.forEach((f) => f(tr.notes)); };
  // v3.18.0 음성 통화 데모: 메모리 시그널링 버스 + 가짜 상대(실제 WebRTC 협상을 같은 페이지 안에서 수행, 소리는 무음 톤)
  const callBus = new Map(); // chatId → { log:[{u,m}], subs:Set<{uid,cb}> }
  const inbox = new Map(); // toUid → Map(chatId → entry)
  const inboxCbs = new Map(); // uid → Set<cb>
  const fakePeers = new Map(); // chatId → VoiceCall
  const busOf = (id) => { if (!callBus.has(id)) callBus.set(id, { log: [], subs: new Set() }); return callBus.get(id); };
  const emitInbox = (uid) => (inboxCbs.get(uid) ?? new Set()).forEach((f) => f([...(inbox.get(uid) ?? new Map()).entries()].map(([chatId, v]) => ({ chatId, ...v }))));
  function fakeStream() {
    const AC = window.AudioContext || window.webkitAudioContext; const ac = new AC(); const o = ac.createOscillator(); const g = ac.createGain(); g.gain.value = 0.001;
    const dst = ac.createMediaStreamDestination(); o.connect(g); g.connect(dst); o.start(); return Promise.resolve(dst.stream);
  }
  function signalFor(chatId, uid) {
    return {
      send: (m) => { const b = busOf(chatId); b.log.push({ u: uid, m }); setTimeout(() => b.subs.forEach((x) => x.uid !== uid && x.cb(m)), 0); },
      subscribe: (cb) => { const b = busOf(chatId); const sub = { uid, cb }; b.subs.add(sub); setTimeout(() => b.log.forEach((r) => r.u !== uid && b.subs.has(sub) && cb(r.m)), 0); return () => b.subs.delete(sub); },
    };
  }
  function spawnFake(chatId, uid, mode) { // mode 'answer': 상대가 받는다 / 'call': 상대가 건다
    const vc = new VoiceCall({ signal: signalFor(chatId, uid), getStream: fakeStream, iceServers: [], onState: (st) => { if (st === 'ended' || st === 'failed') fakePeers.delete(chatId); } });
    fakePeers.set(chatId, vc);
    return mode === 'answer' ? vc.accept() : vc.start();
  }
  // v3.19.0 동네 모임(데모): 가짜 주최자의 모임 3개 + 내 모임
  const evs = new Map(); const evJoins = new Map(); let evSeeded = false;
  function seedEvents(lat, lng) {
    if (evSeeded) return; evSeeded = true; const now = Date.now();
    const rows = [
      ['한강 아침 산책', '여의도 한강공원 입구', 20, 'f07', '영희', 'hike', 6], ['동네 바둑·장기 한판', '단지 앞 경로당 옆 카페', 26, 'm05', '철수', 'game', 4], ['저녁 전 카페 번개', '단지 앞 카페', 0.75, 'f09', '미영', 'cafe', 4], ['트로트 같이 부르기', '문화센터 2층', 50, 'f12', '순자', 'music', 8],
    ];
    rows.forEach(([t, p, hrs, he, hn, i, cap], k) => {
      const id = `evseed${k + 1}`;
      evs.set(id, { id, h: `demo-evh${k + 1}`, hn, he, t, p, at: now + hrs * 3600000, cap, g: encode(lat + (k - 1) * 0.004, lng + k * 0.003, GEO.STORE_PRECISION), i, d: '편하게 오세요. 처음 오시는 분도 환영해요.', m: k === 2 ? 1 : k, c: now, gid: `g-${id}`, seed: true, pv: k !== 1 });
      evJoins.set(id, new Map());
    });
  }
  const checkins = new Map();
  const sentAlerts = []; const alertsIn = []; const alertCbs = new Set();
  const emitAlerts = () => alertCbs.forEach((f) => f([...alertsIn].sort((x, y) => y.t - x.t)));
  const adm = { seeded: false, reports: [], moderation: {}, reviews: {}, photos: [], reviewedPhotos: new Set(), photoDecisions: {} };
  function demoPhoto(uid) { // 데모용 가짜 사진(캔버스로 생성한 단색 JPEG)
    const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d');
    const hue = [...uid].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 360;
    g.fillStyle = `hsl(${hue},60%,70%)`; g.fillRect(0, 0, 96, 96); g.fillStyle = `hsl(${hue},50%,40%)`; g.beginPath(); g.arc(48, 40, 18, 0, 7); g.fill(); g.fillRect(24, 64, 48, 32);
    return c.toDataURL('image/jpeg', 0.7);
  }
  function seedAdmin() { // 운영 화면 시연용 가짜 신고·사진 (이미 처리한 항목은 되살리지 않음)
    if (adm.seeded) return; adm.seeded = true; const now = Date.now();
    adm.reports = [
      { id: 'demo-r1', by: 'demo-u1', target: 'demo-q1', why: '욕설/불쾌한 말', t: now - 3600e3, c: { src: 'chat', n: '문제적남자', e: 'm03', gd: 'm', cc: 'ID', b: '안녕하세요' }, m: [{ x: '(욕설 예시 메시지)', t: now - 3700e3 }, { x: '다시 연락해', t: now - 3650e3 }] },
      { id: 'demo-r2', by: 'demo-u2', target: 'demo-q1', why: '스팸/광고', t: now - 7200e3, c: { src: 'chat', n: '문제적남자', e: 'm03', gd: 'm' }, m: [] },
      { id: 'demo-r3', by: 'demo-u3', target: 'demo-q2', why: '부적절한 사진', t: now - 86400e3, c: { src: 'nearby', n: '사진이상', e: 'pdemo0001', gd: 'f', cc: 'KR', ph: true }, m: [] },
    ];
    adm.photos = [{ uid: 'demo-q2', t: now - 80000e3 }, { uid: 'demo-q3', t: now - 5000e3 }];
  }
  const groupMembers = new Map(); // gid → Set<uid>
  const invitesIn = [];
  const inviteCbs = new Set();
  const emitInvites = () => inviteCbs.forEach((f) => f([...invitesIn].sort((a, b) => b.t - a.t)));
  let seq = 0;
  const shared = { last: null, cleared: 0 };
  // v2 (메모리 전용 — 데모에는 실제 다른 사용자가 없다. 상대 쪽 동작은 _test 훅으로만 주입한다)
  const usernames = new Map(); // name → uid
  const incoming = new Map(); // from → {n,e,t}
  const outgoing = new Map(); // to → {n,e,t}
  const friends = new Map(); // uid → {n,e,t,f}
  const shareCbs = new Map(); // owner → Set<cb>
  const shareData = new Map(); // owner → node
  const reqCbs = new Set();
  const friendCbs = new Set();
  const emitReqs = () => reqCbs.forEach((f) => f([...incoming].map(([from, v]) => ({ from, ...v }))));
  const emitFriends = () => friendCbs.forEach((f) => f([...friends].map(([uid, v]) => ({ uid, ...v }))));
  const emitShare = (owner) => shareCbs.get(owner)?.forEach((f) => f(shareData.get(owner) ?? null));

  const emitWaves = () => waveCbs.forEach((f) => f([...waves].sort((a, b) => b.t - a.t)));
  const emitChats = () => chatCbs.forEach((f) => f([...chats.entries()].map(([id, v]) => ({ id, ...v })).sort((a, b) => b.t - a.t)));
  const emitBlocks = () => blockCbs.forEach((f) => f([...blocks]));

  function ensureFakes(lat, lng) {
    if (fakes) return;
    fakes = [];
    const spread = Math.min(19000, 3000 + count * 40);
    for (let i = 0; i < count; i++) {
      const dist = 250 + Math.sqrt(rnd()) * spread;
      const ang = rnd() * Math.PI * 2;
      const dLat = (dist * Math.cos(ang)) / 111320;
      const dLng = (dist * Math.sin(ang)) / (111320 * Math.cos((lat * Math.PI) / 180));
      const picks = [...INTERESTS].sort(() => rnd() - 0.5).slice(0, 2 + Math.floor(rnd() * 3)).map((x) => x.id);
      fakes.push({ uid: `demo-${i}`, pv: i % 3 !== 0, gd: (tmpGd = rnd() < 0.5 ? 'm' : 'f'), g: encode(lat + dLat, lng + dLng, GEO.STORE_PRECISION), n: pick(NAMES), e: randomPortraitCode(tmpGd, rnd), b: pick(BIOS), q: pick(QS), m: pick(MS), i: picks.join(','), l: [pick(['id', 'en', 'ko']), pick(['en', 'ja'])].filter((x, k, a) => a.indexOf(x) === k).join(','), ...(i % 2 ? { w: ['ko', 'id', 'en'][i % 3] } : {}), ...(i % 3 !== 1 ? { r: demoEra(i) } : {}) });
    }
  }

  const DEMO_CC = [['KR', 8], ['ID', 8], ['JP', 5], ['US', 5], ['TW', 4], ['SG', 4]];
  function ensureCountryFakes() {
    if (ccFakes) return;
    ccFakes = [];
    let k = 0;
    for (const [cc, n] of DEMO_CC) {
      for (let j = 0; j < n; j++, k++) {
        const picks = [...INTERESTS].sort(() => rnd() - 0.5).slice(0, 2 + Math.floor(rnd() * 3)).map((x) => x.id);
        ccFakes.push({ uid: `demo-cc-${k}`, pv: k % 3 !== 1, cc, gd: (tmpGd = rnd() < 0.5 ? 'm' : 'f'), n: pick(NAMES), e: randomPortraitCode(tmpGd, rnd), b: pick(BIOS), q: pick(QS), m: pick(MS), i: picks.join(','), l: [pick(['id', 'en', 'ko', 'ja', 'zh']), pick(['en', 'ja'])].filter((x, q, a) => a.indexOf(x) === q).join(','), ...(k % 2 ? { w: ['ko', 'id', 'en'][k % 3] } : {}), ...(k % 3 !== 0 ? { r: demoEra(k + 1) } : {}), age: Math.floor(rnd() * 200000) });
      }
    }
  }

  function pushMessage(chatId, m) {
    const list = messages.get(chatId) ?? [];
    list.push(m);
    messages.set(chatId, list);
    const c = chats.get(chatId);
    if (c) { c.l = (m.un ? `${m.un}: ${m.x}` : m.x).slice(0, 40); c.t = m.t; c.lu = m.u; if (String(m.u).startsWith('demo-')) c.u = (c.u || 0) + 1; } // 데모: 가짜 상대가 보낸 글만 안 읽음 개수에 더한다
    msgCbs.get(chatId)?.forEach((f) => f(m));
    emitChats();
  }

  function fakeSays(chatId, text, delay) {
    const fakeUid = chatId.split('_').find((x) => x.startsWith('demo-'));
    setTimeout(() => { if (chats.has(chatId)) pushMessage(chatId, { id: `m${++seq}`, u: fakeUid, x: text, t: Date.now() }); }, delay);
  }

  function openChat(me, peer) {
    const id = pairId(me.uid, peer.uid);
    if (!chats.has(id)) chats.set(id, { w: peer.uid, n: peer.n, e: peer.e, l: '', t: Date.now() });
    emitChats();
    return id;
  }

  return {
    kind: 'demo',

    onAuth(cb) {
      authCbs.add(cb);
      queueMicrotask(() => cb(load('demo.signedIn') ? user ?? (user = { uid: 'demo-me', name: '', anonymous: !/[?&]member=1/.test(location.search), phone: load('demo.phone', '') }) : null));
      return () => authCbs.delete(cb);
    },
    async signInGoogle() { return this.signInGuest(); },
    async signInFacebook() { return this.signInGuest(); },
    reauthKind() { return 'anonymous'; },
    async reauthenticate() { /* 데모: 본인 확인 불필요 */ },
    async signInGuest() {
      remove('demo.account');
      // 데모 전용: ?member=1 이면 게스트 로그인도 '회원' 으로 취급(자동 테스트가 대화 기능을 쓸 수 있게)
      user = { uid: 'demo-me', name: '', anonymous: !/[?&]member=1/.test(location.search), phone: load('demo.phone', '') };
      save('demo.signedIn', true);
      authCbs.forEach((f) => f(user));
    },
    // ───── 이메일 계정(데모): 브라우저 localStorage 에만 저장. 비밀번호는 SHA-256 해시로만 보관, 실제 메일은 발송되지 않음 ─────
    async checkIdAvailable(id) { await sleep(80); return !(load('demo.accounts') ?? {})[id]; },
    async checkEmailAvailable(email) { await sleep(80); const e = String(email).trim().toLowerCase(); return !Object.values(load('demo.accounts') ?? {}).some((a) => String(a.email).toLowerCase() === e); },
    async signUpEmail({ id, email, password }) {
      await sleep(120);
      const acc = load('demo.accounts') ?? {};
      if (acc[id]) throw Object.assign(new Error('auth/id-taken'), { code: 'auth/id-taken' });
      if (Object.values(acc).some((a) => String(a.email).toLowerCase() === String(email).toLowerCase())) throw Object.assign(new Error('auth/email-already-in-use'), { code: 'auth/email-already-in-use' });
      acc[id] = { email, hash: await sha256(password) };
      save('demo.accounts', acc);
      save('demo.account', { id, email }); // 계정별 프로필 키(demo.profile.<id>) → 새 계정은 프로필 만들기부터
      save('demo.verified', false);
      user = { uid: 'demo-me', name: '', anonymous: false, email, emailVerified: false, phone: load('demo.phone', '') };
      save('demo.signedIn', true);
      authCbs.forEach((f) => f(user));
      return true;
    },
    async resendVerification() { await sleep(80); save('demo.verifyMails', (load('demo.verifyMails', 0) || 0) + 1); return true; }, // 데모: 실제 메일은 없고 횟수만 기록
    async refreshVerified() { await sleep(60); return load('demo.verified', false) === true; },
    async signInWithId(idOrEmail, password) {
      await sleep(120);
      const raw = String(idOrEmail).trim();
      const acc = load('demo.accounts') ?? {};
      const id = raw.includes('@') ? Object.keys(acc).find((k) => acc[k].email === raw) : raw.toLowerCase();
      if (!id || !acc[id] || acc[id].hash !== (await sha256(password))) throw Object.assign(new Error('auth/invalid-credential'), { code: 'auth/invalid-credential' });
      save('demo.account', { id, email: acc[id].email });
      user = { uid: 'demo-me', name: '', anonymous: false, email: acc[id].email, emailVerified: load('demo.verified', false) === true, phone: load('demo.phone', '') };
      save('demo.signedIn', true);
      authCbs.forEach((f) => f(user));
    },
    async sendPasswordReset() { await sleep(100); return { sent: true, demo: true }; }, // 데모: 실제 메일 없음
    async getAccount() { return load('demo.account'); },
    async changePassword(current, next) {
      await sleep(120);
      const me = load('demo.account'); const acc = load('demo.accounts') ?? {};
      if (!me || !acc[me.id] || acc[me.id].hash !== (await sha256(current))) throw Object.assign(new Error('auth/wrong-password'), { code: 'auth/wrong-password' });
      acc[me.id].hash = await sha256(next); save('demo.accounts', acc);
    },

    async signOut() {
      remove('demo.account');
      user = null;
      remove('demo.signedIn');
      authCbs.forEach((f) => f(null));
    },

    async getMyProfile() { await sleep(40); return load(pk()); },
    async getPhoto(uid) { return uid === 'demo-me' ? load('demo.photo') ?? '' : uid.startsWith('demo-q') ? demoPhoto(uid) : ''; },
    // ───── v3.20.0 안전 알림 (데모: 보낸 알림은 기록만, 받는 쪽은 _test 로 주입) ─────
    async alertSend(to, me, a) { sentAlerts.push({ to, ...a, t: Date.now() }); },
    onAlerts(uid, cb) { alertCbs.add(cb); cb([...alertsIn]); return () => alertCbs.delete(cb); },
    async checkinSet(uid) { checkins.set(uid, Date.now()); },
    // v6.11.0 출석 체크인(데모: 이 브라우저에만 저장)
    async attendLoad() { return load('demo.attend', []); },
    async attendAdjLoad() { return load('demo.attendAdj', { pa: 0, lv: 0 }); },
    async attendCheckIn(uid, key) { const a = load('demo.attend', []); if (a.includes(key)) return 'exists'; a.push(key); save('demo.attend', a); return 'ok'; },
    async checkinGet(uid) { return checkins.get(uid) || 0; },
    async alertClear(uid, id) { const i = alertsIn.findIndex((x) => x.id === id); if (i >= 0) alertsIn.splice(i, 1); emitAlerts(); },
    // ───── v3.19.0 동네 모임 (데모) ─────
    async eventCreate(ev) {
      const gid = await this.createGroup({ uid: ev.h, n: ev.hn, e: ev.he }, ev.t, []);
      const id = `ev${++seq}`;
      evs.set(id, { id, ...ev, gid, m: 0, c: Date.now() }); evJoins.set(id, new Map());
      setTimeout(() => { evJoins.get(id)?.set('demo-q9', { n: '수진', e: 'f05', s: 'req', t: Date.now() }); }, 1500); // 데모: 잠시 후 누군가 신청
      return id;
    },
    async eventsNearby(lat, lng) { seedEvents(lat, lng); return [...evs.values()].filter((e) => !e.mine); },
    async eventsMine(uid) { return [...evs.values()].filter((e) => e.h === uid); },
    async eventJoinGet(id, uid) { const j = evJoins.get(id)?.get(uid); return j ? { s: j.s } : null; },
    async eventJoinSet(id, uid, card) {
      if (!evJoins.has(id)) evJoins.set(id, new Map());
      evJoins.get(id).set(uid, { n: card.n, e: card.e, s: 'req', t: Date.now() });
      const ev = evs.get(id);
      if (ev && ev.seed) setTimeout(() => { // 데모 주최자는 잠시 후 승인하고 대화방에 초대한다
        const j = evJoins.get(id)?.get(uid); if (!j || j.s !== 'req') return;
        j.s = 'ok'; ev.m = Math.min(ev.cap - 1, ev.m + 1);
        invitesIn.push({ gid: `g-${id}`, by: ev.h, bn: ev.hn, be: ev.he, n: ev.t, t: Date.now() }); emitInvites();
      }, 1200);
    },
    async eventJoinDel(id, uid) { evJoins.get(id)?.delete(uid); },
    async eventJoinList(id) { return [...(evJoins.get(id) ?? new Map()).entries()].map(([uid, v]) => ({ uid, ...v })).sort((a, b) => a.t - b.t); },
    async eventDecide(ev, target, ok, me) {
      const j = evJoins.get(ev.id); if (!j) return;
      if (!ok) { j.delete(target.uid); return; }
      j.get(target.uid).s = 'ok'; const e = evs.get(ev.id); e.m = Math.min(e.cap - 1, e.m + 1);
      if (e.gid) { const set = groupMembers.get(e.gid); set?.add(target.uid); }
    },
    async eventCancel(id) { evs.delete(id); evJoins.delete(id); },
    // ───── v3.18.0 음성 통화 (데모) ─────
    async callRing(chatId, from, toUid) {
      callBus.delete(chatId); fakePeers.get(chatId)?.hangup(false);
      if (toUid.startsWith('demo-') && toUid !== 'demo-me') setTimeout(() => { spawnFake(chatId, toUid, 'answer'); }, 900);
    },
    callSignal(chatId, uid) { return signalFor(chatId, uid); },
    onCallInbox(uid, cb) { if (!inboxCbs.has(uid)) inboxCbs.set(uid, new Set()); inboxCbs.get(uid).add(cb); cb([...(inbox.get(uid) ?? new Map()).entries()].map(([chatId, v]) => ({ chatId, ...v }))); return () => inboxCbs.get(uid)?.delete(cb); },
    async callInboxClear(uid, chatId) { inbox.get(uid)?.delete(chatId); emitInbox(uid); },
    async callEnd(chatId, peerUid) { inbox.get(peerUid)?.delete(chatId); emitInbox(peerUid); setTimeout(() => { fakePeers.get(chatId)?.hangup(false); callBus.delete(chatId); }, 300); },
    // v5.0.0: 회원 앱의 데모에는 관리자 권한이 없다(?admin=1 제거). 관리자 센터는 자체 DEMO 백엔드(ui/admin/demo-api.js)를 쓴다.
    async isAdmin() { return false; },
    async getPublicSettings() { return {}; },
    async saveProfile(uid, p, isNew, photo) {
      if (typeof photo === 'string') save('demo.photo', photo); else if (photo === null) remove('demo.photo');
      return this._saveProfile(uid, p);
    },
    async _saveProfile(uid, p) { const old = load(pk()) ?? {}; save(pk(), { ...p, ...(old.u ? { u: old.u } : {}), ...(old.pv ? { pv: true } : {}) }); },
    async deleteMyData() { const a = load('demo.account'); if (a) { const acc = load('demo.accounts') ?? {}; delete acc[a.id]; save('demo.accounts', acc); remove('demo.account'); } remove(pk()); remove('demo.photo'); remove('demo.signedIn'); user = null; waves.length = 0; chats.clear(); messages.clear(); authCbs.forEach((f) => f(null)); },

    // v3.14.0: 데모 전화 인증 — 인증번호는 항상 PHONE.DEMO_CODE. 같은 번호를 두 계정에 쓰면 거절(실서버의 중복 방지 흉내)
    async phoneStart(phone) {
      await sleep(120);
      const used = load('demo.phoneOwners', {});
      if (used[phone] && used[phone] !== 'demo-me') throw Object.assign(new Error('auth/credential-already-in-use'), { code: 'auth/credential-already-in-use' });
      demoPhone = phone;
    },
    async phoneConfirm(code) {
      await sleep(80);
      if (!demoPhone) throw Object.assign(new Error('auth/no-pending'), { code: 'auth/no-pending' });
      if (code !== PHONE.DEMO_CODE) throw Object.assign(new Error('auth/invalid-verification-code'), { code: 'auth/invalid-verification-code' });
      save('demo.phone', demoPhone); save('demo.phoneOwners', { ...load('demo.phoneOwners', {}), [demoPhone]: 'demo-me' });
      if (user) user.phone = demoPhone;
      const ph = demoPhone; demoPhone = '';
      authCbs.forEach((f) => f(user));
      return ph;
    },
    async setPhoneVerified() { const old = load(pk()) ?? {}; save(pk(), { ...old, pv: true }); },
    async publishLocation() { /* 데모: 서버 저장 없음 */ },
    async removeLocation() {},
    /** 국가별 접속자 게시/삭제 — 위치와 무관. 데모는 서버가 없으므로 메모리에만 기록 */
    async registerPush() { return { ok: false, reason: 'demo' }; },
    async publishOnline(uid, cc, card) { selfOnline.cc = cc; selfOnline.card = card; },
    onReconnect() { return () => {}; },
    async removeOnline() { selfOnline.cc = ''; selfOnline.card = null; },
    /** cc === 'ALL' 이면 전체. 서버 쿼리와 동일하게 상한을 적용한다 */
    async queryCountry(cc, limit = 100) {
      ensureCountryFakes();
      await sleep(40 + rnd() * 80);
      const now = Date.now();
      return ccFakes
        .filter((f) => cc === 'ALL' || f.cc === cc)
        .slice(0, limit)
        .map((f) => ({ uid: f.uid, cc: f.cc, gd: f.gd, t: now - f.age, n: f.n, e: f.e, b: f.b, q: f.q, m: f.m, i: f.i, l: f.l, ...(f.w ? { w: f.w } : {}), ...(f.r ? { r: f.r } : {}), ...(f.pv ? { pv: true } : {}) }));
    },
    async queryNearby(lat, lng, radius) {
      ensureFakes(lat, lng);
      await sleep(60 + rnd() * 120); // 네트워크 지연 흉내
      const { prefixes } = coverPrefixes(lat, lng, radius);
      const per = new Map();
      const out = [];
      for (const f of fakes) {
        const hit = prefixes.find((p) => f.g.startsWith(p));
        if (!hit) continue;
        const c = (per.get(hit) ?? 0) + 1;
        if (c > GEO.PER_CELL_LIMIT) continue; // 실제 쿼리의 limitToFirst 와 동일한 상한
        per.set(hit, c);
        out.push({ uid: f.uid, g: f.g, gd: f.gd, t: Date.now() - Math.floor(rnd() * 120000), n: f.n, e: f.e, b: f.b, q: f.q, m: f.m, i: f.i, l: f.l, ...(f.w ? { w: f.w } : {}), ...(f.r ? { r: f.r } : {}), ...(f.pv ? { pv: true } : {}) });
      }
      return out;
    },

    async sendWave(toUid, fromUid, card) {
      if (toUid.startsWith('demo-')) {
        const peer = fakes?.find((f) => f.uid === toUid) ?? ccFakes?.find((f) => f.uid === toUid);
        if (peer) {
          setTimeout(() => { // 상대가 잠시 후 수락하고 먼저 말을 건다
            const id = openChat({ uid: fromUid, ...card }, peer);
            fakeSays(id, pick(GREETINGS), 1200);
          }, 1800);
        }
      }
    },
    onWaves(uid, cb) {
      waveCbs.add(cb);
      cb([...waves]);
      if (!waves.length && fakes === null) {
        setTimeout(() => { // 처음 한 번, 근처 누군가가 먼저 인사를 보내온다
          const f = fakes?.[3] ?? { uid: 'demo-3', n: pick(NAMES), e: randomAvatarCode(rnd) };
          if (!waves.some((w) => w.from === f.uid)) { waves.push({ from: f.uid, n: f.n, e: f.e, t: Date.now() }); emitWaves(); }
        }, 5000);
      }
      return () => waveCbs.delete(cb);
    },
    async declineWave(meUid, fromUid) {
      const i = waves.findIndex((w) => w.from === fromUid);
      if (i >= 0) waves.splice(i, 1);
      emitWaves();
    },
    async acceptWave(me, from) {
      const i = waves.findIndex((w) => w.from === from.uid);
      if (i >= 0) waves.splice(i, 1);
      emitWaves();
      const id = openChat(me, from);
      fakeSays(id, pick(GREETINGS), 900);
      return id;
    },

    onChats(uid, cb) {
      chatCbs.add(cb);
      cb([...chats.entries()].map(([id, v]) => ({ id, ...v })));
      return () => chatCbs.delete(cb);
    },
    onMessages(chatId, cb) {
      const set = msgCbs.get(chatId) ?? new Set();
      set.add(cb);
      msgCbs.set(chatId, set);
      (messages.get(chatId) ?? []).forEach(cb);
      return () => set.delete(cb);
    },
    // ───── v6.13.2: 프로필 팝업 · 공감 ─────
    async getProfile(uid) {
      const f = [...(fakes ?? []), ...(ccFakes ?? [])].find((x) => x.uid === uid);
      if (f) return { uid, n: f.n, e: f.e, b: f.b || '', i: f.i || '', l: f.l || '', w: f.w || '', q: f.q || '', m: f.m || '', r: f.r || '', s: f.s || '', sx: 0, cc: f.cc || '', gd: f.gd || '', pv: f.pv === true, c: Date.now() - 3 * 86400000 };
      return null;
    },
    async setReaction(chatId, uid, mid, emoji, on) {
      const all = reactMap.get(chatId) ?? {}; const byE = (all[mid] ??= {}); const us = (byE[emoji] ??= []);
      const i = us.indexOf(uid); if (on && i < 0) us.push(uid); if (!on && i >= 0) us.splice(i, 1); if (!us.length) delete byE[emoji];
      reactMap.set(chatId, all); reactCbs.get(chatId)?.forEach((f) => f(JSON.parse(JSON.stringify(all))));
    },
    onReactions(chatId, cb) {
      const set = reactCbs.get(chatId) ?? new Set(); set.add(cb); reactCbs.set(chatId, set);
      cb(JSON.parse(JSON.stringify(reactMap.get(chatId) ?? {})));
      return () => set.delete(cb);
    },
    // ───── v6.13.0: 읽음·삭제 ─────
    async markRead(chatId, uid, { quiet = false } = {}) {
      const c = chats.get(chatId); if (c) { c.r = Date.now(); c.u = 0; emitChats(); }
      if (!quiet) { const o = readsMap.get(chatId) ?? {}; o[uid] = Date.now(); readsMap.set(chatId, o); readCbs.get(chatId)?.forEach((f) => f({ ...o })); }
    },
    onReads(chatId, cb) {
      const set = readCbs.get(chatId) ?? new Set(); set.add(cb); readCbs.set(chatId, set);
      cb({ ...(readsMap.get(chatId) ?? {}) });
      return () => set.delete(cb);
    },
    async deleteMessage(chatId, uid, mid, { last = false } = {}) {
      const m = (messages.get(chatId) ?? []).find((x) => x.id === mid && x.u === uid); if (!m) return;
      m.d = true; delete m.im; // 원문은 그대로 두고 표시만 가린다(서버와 동일)
      msgCbs.get(chatId)?.forEach((f) => f({ id: m.id, u: m.u, x: '', t: m.t, d: true, upd: true }));
      if (last) { const c = chats.get(chatId); if (c) { c.l = '🗑'; emitChats(); } }
    },
    async sendMessage(chatId, uid, text, peerUid, opts = {}) {
      { const r = tr.node.res; if (r && ['muted', 'suspended', 'banned'].includes(r.s) && (!r.until || r.until > Date.now())) throw Object.assign(new Error('PERMISSION_DENIED'), { code: 'PERMISSION_DENIED' }); } // 규칙 흉내
      const m = { id: `m${++seq}`, u: uid, x: text, t: Date.now() };
      if (opts.group && opts.name) m.un = opts.name;
      if (opts.reply?.id && opts.reply?.q) { m.rp = String(opts.reply.id); m.rq = String(opts.reply.q).slice(0, 60); }
      pushMessage(chatId, m);
      if (!opts.group) setTimeout(() => { const o = readsMap.get(chatId) ?? {}; o[peerUid] = Date.now(); readsMap.set(chatId, o); readCbs.get(chatId)?.forEach((f) => f({ ...o })); }, 1000); // 데모: 상대가 곧 읽음
      if (opts.group) {
        const fk = [...(groupMembers.get(chatId) ?? [])].find((x) => x.startsWith('demo-'));
        if (fk) setTimeout(() => pushMessage(chatId, { id: `m${++seq}`, u: fk, x: pick(REPLIES), t: Date.now(), un: (fakes?.find((f) => f.uid === fk) ?? ccFakes?.find((f) => f.uid === fk))?.n ?? 'demo' }), 1200);
      } else fakeSays(chatId, pick(REPLIES), 1200 + rnd() * 1200);
    },
    // ───── v3.5.0: 그룹 대화 ─────
    async createGroup(me, title, inviteeUids) {
      const gid = `g${++seq}`;
      chats.set(gid, { w: gid, n: title, e: '👥', l: '', t: Date.now(), g: true, lu: '' });
      groupMembers.set(gid, new Set([me.uid]));
      emitChats();
      await this.inviteToGroup(me, gid, title, inviteeUids);
      return gid;
    },
    async inviteToGroup(me, gid, title, inviteeUids) {
      for (const u of inviteeUids) {
        if (!u.startsWith('demo-')) continue;
        const f = fakes?.find((x) => x.uid === u) ?? ccFakes?.find((x) => x.uid === u) ?? { uid: u, n: 'demo' };
        setTimeout(() => { // 데모 상대는 잠시 후 수락하고 인사한다
          groupMembers.get(gid)?.add(u);
          pushMessage(gid, { id: `m${++seq}`, u, x: pick(GREETINGS), t: Date.now(), un: f.n });
        }, 1500);
      }
    },
    onInvites(uid, cb) { inviteCbs.add(cb); cb([...invitesIn]); return () => inviteCbs.delete(cb); },
    async acceptInvite(me, inv) {
      const i = invitesIn.findIndex((x) => x.gid === inv.gid); if (i >= 0) invitesIn.splice(i, 1);
      if (!chats.has(inv.gid)) chats.set(inv.gid, { w: inv.gid, n: inv.n || '👥', e: '👥', l: '', t: Date.now(), g: true, lu: '' });
      (groupMembers.get(inv.gid) ?? groupMembers.set(inv.gid, new Set()).get(inv.gid)).add(me.uid);
      emitInvites(); emitChats();
      return inv.gid;
    },
    async declineInvite(uid, gid) { const i = invitesIn.findIndex((x) => x.gid === gid); if (i >= 0) invitesIn.splice(i, 1); emitInvites(); },
    async getMembers(chatId) { return [...(groupMembers.get(chatId) ?? [])]; },
    async getCards(uids) { const out = {}; [...new Set(uids)].forEach((u, i) => { out[u] = { n: u === 'demo-me' ? '나' : `친구${i}`, e: ['m01', 'f01', 'm02', 'f02'][i % 4] }; }); return out; },
    async leaveGroup(uid, chatId) { groupMembers.get(chatId)?.delete(uid); chats.delete(chatId); emitChats(); },
    /** 테스트/데모 전용: 다른 사람이 나를 그룹 대화에 초대한 상황을 흉내 낸다 */
    injectInvite(inv) { invitesIn.push({ t: Date.now(), ...inv }); emitInvites(); },

    // ───── v2 (데모) ─────
    async claimUsername(uid, name, prev) {
      if (usernames.has(name) && usernames.get(name) !== uid) throw new Error(t('pf.nameTaken'));
      if (prev) usernames.delete(prev);
      usernames.set(name, uid);
      const p = load('demo.profile') ?? {};
      save('demo.profile', { ...p, u: name });
    },
    async findByUsername(name) {
      const uid = usernames.get(name);
      return uid ? { uid, n: name, e: '🙂', u: name } : null;
    },
    onFriendRequests(uid, cb) { reqCbs.add(cb); cb([...incoming].map(([from, v]) => ({ from, ...v }))); return () => reqCbs.delete(cb); },
    onFriends(uid, cb) { friendCbs.add(cb); cb([...friends].map(([u, v]) => ({ uid: u, ...v }))); return () => friendCbs.delete(cb); },
    async sendFriendRequest(toUid, fromUid, card) { outgoing.set(toUid, { n: card.n, e: card.e, t: Date.now() }); },
    async cancelFriendRequest(toUid) { outgoing.delete(toUid); },
    async declineFriendRequest(meUid, fromUid) { incoming.delete(fromUid); emitReqs(); },
    async acceptFriendRequest(me, from) { incoming.delete(from.uid); friends.set(from.uid, { n: from.n, e: from.e, t: Date.now() }); emitReqs(); emitFriends(); },
    async removeFriend(meUid, friendUid) { friends.delete(friendUid); shareData.delete(friendUid); incoming.delete(friendUid); outgoing.delete(friendUid); emitFriends(); emitReqs(); emitShare(friendUid); },
    async setFavorite(meUid, friendUid, fav) { const f = friends.get(friendUid); if (f) { f.f = Boolean(fav); emitFriends(); } },
    async publishShares(ownerUid, viewerUids, pos, x) { shared.last = { viewerUids: [...viewerUids], pos: { ...pos }, x, t: Date.now() }; },
    async clearShares(ownerUid, viewerUids) { shared.last = null; shared.cleared = (shared.cleared ?? 0) + 1; },
    onShare(viewerUid, ownerUid, cb) {
      const set = shareCbs.get(ownerUid) ?? new Set();
      set.add(cb); shareCbs.set(ownerUid, set);
      cb(shareData.get(ownerUid) ?? null);
      return () => set.delete(cb);
    },
    async saveShareState(uid, st) { save('demo.shareState', st); },
    async getShareState() { return load('demo.shareState'); },

    // 테스트/개발 전용: 상대방 쪽에서 일어나는 일을 주입한다 (앱 화면에서는 호출되지 않음)
    _test: {
      /** 상대가 나에게 전화를 건다(데모 전용): 수신 알림 + 가짜 발신자가 offer 를 보낸다 */
      incomingCall(chatId, fromUid, n = '상대', e = 'f01', myUid = 'demo-me') {
        callBus.delete(chatId); spawnFake(chatId, fromUid, 'call');
        if (!inbox.has(myUid)) inbox.set(myUid, new Map());
        inbox.get(myUid).set(chatId, { from: fromUid, n, e, t: Date.now() }); emitInbox(myUid);
      },
      get fakePeerStates() { return [...fakePeers.entries()].map(([id, v]) => [id, v.state]); },
      addFriend(uid, n, e = 'f01') { friends.set(uid, { n, e, t: Date.now() }); emitFriends(); },
      setCheckin(uid, t) { checkins.set(uid, t); },
      /** 상대가 대화방에 메시지를 보낸다(데모 전용) */
      say(chatId, x) { const w = chats.get(chatId)?.w; pushMessage(chatId, { id: `m${++seq}`, u: w || 'demo-x', x, t: Date.now() }); },
      /** 테스트 전용: 상대가 보낸 메시지를 채팅방에 넣는다 */
      trustSet(patch) { tr.node = { ...tr.node, ...patch }; trEmit(); },
      trustTx(row) { tr.tx = [{ id: `t${tr.tx.length}`, t: Date.now(), ...row }, ...tr.tx]; trEmit(); },
      trustWarn(w) { tr.warns = [{ id: `w${tr.warns.length + 1}`, st: 'active', t: Date.now(), exp: Date.now() + 180 * 86400000, ap: 'none', sev: 'normal', ...w }, ...tr.warns]; trEmit(); },
      trustNote(n) { tr.notes = [{ id: `n${tr.notes.length + 1}`, t: Date.now(), ...n }, ...tr.notes]; trEmit(); },
      trustPolicy(p) { tr.policy = p; },
      trustDecide(wid, s) { tr.appeals = { ...tr.appeals, [wid]: { ...tr.appeals[wid], s, dt: Date.now(), cm: 'demo' } }; trustCbs.appeals.forEach((f) => f(tr.appeals)); },
      get feedback() { return [...tr.fb.entries()]; },
      incomingMessage(chatId, fromUid, text) { pushMessage(chatId, { id: `m${++seq}`, u: fromUid, x: text, t: Date.now() }); },
      incomingAlert(a) { alertsIn.push({ id: `al${++seq}`, t: Date.now(), ...a }); emitAlerts(); },
      get sentAlerts() { return sentAlerts; },
      incomingWave(uid, n, e = 'm01') { if (!waves.some((w) => w.from === uid)) { waves.push({ from: uid, n, e, t: Date.now() }); emitWaves(); } },
      incomingRequest(uid, n, e = '🙂') { incoming.set(uid, { n, e, t: Date.now() }); emitReqs(); },
      acceptOutgoing(uid) { const o = outgoing.get(uid); if (!o) return false; outgoing.delete(uid); friends.set(uid, { ...o, t: Date.now() }); emitFriends(); return true; },
      setFriendShare(uid, node) { shareData.set(uid, node); emitShare(uid); },
      get lastShare() { return shared.last; },
      get cleared() { return shared.cleared ?? 0; },
      get outgoing() { return [...outgoing.keys()]; },
    },

    // ───── v5.6.0 신뢰·평판(데모: 메모리. 서버 정산·규칙은 없으며 _test 훅으로 상태를 주입한다) ─────
    onTrust(uid, cb) { trustCbs.trust.add(cb); cb(tr.node); return () => trustCbs.trust.delete(cb); },
    onTrustTx(uid, cb) { trustCbs.tx.add(cb); cb(tr.tx); return () => trustCbs.tx.delete(cb); },
    onTrustWarns(uid, cb) { trustCbs.warns.add(cb); cb(tr.warns); return () => trustCbs.warns.delete(cb); },
    onTrustNotes(uid, cb) { trustCbs.notes.add(cb); cb(tr.notes); return () => trustCbs.notes.delete(cb); },
    onAppeals(uid, cb) { trustCbs.appeals.add(cb); cb(tr.appeals); return () => trustCbs.appeals.delete(cb); },
    async getTrustPolicy() { return tr.policy; },
    async getTrustPub(uids) { const out = {}; uids.forEach((u) => { if (tr.pub[u]) out[u] = tr.pub[u]; else if (/^demo-q/.test(u)) { const n = [...u].reduce((a, c) => a + c.charCodeAt(0), 0); out[u] = { lv: ['excellent', 'good', 'normal', 'normal', 'caution'][n % 5], vf: n % 3 === 0 }; } }); return out; },
    async submitAppeal(uid, wid, { why, ev }) {
      if (tr.appeals[wid]) throw Object.assign(new Error('PERMISSION_DENIED'), { code: 'PERMISSION_DENIED' }); // 규칙: 경고당 1회
      tr.appeals = { ...tr.appeals, [wid]: { why, ev, t: Date.now(), s: 'pending' } }; trustCbs.appeals.forEach((f) => f(tr.appeals));
    },
    async submitFeedback(chatId, uid, to, cats) {
      if (tr.fb.has(chatId)) throw Object.assign(new Error('PERMISSION_DENIED'), { code: 'PERMISSION_DENIED' }); // 규칙: 대화당 1회
      tr.fb.set(chatId, { to, c: cats.join(','), t: Date.now() });
    },
    async getFeedback(chatId) { return tr.fb.get(chatId) || null; },
    onBlocks(uid, cb) { blockCbs.add(cb); cb([...blocks]); return () => blockCbs.delete(cb); },
    async block(uid, target, { chatId } = {}) {
      blocks.add(target); emitBlocks();
      const i = waves.findIndex((w) => w.from === target); if (i >= 0) { waves.splice(i, 1); emitWaves(); }
      // v3.4.0 연쇄 정리: 친구·위치 공유·친구요청·채팅방 숨김
      friends.delete(target); shareData.delete(target); incoming.delete(target); outgoing.delete(target);
      emitFriends(); emitReqs(); emitShare(target);
      if (chatId && chats.has(chatId)) { chats.get(chatId).h = Date.now(); emitChats(); }
    },
    async report(rec) { reportsLog.push({ ...rec, t: Date.now() }); }, // 신고는 기록만 — 점수·경고에 영향 없음(서버 동작과 동일)
    async getRecentMessages(chatId, peerUid, n = 5) { return (messages.get(chatId) ?? []).filter((m) => m.u === peerUid).slice(-n).map((m) => ({ x: m.x, t: m.t })); },
    async setChatMeta(uid, chatId, meta) {
      const c = chats.get(chatId); if (!c) return;
      if ('pn' in meta) c.pn = meta.pn ? String(meta.pn).slice(0, 20) : '';
      if ('pin' in meta) c.pin = meta.pin ? Date.now() : 0;
      emitChats();
    },
    async leaveChat(uid, chatId) { const c = chats.get(chatId); if (c) { c.h = Date.now(); emitChats(); } },
    async sendImage(chatId, uid, uri, peerUid, opts = {}) {
      const m = { id: `m${++seq}`, u: uid, x: '📷', t: Date.now(), k: 'img', im: uri };
      if (opts.group && opts.name) m.un = opts.name;
      pushMessage(chatId, m);
    },
    async sendMeetup(chatId, uid, card, peerUid, opts = {}) {
      const text = `📅 ${new Date(card.at).toISOString().slice(0, 16).replace('T', ' ')} · ${card.place}`;
      const m = { id: `m${++seq}`, u: uid, x: text, t: Date.now(), k: 'meet', mt: card.at, mp: card.place };
      if (opts.group && opts.name) m.un = opts.name;
      if (card.note) m.mn = card.note;
      if (card.la != null) { m.mla = card.la; m.mlo = card.lo; }
      pushMessage(chatId, m);
    },
    get reportsLog() { return reportsLog; },
  };
}
