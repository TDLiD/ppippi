import { t } from '../i18n/index.js';
// 바텀시트/확인 대화상자. 네이티브 <dialog> 사용 → 포커스 트랩/ESC/접근성 무료.
import { h } from '../utils/dom.js';

export function openSheet({ title, message, actions = [] }) {
  const dlg = h(
    'dialog',
    { class: 'sheet' },
    h(
      'div',
      { class: 'sheet-body' },
      title && h('h3', { class: 'sheet-title', text: title }),
      message && h('p', { class: 'sheet-msg', text: message }),
      h(
        'div',
        { class: 'sheet-actions' },
        actions.map((a) =>
          h('button', {
            class: `btn ${a.danger ? 'btn-danger' : 'btn-soft'} btn-block`,
            type: 'button',
            text: a.label,
            onclick: () => { dlg.close(); a.run?.(); },
          }),
        ),
        h('button', { class: 'btn btn-plain btn-block', type: 'button', text: t('common.cancel'), onclick: () => dlg.close() }),
      ),
    ),
  );
  dlg.addEventListener('close', () => dlg.remove());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }); // 배경 클릭 닫기
  document.body.append(dlg);
  dlg.showModal();
  return dlg;
}

export function confirmSheet({ title, message, confirmLabel = t('common.confirm'), danger = false }) {
  return new Promise((resolve) => {
    let done = false;
    const dlg = openSheet({
      title,
      message,
      actions: [{ label: confirmLabel, danger, run: () => { done = true; resolve(true); } }],
    });
    dlg.addEventListener('close', () => { if (!done) resolve(false); });
  });
}
