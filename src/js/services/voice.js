// 음성 통화 코어 (v3.18.0): WebRTC 1:1 오디오. 시그널링은 주입받는다(Firebase RTDB / 데모 버스 / 테스트용 루프백).
//  signal: { send(msg), subscribe(cb) → unsub }   msg = { k: 'offer'|'answer'|'ice'|'bye', d: any }
//  상태: idle → calling|incoming → connecting → connected → ended | failed
//  주의: STUN 만 사용(constants.VOICE.ICE_SERVERS). 대칭형 NAT/일부 이동통신망에서는 TURN 서버가 없으면 연결되지 않을 수 있다.
export class VoiceCall {
  constructor({ signal, getStream, onState, onRemote, iceServers = [], RTC = globalThis.RTCPeerConnection }) {
    this.signal = signal; this.getStream = getStream; this.onState = onState || (() => {}); this.onRemote = onRemote || (() => {});
    this.iceServers = iceServers; this.RTC = RTC;
    this.state = 'idle'; this.pc = null; this.local = null; this.pendingIce = []; this.unsub = null; this.hasRemote = false; this.answered = false; this.waitingOffer = false;
  }
  _set(s) { if (this.state === s || this.state === 'ended') return; this.state = s; this.onState(s); }
  _pc() {
    const pc = new this.RTC({ iceServers: this.iceServers });
    pc.onicecandidate = (e) => { if (e.candidate) this.signal.send({ k: 'ice', d: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate }); };
    pc.ontrack = (e) => { if (e.streams?.[0]) this.onRemote(e.streams[0]); };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') this._set('connected');
      else if (pc.connectionState === 'failed') this._fail();
      else if (pc.connectionState === 'disconnected') setTimeout(() => { if (this.pc === pc && pc.connectionState === 'disconnected') this._fail(); }, 6000);
    };
    this.pc = pc; return pc;
  }
  async _attachMic() {
    this.local = await this.getStream();
    for (const tr of this.local.getTracks()) this.pc.addTrack(tr, this.local);
  }
  _listen() {
    this.unsub = this.signal.subscribe((m) => this._onMsg(m).catch(() => this._fail()));
  }
  async _onMsg(m) {
    if (this.state === 'ended' || !m) return;
    if (m.k === 'bye') return this.hangup(false);
    if (m.k === 'offer' && this.waitingOffer && !this.answered) return this._answer(m.d);
    if (m.k === 'answer' && this.pc && !this.hasRemote && !this.pc.currentRemoteDescription) {
      await this.pc.setRemoteDescription(m.d); this.hasRemote = true; await this._drain(); this._set('connecting');
    } else if (m.k === 'ice') {
      if (this.hasRemote) { try { await this.pc.addIceCandidate(m.d); } catch { /* 늦게 온 후보 무시 */ } } else this.pendingIce.push(m.d);
    }
  }
  async _drain() { const q = this.pendingIce; this.pendingIce = []; for (const c of q) { try { await this.pc.addIceCandidate(c); } catch { /* 무시 */ } } }

  /** 발신 */
  async start() {
    this._set('calling'); this._listen(); this._pc();
    try { await this._attachMic(); } catch (e) { this._fail(e); throw e; }
    const offer = await this.pc.createOffer({ offerToReceiveAudio: true });
    await this.pc.setLocalDescription(offer);
    this.signal.send({ k: 'offer', d: { type: offer.type, sdp: offer.sdp } });
  }
  /** 수신 수락: 제안(offer)이 이미 도착해 있거나(재생됨) 곧 도착한다 */
  async accept() {
    this.waitingOffer = true; this._listen();
    this._set('connecting');
  }
  async _answer(offer) {
    this.answered = true; this._pc();
    try { await this._attachMic(); } catch (e) { this._fail(e); return; }
    await this.pc.setRemoteDescription(offer); this.hasRemote = true; await this._drain();
    const ans = await this.pc.createAnswer();
    await this.pc.setLocalDescription(ans);
    this.signal.send({ k: 'answer', d: { type: ans.type, sdp: ans.sdp } });
  }
  mute(on) { this.local?.getAudioTracks().forEach((t) => { t.enabled = !on; }); }
  _fail() { if (this.state === 'ended') return; this._cleanup(); this.state = 'failed'; this.onState('failed'); }
  _cleanup() { try { this.unsub?.(); } catch { /* 무시 */ } this.unsub = null; try { this.pc?.close(); } catch { /* 무시 */ } this.pc = null; this.local?.getTracks().forEach((t) => t.stop()); this.local = null; }
  /** 종료. notify=true 이면 상대에게 bye 전송 */
  hangup(notify = true) {
    if (this.state === 'ended') return;
    if (notify) { try { this.signal.send({ k: 'bye' }); } catch { /* 무시 */ } }
    this._cleanup(); this.state = 'ended'; this.onState('ended');
  }
}

/** 메모리 루프백 시그널(테스트/데모): 두 끝점이 서로의 메시지를 받는다. 구독 전 메시지는 재생(RTDB child_added 와 같은 동작). */
export function loopbackPair() {
  const logs = { a: [], b: [] }; const subs = { a: new Set(), b: new Set() };
  const end = (me, other) => ({
    send: (m) => { logs[other].push(m); queueMicrotask(() => subs[other].forEach((f) => f(m))); },
    subscribe: (cb) => { subs[me].add(cb); queueMicrotask(() => logs[me].forEach((m) => subs[me].has(cb) && cb(m))); return () => subs[me].delete(cb); },
  });
  return { a: end('a', 'b'), b: end('b', 'a') };
}
