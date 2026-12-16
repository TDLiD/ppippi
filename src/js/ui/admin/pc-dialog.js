// v6.12.4: 서버(Admin SDK)가 필요한 작업을 브라우저 모드에서 눌렀을 때 — 오류 문구 대신, 누른 버튼에 맞는 'PC PowerShell 명령'을 복사 가능한 창으로 보여 준다.
// 보안: 이 창은 문자열을 보여 줄 뿐 아무것도 실행·전송하지 않는다. 서비스 계정 키는 계속 이 PC 에만 있다. 명령에 들어가는 UID 는 형식을 검사한 값만 쓴다.
import { h, T, toast } from './ui.js';
export { pcSpec, UID_RE, envBlock } from './pc-spec.js';

export function openPcDialog(spec) {
  return new Promise((resolve) => {
    const prev = document.activeElement;
    const close = () => { dlg.remove(); document.removeEventListener('keydown', onKey, true); try { prev?.focus?.(); } catch { /* 무시 */ } resolve(); };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    const copyBtn = (text) => h('button', { type: 'button', class: 'ax-btn', text: T('common.copy'), onclick: async () => { try { await navigator.clipboard.writeText(text); toast(T('common.copied'), 'ok'); } catch { /* 선택해서 직접 복사 */ } } });
    const blocks = spec.blocks.map((b) => h('div', { class: 'ax-pc-block' },
      h('div', { class: 'ax-row between' }, h('strong', { text: T(b.step) }), copyBtn(b.cmd)),
      h('pre', { class: 'ax-code', tabindex: '0', text: b.cmd })));
    const dlg = h('div', { class: 'ax-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': T('pc.title') },
      h('div', { class: 'ax-modal-card ax-pc' },
        h('h3', { text: T('pc.title') }), h('p', { class: 'ax-muted', text: T('pc.intro') }),
        ...blocks,
        spec.note && h('p', { class: 'ax-muted', text: T(spec.note) }),
        spec.danger && h('p', { class: 'ax-pc-warn', role: 'note', text: T('pc.irrev') }),
        h('div', { class: 'ax-row end' }, h('button', { type: 'button', class: 'ax-btn primary', text: T('common.close'), onclick: close }))));
    document.addEventListener('keydown', onKey, true);
    document.body.append(dlg); dlg.querySelector('.ax-btn.primary')?.focus();
  });
}
