// 받은 안전 알림 카드 (v3.20.0): 친구가 보낸 약속 시작/도착/귀가/지연/SOS. 확인(✕)하면 사라진다.
import { h } from '../utils/dom.js';
import { store } from '../core/state.js';
import { actions } from '../core/actions.js';
import { t } from '../i18n/index.js';
import { avatarEl } from './avatar.js';
import { showLocalNotification } from '../services/install.js';

const ICON = { start: '🛡️', arrive: '📍', home: '🏠', late: '⚠️', sos: '🆘', fine: '😊' };
const clock = (ts) => { const d = new Date(ts); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
export const alertText = (a) => t(`sf.al.${a.k}`, { name: a.n || '', place: a.p || '', when: a.at ? clock(a.at) : '' });

export function initAlertsUi() {
  const host = h('div', { class: 'call-host alert-host', 'aria-live': 'assertive' });
  document.body.append(host);
  const shown = new Map(); let primed = false;
  const paint = () => {
    const list = store.get().alerts || [];
    const ids = new Set(list.map((a) => a.id));
    for (const [id, el] of shown) if (!ids.has(id)) { el.remove(); shown.delete(id); }
    for (const a of list) {
      if (shown.has(a.id)) continue;
      const hasLoc = Number.isFinite(a.a) && Number.isFinite(a.o);
      const el = h('div', { class: `call-card alert-card ${a.k}`, role: 'alert', dataset: { id: a.id, kind: a.k } },
        avatarEl(a.e, 'avatar sm', a.from),
        h('div', { class: 'call-main' }, h('strong', { class: 'person-name', text: `${ICON[a.k] || '🔔'} ${alertText(a)}` }), h('span', { class: 'muted small', text: clock(a.t) })),
        h('div', { class: 'call-actions' },
          hasLoc ? h('a', { class: 'btn btn-soft btn-sm', href: `https://www.google.com/maps?q=${a.a},${a.o}`, target: '_blank', rel: 'noopener noreferrer', text: t('sf.map') }) : '',
          h('button', { class: 'btn btn-primary btn-sm', type: 'button', dataset: { act: 'alert-ok' }, text: t('sf.ok'), onclick: () => actions.alertClear(a.id) })));
      shown.set(a.id, el); host.append(el);
      if (primed && document.hidden) showLocalNotification(`${ICON[a.k] || ''} ppippi`, alertText(a), `ppippi-al-${a.id}`, '#/safety');
      if (a.k === 'sos') navigator.vibrate?.([500, 200, 500, 200, 500]);
    }
  };
  const un = store.subscribe(['alerts'], paint);
  setTimeout(() => { primed = true; }, 3000);
  paint();
  return () => { un(); host.remove(); };
}
