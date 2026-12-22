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

/** v6.19.3: 확인 버튼 하나만 있는 안내 팝업(body 에 붙으므로 로그아웃·화면 전환 뒤에도 남는다) */
export function noticeSheet({ title, message, okLabel = t('common.confirm') }) {
  const dlg = h('dialog', { class: 'sheet' }, h('div', { class: 'sheet-body' },
    title && h('h3', { class: 'sheet-title', text: title }),
    message && h('p', { class: 'sheet-msg', text: message }),
    h('div', { class: 'sheet-actions' }, h('button', { class: 'btn btn-soft btn-block', type: 'button', text: okLabel, onclick: () => dlg.close() }))));
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg); dlg.showModal();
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

/** v6.13.4: 한 줄 글자 입력 시트. 확인하면 입력한 글자(빈 값 가능), 취소하면 null */
export function promptSheet({ title, message, value = '', placeholder = '', max = 20, confirmLabel = t('common.confirm'), type = 'text', autocomplete = 'off' }) {
  return new Promise((resolve) => {
    let done = false;
    const isPw = type === 'password'; // v6.19.0: 비밀번호 칸은 공백을 지우지 않고 그대로 돌려준다
    const val = () => (isPw ? input.value : input.value.trim()).slice(0, max);
    const input = h('input', { class: 'input', type, value, placeholder, maxlength: String(max), autocomplete, 'aria-label': title || '' });
    const finish = (v) => { if (done) return; done = true; resolve(v); dlg.close(); };
    const dlg = h('dialog', { class: 'sheet' },
      h('div', { class: 'sheet-body' },
        title && h('h3', { class: 'sheet-title', text: title }),
        message && h('p', { class: 'sheet-msg', text: message }),
        input,
        h('div', { class: 'sheet-actions' },
          h('button', { class: 'btn btn-primary btn-block', type: 'button', dataset: { act: 'prompt-ok' }, text: confirmLabel, onclick: () => finish(val()) }),
          h('button', { class: 'btn btn-plain btn-block', type: 'button', text: t('common.cancel'), onclick: () => finish(null) }))));
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); finish(val()); } });
    dlg.addEventListener('close', () => { if (!done) { done = true; resolve(null); } dlg.remove(); });
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    document.body.append(dlg); dlg.showModal(); input.focus(); if (!isPw) input.select();
  });
}
