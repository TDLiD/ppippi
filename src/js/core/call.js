// 음성 통화 컨트롤러 (v3.18.0): 상태(store.call / store.incomingCall) + VoiceCall + 백엔드 시그널링을 묶는다.
//  store.call = { chatId, peer:{uid,n,e}, dir:'out'|'in', phase:'ringing'|'connecting'|'connected'|'ended'|'failed', startedAt, muted } | null
//  store.incomingCall = { chatId, from, n, e, t } | null
import { VoiceCall } from '../services/voice.js';
import { VOICE } from '../config/constants.js';
import { showLocalNotification } from '../services/install.js';

export function createCalls({ store, getBackend, toast, t }) {
  let vc = null; let ringTimer = 0; let endTimer = 0; let inboxUn = null; let audioEl = null; let lastOut = 0;
  const me = () => store.get().user?.uid;
  const setCall = (patch) => store.set({ call: patch === null ? null : { ...store.get().call, ...patch } });

  function audio() {
    if (!audioEl) { audioEl = document.createElement('audio'); audioEl.id = 'call-audio'; audioEl.autoplay = true; audioEl.setAttribute('playsinline', ''); document.body.append(audioEl); }
    return audioEl;
  }
  const getStream = () => {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('no-media'), { name: 'NotSupportedError' });
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  };
  const iceServers = () => (store.get().backendKind === 'demo' ? [] : VOICE.ICE_SERVERS);

  function finish(why) {
    clearTimeout(ringTimer);
    const c = store.get().call; if (!c) return;
    const b = getBackend();
    if (c.dir === 'out') b.callEnd?.(c.chatId, c.peer.uid, me()).catch?.(() => {});
    if (audioEl) audioEl.srcObject = null;
    vc = null;
    const phase = why === 'failed' ? 'failed' : 'ended';
    setCall({ phase });
    if (why === 'noAnswer') toast(t('call.noAnswer'));
    else if (why === 'failed') toast(t('call.failed'), 'error');
    else if (why === 'remote') toast(t('call.ended'));
    clearTimeout(endTimer); endTimer = setTimeout(() => { if (['ended', 'failed'].includes(store.get().call?.phase)) setCall(null); }, 1800);
  }

  function makeVc(chatId, peer, dir) {
    const b = getBackend();
    const signal = b.callSignal(chatId, me());
    vc = new VoiceCall({
      signal, getStream, iceServers: iceServers(),
      onRemote: (stream) => { const a = audio(); a.srcObject = stream; a.play?.().catch(() => {}); },
      onState: (s) => {
        if (!store.get().call || store.get().call.chatId !== chatId) return;
        if (s === 'connected') { clearTimeout(ringTimer); setCall({ phase: 'connected', startedAt: Date.now() }); }
        else if (s === 'connecting') { clearTimeout(ringTimer); if (store.get().call.phase !== 'connected') setCall({ phase: 'connecting' }); }
        else if (s === 'ended') finish('remote');
        else if (s === 'failed') finish('failed');
      },
    });
    return vc;
  }

  const api = {
    /** 발신(1:1 대화방만) */
    async start(chatId) {
      const s = store.get();
      if (s.call || vc) { toast(t('call.busy')); return false; }
      const chat = s.chats.find((c) => c.id === chatId);
      if (!chat || chat.g) return false;
      if (Date.now() - lastOut < 5000) return false; lastOut = Date.now();
      const peer = { uid: chat.w, n: chat.n, e: chat.e };
      store.set({ call: { chatId, peer, dir: 'out', phase: 'ringing', startedAt: 0, muted: false } });
      try {
        await getBackend().callRing(chatId, { uid: me(), n: s.profile?.n || '', e: s.profile?.e || '' }, peer.uid);
        const c = makeVc(chatId, peer, 'out');
        ringTimer = setTimeout(() => { vc?.hangup(true); finish('noAnswer'); }, VOICE.RING_MS);
        await c.start();
      } catch (e) {
        console.warn('[call] start failed', e);
        vc?.hangup(false); clearTimeout(ringTimer); vc = null; setCall(null);
        getBackend().callEnd?.(chatId, peer.uid, me()).catch?.(() => {});
        toast(t(e?.name === 'NotAllowedError' || e?.name === 'SecurityError' ? 'call.micDenied' : e?.name === 'NotFoundError' ? 'call.noMic' : 'call.failed'), 'error');
        return false;
      }
      return true;
    },
    async accept() {
      const inc = store.get().incomingCall; if (!inc || store.get().call) return false;
      const peer = { uid: inc.from, n: inc.n, e: inc.e };
      store.set({ incomingCall: null, call: { chatId: inc.chatId, peer, dir: 'in', phase: 'connecting', startedAt: 0, muted: false } });
      getBackend().callInboxClear?.(me(), inc.chatId).catch?.(() => {});
      const c = makeVc(inc.chatId, peer, 'in');
      await c.accept();
      ringTimer = setTimeout(() => { vc?.hangup(true); finish('failed'); }, VOICE.CONNECT_MS);
      return true;
    },
    decline() {
      const inc = store.get().incomingCall; if (!inc) return;
      store.set({ incomingCall: null });
      const b = getBackend();
      try { b.callSignal(inc.chatId, me()).send({ k: 'bye' }); } catch { /* 무시 */ }
      b.callInboxClear?.(me(), inc.chatId).catch?.(() => {});
    },
    hangup() { if (vc) vc.hangup(true); finish('local'); },
    toggleMute() { const c = store.get().call; if (!c || !vc) return; const muted = !c.muted; vc.mute(muted); setCall({ muted }); },
    /** 로그인 후 수신 대기 시작 */
    watchInbox() {
      api.stopWatching();
      const b = getBackend(); if (!b.onCallInbox || !me()) return;
      inboxUn = b.onCallInbox(me(), (list) => {
        const fresh = (list || []).filter((x) => Date.now() - (x.t || 0) < VOICE.RING_MS).sort((a, b2) => b2.t - a.t);
        const cur = store.get();
        const next = fresh[0];
        if (!next) { if (cur.incomingCall) store.set({ incomingCall: null }); return; }
        if (cur.call || vc) { // 통화 중이면 자동 거절(통화 중)
          if (!cur.call || cur.call.chatId !== next.chatId) { try { b.callSignal(next.chatId, me()).send({ k: 'bye' }); } catch { /* 무시 */ } b.callInboxClear?.(me(), next.chatId).catch?.(() => {}); }
          return;
        }
        if (cur.incomingCall?.chatId === next.chatId) return;
        store.set({ incomingCall: { chatId: next.chatId, from: next.from, n: next.n || '', e: next.e || '', t: next.t } });
        if (document.hidden) showLocalNotification(`📞 ${next.n || 'ppippi'}`, t('call.incoming'), `ppippi-call-${next.chatId}`, `#/chat/${next.chatId}`);
        navigator.vibrate?.([300, 150, 300]);
      });
    },
    stopWatching() { inboxUn?.(); inboxUn = null; if (vc) vc.hangup(false); vc = null; clearTimeout(ringTimer); store.set({ call: null, incomingCall: null }); },
  };
  return api;
}
