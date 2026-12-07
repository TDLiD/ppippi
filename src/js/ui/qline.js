// 질문 카드 한 줄 (v3.23.0): "💬 질문 — 답". 답은 사용자 입력이므로 .bio(번역 대상 아님)로 표시한다.
import { h } from '../utils/dom.js';
import { t } from '../i18n/index.js';
import { parseQ } from '../services/qcard.js';

/** q(저장 문자열) → 요소 | null. el 을 주면 그 요소의 내용을 채운다 */
export function qlineEl(q, el) {
  const p = parseQ(q);
  if (el) { el.hidden = !p; if (!p) { el.replaceChildren(); return el; } }
  if (!p) return null;
  const out = el || h('p', { class: 'qline small' });
  out.replaceChildren(`💬 ${t(`q.${p.id}`)} — `, h('span', { class: 'bio', text: p.a }));
  return out;
}
