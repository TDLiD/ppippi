import './_ko.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VoiceCall, loopbackPair } from '../../src/js/services/voice.js';

// 최소한의 가짜 RTCPeerConnection: 두 끝점이 offer/answer/ice 를 주고받는 순서만 검증(실제 미디어는 e2e)
class FakeRTC {
  constructor() { this.localDescription = null; this.currentRemoteDescription = null; this.added = []; this.tracks = []; this.connectionState = 'new'; FakeRTC.all.push(this); }
  addTrack(t) { this.tracks.push(t); }
  async createOffer() { return { type: 'offer', sdp: 'o' }; }
  async createAnswer() { return { type: 'answer', sdp: 'a' }; }
  async setLocalDescription(d) { this.localDescription = d; setTimeout(() => this.onicecandidate?.({ candidate: { toJSON: () => ({ candidate: `c-${d.type}` }) } }), 0); }
  async setRemoteDescription(d) { this.currentRemoteDescription = d; }
  async addIceCandidate(c) { this.added.push(c); }
  close() { this.closed = true; }
  _connect() { this.connectionState = 'connected'; this.onconnectionstatechange?.(); }
}
FakeRTC.all = [];
const stream = () => ({ getTracks: () => [{ stop() { this.s = true; } }], getAudioTracks: () => [{ enabled: true }] });
const wait = (ms = 20) => new Promise((r) => setTimeout(r, ms));

test('발신·수신: offer → answer → ice 교환 후 connected, 끊으면 상대도 종료', async () => {
  FakeRTC.all = [];
  const { a, b } = loopbackPair(); const sa = []; const sb = [];
  const caller = new VoiceCall({ signal: a, getStream: async () => stream(), onState: (s) => sa.push(s), RTC: FakeRTC });
  const callee = new VoiceCall({ signal: b, getStream: async () => stream(), onState: (s) => sb.push(s), RTC: FakeRTC });
  await callee.accept();
  await caller.start(); await wait();
  assert.equal(FakeRTC.all[0].currentRemoteDescription?.type, 'answer'); // 발신자는 answer 를 받음
  assert.equal(FakeRTC.all[1].currentRemoteDescription?.type, 'offer'); // 수신자는 offer 를 받음
  assert.ok(FakeRTC.all[0].added.length >= 1 && FakeRTC.all[1].added.length >= 1, '양쪽 ICE 후보 반영');
  FakeRTC.all.forEach((p) => p._connect());
  assert.equal(caller.state, 'connected'); assert.equal(callee.state, 'connected');
  caller.hangup(true); await wait();
  assert.equal(caller.state, 'ended'); assert.equal(callee.state, 'ended');
  assert.ok(FakeRTC.all.every((p) => p.closed));
});
test('수신자가 먼저 구독하지 않아도(offer 가 먼저 도착) 재생되어 연결된다', async () => {
  FakeRTC.all = [];
  const { a, b } = loopbackPair();
  const caller = new VoiceCall({ signal: a, getStream: async () => stream(), RTC: FakeRTC });
  await caller.start(); await wait(); // 아직 수신자 없음
  const callee = new VoiceCall({ signal: b, getStream: async () => stream(), RTC: FakeRTC });
  await callee.accept(); await wait(40);
  assert.equal(FakeRTC.all[1].currentRemoteDescription?.type, 'offer');
  assert.equal(FakeRTC.all[0].currentRemoteDescription?.type, 'answer');
});
test('마이크 거부 → failed 상태 + 예외 전파', async () => {
  const { a } = loopbackPair(); const st = [];
  const c = new VoiceCall({ signal: a, getStream: async () => { throw Object.assign(new Error('x'), { name: 'NotAllowedError' }); }, onState: (s) => st.push(s), RTC: FakeRTC });
  await assert.rejects(() => c.start(), /x/);
  assert.equal(c.state, 'failed');
});
test('통화 중 상대의 bye 를 받으면 종료(상대에게 다시 bye 를 보내지 않음)', async () => {
  FakeRTC.all = [];
  const { a, b } = loopbackPair(); const sent = [];
  const callee = new VoiceCall({ signal: { send: (m) => { sent.push(m.k); b.send(m); }, subscribe: b.subscribe }, getStream: async () => stream(), RTC: FakeRTC });
  await callee.accept(); a.send({ k: 'bye' }); await wait();
  assert.equal(callee.state, 'ended'); assert.ok(!sent.includes('bye'));
});
test('규칙: 통화 시그널링은 1:1 대화 참여자만, 수신 알림은 수신자만 읽음', () => {
  const R = JSON.parse(readFileSync(new URL('../../firebase/database.rules.json', import.meta.url), 'utf8')).rules;
  assert.match(R.calls.$chatId['.read'], /members'\)\.child\(auth\.uid\)\.val\(\) === true/);
  assert.match(R.calls.$chatId['.read'], /child\('g'\)\.val\(\) !== true/);
  assert.match(R.calls.$chatId.msg.$id['.validate'], /newData\.child\('u'\)\.val\(\) === auth\.uid/);
  assert.match(R.calls.$chatId.msg.$id.k['.validate'], /offer.*answer.*ice.*bye/);
  assert.match(R.callInbox.$to['.read'], /auth\.uid === \$to/);
  assert.match(R.callInbox.$to.$chatId['.write'], /blocks/); // 차단 관계에서는 전화를 걸 수 없음
});
