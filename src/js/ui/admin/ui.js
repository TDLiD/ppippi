// 관리자 센터 공용 UI 도구. 사용자 입력은 항상 textContent 로만 들어간다(utils/dom.js h).
import { h } from '../../utils/dom.js';
import { T, curLang } from './strings.js';

export { h, T };
export const num = (n) => (n == null || Number.isNaN(n) ? '—' : Number(n).toLocaleString(curLang()));
export const pct = (x) => (x == null || Number.isNaN(x) ? '—' : `${(x * 100).toFixed(1)}%`);
export const fmtDate = (ms) => (ms ? new Date(ms).toLocaleString(curLang(), { dateStyle: 'medium', timeStyle: 'short' }) : '—');
export const fmtDay = (ms) => (ms ? new Date(ms).toISOString().slice(0, 10) : '—');
export function ago(ms) {
  if (!ms) return '—';
  const d = Date.now() - ms; if (d < 0) return fmtDate(ms);
  const m = Math.floor(d / 60000); if (m < 1) return T('time.now'); if (m < 60) return T('time.m', { n: m });
  const hr = Math.floor(m / 60); if (hr < 48) return T('time.h', { n: hr }); return T('time.d', { n: Math.floor(hr / 24) });
}
export const short = (s, n = 8) => String(s ?? '').slice(0, n);

// ───── 토스트 ─────
let toastBox;
export function toast(msg, kind = 'info') {
  toastBox ||= document.body.appendChild(h('div', { class: 'ax-toasts', role: 'status', 'aria-live': 'polite' }));
  const el = h('div', { class: `ax-toast ${kind}`, text: msg }); toastBox.append(el);
  setTimeout(() => el.remove(), kind === 'error' ? 6000 : 3200);
}
// 서버 오류 코드 → 현재 언어의 사람이 읽을 문구(원문 코드는 보조로 함께 표시)
export function errText(e) {
  const code = String(e?.message || e?.code || '');
  const base = code.split(':')[0];
  const key = `err.${base}`; const msg = T(key);
  return msg === key ? `${T('err.generic')} (${base || e?.code || '?'})` : msg;
}

// ───── 상태 표시 ─────
export const skeleton = (rows = 5) => h('div', { class: 'ax-skel', 'aria-busy': 'true', 'aria-label': T('common.loading') }, Array.from({ length: rows }, () => h('div', { class: 'ax-skel-row' })));
export const empty = (msg, icon = '∅') => h('div', { class: 'ax-empty' }, h('div', { class: 'ax-empty-i', text: icon }), h('p', { text: msg || T('common.empty') }));
export function errorBox(e, retry) {
  return h('div', { class: 'ax-error', role: 'alert' }, h('strong', { text: T('common.error') }), h('p', { text: errText(e) }), retry && h('button', { class: 'ax-btn', type: 'button', onclick: retry, text: T('common.retry') }));
}
export const badge = (text, kind = '') => h('span', { class: `ax-badge ${kind}`, text });
export const modBadge = (state) => badge(T(`mod.${state || 'active'}`), { active: 'ok', review: 'warn', restricted: 'warn', suspended: 'bad', banned: 'bad' }[state || 'active']);

// DOM 의 append 는 false/null/undefined 를 글자('false' 등)로 화면에 넣는다. `조건 && 요소` 를 그대로 넘겨도 안전하도록 걸러 내는 append 로 바꾼다.
export const safeAppend = (el) => { const raw = Element.prototype.append; el.append = (...kids) => raw.apply(el, kids.filter((k) => k !== false && k != null)); return el; };

// ───── 비동기 영역: 로딩 → 결과/오류 ─────
export async function loadInto(box, fn, render) {
  safeAppend(box);
  box.replaceChildren(skeleton());
  try { const d = await fn(); if (!box.isConnected) return; box.replaceChildren(); render(d, box); }
  catch (e) { if (!box.isConnected) return; box.replaceChildren(errorBox(e, () => loadInto(box, fn, render))); }
}

// ───── 표 ─────
export function table(cols, rows, { onRow, empty: emptyMsg, caption } = {}) {
  if (!rows.length) return empty(emptyMsg);
  const head = h('tr', null, cols.map((c) => h('th', { scope: 'col', class: c.cls || '', text: c.label })));
  const body = rows.map((r) => {
    const tr = h('tr', { class: onRow ? 'clickable' : '', tabindex: onRow ? '0' : null, onclick: onRow ? (e) => { if (!e.target.closest('button,a,input,select')) onRow(r); } : null,
      onkeydown: onRow ? (e) => { if (e.key === 'Enter' && !e.target.closest('button,a,input,select')) onRow(r); } : null },
    cols.map((c) => h('td', { class: c.cls || '', 'data-label': c.label }, c.render ? c.render(r) : String(r[c.k] ?? '—'))));
    return tr;
  });
  return h('div', { class: 'ax-tablewrap' }, h('table', { class: 'ax-table' }, caption && h('caption', { class: 'sr', text: caption }), h('thead', null, head), h('tbody', null, body)));
}
export const card = (title, ...kids) => h('section', { class: 'ax-card' }, title && h('h3', { text: title }), kids);
export const btn = (text, onclick, cls = '') => h('button', { type: 'button', class: `ax-btn ${cls}`, onclick, text });
// 서버(Admin SDK)가 있어야 하는 기능의 버튼: 브라우저 직접 모드에서는 눌러서 실패하게 두지 않고 비활성 + 이유(툴팁)를 보여 준다
export const serverBtn = (api, text, onclick, cls = '', pc = null) => (api?.transport === 'browser' && pc ? h('button', { type: 'button', class: `ax-btn ${cls}`, title: T('pc.hint'), text, onclick: async () => { const m = await import('./pc-dialog.js'); m.openPcDialog(m.pcSpec(pc.action, pc.data)); } }) : api?.transport === 'browser' ? h('button', { type: 'button', class: `ax-btn ${cls}`, disabled: true, title: T('adm.serverOnly'), 'aria-label': `${text} — ${T('adm.serverOnly')}`, text }) : btn(text, onclick, cls));

// ───── 확인 대화상자(모든 파괴적 작업 공통) ─────
//  opts: {title, body, danger, confirmText(사용자가 그대로 입력해야 함), reason(필수 사유 입력), okLabel}
export function confirmDialog(opts) {
  return new Promise((resolve) => {
    const prev = document.activeElement;
    const reason = opts.reason ? h('textarea', { class: 'ax-input', rows: 2, maxlength: 200, placeholder: T('confirm.reason'), 'aria-label': T('confirm.reason') }) : null;
    const typed = opts.confirmText ? h('input', { class: 'ax-input', autocomplete: 'off', placeholder: opts.confirmText, 'aria-label': T('confirm.type', { v: opts.confirmText }) }) : null;
    const quick = reason ? h('div', { class: 'ax-chips', role: 'group', 'aria-label': T('confirm.quick') }, [1, 2, 3, 4, 5, 6].map((i) => h('button', { type: 'button', class: 'ax-chip', text: T(`reason.q${i}`), onclick: () => { reason.value = T(`reason.q${i}`); sync(); reason.focus(); } }))) : null; // 자주 쓰는 사유 한 번에 입력
    const ok = h('button', { type: 'button', class: `ax-btn ${opts.danger ? 'danger' : 'primary'}`, text: opts.okLabel || T('common.confirm'), disabled: true });
    const sync = () => { ok.disabled = !((!typed || typed.value === opts.confirmText) && (!reason || reason.value.trim().length >= 3)); };
    reason?.addEventListener('input', sync); typed?.addEventListener('input', sync);
    if (!reason && !typed) ok.disabled = false;
    const done = (v) => { dlg.remove(); prev?.focus?.(); resolve(v); };
    const cancel = h('button', { type: 'button', class: 'ax-btn', text: T('common.cancel'), onclick: () => done(null) });
    ok.addEventListener('click', () => done({ reason: reason?.value.trim() || '' }));
    const dlg = h('div', { class: 'ax-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': opts.title, onkeydown: (e) => { if (e.key === 'Escape') done(null); } },
      h('div', { class: 'ax-modal-card' }, h('h3', { text: opts.title }), opts.body && h('p', { class: 'ax-muted', text: opts.body }),
        typed && h('label', { class: 'ax-label' }, T('confirm.type', { v: opts.confirmText }), typed), reason && h('label', { class: 'ax-label' }, T('confirm.reasonLabel'), reason), quick,
        h('div', { class: 'ax-row end' }, cancel, ok)));
    document.body.append(dlg); (typed || reason || ok).focus();
  });
}
// 정보 대화상자(임시 비밀번호/재설정 링크처럼 한 번만 보여 주는 값)
export function secretDialog(title, note, value) {
  return new Promise((resolve) => {
    const inp = h('input', { class: 'ax-input mono', readonly: true, value, 'aria-label': title });
    const dlg = h('div', { class: 'ax-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('div', { class: 'ax-modal-card' }, h('h3', { text: title }), h('p', { class: 'ax-muted', text: note }), inp,
        h('div', { class: 'ax-row end' }, btn(T('common.copy'), async () => { try { await navigator.clipboard.writeText(value); toast(T('common.copied'), 'ok'); } catch { inp.select(); } }),
          btn(T('common.close'), () => { dlg.remove(); resolve(); }, 'primary'))));
    document.body.append(dlg); inp.select();
  });
}

// ───── CSV 내보내기(엑셀 수식 주입 방지: = + - @ 로 시작하는 셀 앞에 ' 추가) ─────
export function downloadCsv(name, cols, rows) {
  const esc = (v) => { let s = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
  const csv = `﻿${[cols.map((c) => esc(c.label)).join(','), ...rows.map((r) => cols.map((c) => esc(c.csv ? c.csv(r) : r[c.k])).join(','))].join('\r\n')}`;
  const a = h('a', { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export const debounce = (fn, ms = 300) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
export const seg = (opts, cur, on) => h('div', { class: 'ax-seg', role: 'tablist' }, opts.map(([k, label]) => h('button', { type: 'button', role: 'tab', class: k === cur ? 'on' : '', 'aria-selected': String(k === cur), onclick: () => on(k), text: label })));
export const sel = (opts, cur, on, label) => h('select', { class: 'ax-input', 'aria-label': label, onchange: (e) => on(e.target.value) }, opts.map(([k, l]) => h('option', { value: k, selected: k === cur, text: l })));
