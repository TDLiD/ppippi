// 삐삐 보내기 시트 + 삐삐 말풍선 (v6.10.0)
import { h } from '../../utils/dom.js';
import { t } from '../../i18n/index.js';
import { PAGER_CODES, PAGER_MAX, cleanDigits, meaningKey, spaced } from '../../services/pager.js';

/** 받은/보낸 삐삐 말풍선: 초록 액정에 숫자 + (알려진 코드면) 뜻 */
export function pagerBubble(digits) {
  const mk = meaningKey(digits);
  return h('div', { class: 'bubble pager-bubble', dataset: { kind: 'pager' }, role: 'img', 'aria-label': `${t('pager.title')} ${digits}${mk ? ` — ${t(mk)}` : ''}` },
    h('span', { class: 'pg-ico', 'aria-hidden': 'true', text: '📟' }),
    h('span', { class: 'pg-digits', 'aria-hidden': 'true', text: spaced(digits) }),
    mk && h('small', { class: 'pg-mean', text: t(mk) }));
}

/** 숫자를 입력하거나 추억의 코드를 눌러 보낸다. onSend(digits) */
export function openPagerSheet({ onSend }) {
  const input = h('input', { class: 'pg-input', id: 'pg-input', type: 'text', inputmode: 'numeric', pattern: '[0-9]*', maxlength: String(PAGER_MAX), autocomplete: 'off', placeholder: '7942', 'aria-label': t('pager.title') });
  const mean = h('p', { class: 'pg-mean-live muted small', 'aria-live': 'polite' });
  const send = h('button', { class: 'btn btn-primary btn-block', type: 'button', id: 'pg-send', text: t('pager.send'), disabled: true });
  const paint = () => {
    const d = cleanDigits(input.value);
    if (input.value !== d) input.value = d;
    const mk = meaningKey(d);
    mean.textContent = mk ? `“${t(mk)}”` : t('pager.hint', { n: PAGER_MAX });
    send.disabled = !d;
  };
  input.addEventListener('input', paint);
  const chips = h('div', { class: 'pg-codes' }, PAGER_CODES.map((c) => h('button', { class: 'chip', type: 'button', dataset: { code: c.n }, onclick: () => { input.value = c.n; paint(); }, text: `${c.n} · ${t(c.k)}` })));
  const dlg = h('dialog', { class: 'sheet pager-sheet' },
    h('div', { class: 'sheet-body' },
      h('h3', { class: 'sheet-title', tabindex: '-1', autofocus: '', text: `📟 ${t('pager.title')}` }), // showModal 이 첫 입력칸을 자동 포커스하면 iPhone 에서 키보드가 바로 올라와 시트가 흔들린다 → 제목에 포커스
      h('p', { class: 'sheet-msg', text: t('pager.sub') }),
      h('div', { class: 'pg-lcd' }, input),
      mean, chips,
      h('div', { class: 'sheet-actions' }, send, h('button', { class: 'btn btn-plain btn-block', type: 'button', text: t('common.cancel'), onclick: () => dlg.close() }))));
  send.addEventListener('click', () => { const d = cleanDigits(input.value); if (!d) return; dlg.close(); onSend(d); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); send.click(); } });
  dlg.addEventListener('close', () => dlg.remove());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  document.body.append(dlg); paint(); dlg.showModal();
  // v6.12.7: 터치 기기에서는 자동 포커스를 하지 않는다(키보드가 바로 올라오며 시트가 흔들리고 코드 목록이 가려짐). 숫자 칸을 누르면 그때 키보드가 열린다.
  try { if (!matchMedia('(pointer: coarse)').matches && !('ontouchstart' in window)) input.focus({ preventScroll: true }); } catch { /* 무시 */ }
  return dlg;
}
