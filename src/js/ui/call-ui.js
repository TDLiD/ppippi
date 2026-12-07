// 음성 통화 UI (v3.18.0): 수신 전화 카드 + 진행 중 통화 바(어느 화면에서나 보임)
import { h, setText } from '../utils/dom.js';
import { store } from '../core/state.js';
import { actions } from '../core/actions.js';
import { t } from '../i18n/index.js';
import { avatarEl } from './avatar.js';

const mmss = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

export function initCallUi() {
  const host = h('div', { class: 'call-host', 'aria-live': 'assertive' });
  document.body.append(host);
  let timer = 0; let incSig = ''; let barSig = '';
  let incEl = null; let barEl = null; let statusEl = null; let muteBtn = null;

  function paintInc() {
    const inc = store.get().incomingCall;
    const sig = inc ? `${inc.chatId}` : '';
    if (sig === incSig) return;
    incSig = sig; incEl?.remove(); incEl = null;
    if (!inc) return;
    incEl = h('div', { class: 'call-card incoming', id: 'call-incoming', role: 'alertdialog', 'aria-label': t('call.incoming') },
      avatarEl(inc.e, 'avatar sm', inc.from),
      h('div', { class: 'call-main' }, h('strong', { class: 'person-name', text: inc.n || t('chat.default') }), h('span', { class: 'muted small', text: `📞 ${t('call.incoming')}` })),
      h('div', { class: 'call-actions' },
        h('button', { class: 'btn btn-primary btn-sm', type: 'button', dataset: { act: 'call-accept' }, text: t('call.accept'), onclick: () => actions.callAccept() }),
        h('button', { class: 'btn btn-danger btn-sm', type: 'button', dataset: { act: 'call-decline' }, text: t('call.decline'), onclick: () => actions.callDecline() })));
    host.prepend(incEl);
  }

  function statusText(c) {
    if (c.phase === 'connected') return `${t('call.connected')} ${mmss(Date.now() - c.startedAt)}`;
    if (c.phase === 'ringing') return t('call.ringing');
    if (c.phase === 'connecting') return t('call.connecting');
    if (c.phase === 'failed') return t('call.failed');
    return t('call.ended');
  }
  function paintBar() {
    const c = store.get().call;
    const sig = c ? `${c.chatId}|${c.peer.uid}` : '';
    if (sig !== barSig) {
      barSig = sig; barEl?.remove(); barEl = null; statusEl = null; muteBtn = null; clearInterval(timer);
      if (c) {
        statusEl = h('span', { class: 'muted small', id: 'call-status' });
        muteBtn = h('button', { class: 'icon-btn', type: 'button', id: 'call-mute', dataset: { act: 'call-mute' }, onclick: () => actions.callMute() });
        barEl = h('div', { class: 'call-card active', id: 'call-bar', role: 'status' },
          avatarEl(c.peer.e, 'avatar sm', c.peer.uid),
          h('div', { class: 'call-main' }, h('strong', { class: 'person-name', text: c.peer.n || t('chat.default') }), statusEl),
          h('div', { class: 'call-actions' }, muteBtn,
            h('button', { class: 'btn btn-danger btn-sm', type: 'button', id: 'call-hangup', dataset: { act: 'call-hangup' }, text: t('call.hangup'), onclick: () => actions.callHangup() })));
        host.append(barEl);
        timer = setInterval(() => { const cc = store.get().call; if (cc && statusEl) setText(statusEl, statusText(cc)); }, 1000);
      }
    }
    if (c && statusEl) { setText(statusEl, statusText(c)); barEl.dataset.phase = c.phase; setText(muteBtn, c.muted ? '🔇' : '🎙️'); muteBtn.setAttribute('aria-label', c.muted ? t('call.unmute') : t('call.mute')); muteBtn.setAttribute('aria-pressed', String(Boolean(c.muted))); }
  }

  const un = store.subscribe(['incomingCall'], paintInc);
  const un2 = store.subscribe(['call'], paintBar);
  paintInc(); paintBar();
  return () => { un(); un2(); clearInterval(timer); host.remove(); };
}
