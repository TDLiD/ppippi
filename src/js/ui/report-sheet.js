// 신고 시트 (v5.6.0): 카테고리 선택 → (선택) 설명 → 접수. 접수만으로는 상대의 점수·계정에 아무 영향이 없고, 관리자가 검토·확정해야 조치된다.
import { h } from '../utils/dom.js';
import { t } from '../i18n/index.js';
import { actions } from '../core/actions.js';
import { openSheet } from './sheet.js';
import { REPORT_REASONS } from '../config/constants.js';

export function openReportSheet(uid, src = 'chat', { withContext = false } = {}) {
  openSheet({ title: t('report.title'), message: `${withContext ? `${t('report.ctxNote')} ` : ''}${t('report.reviewNote')}`,
    actions: REPORT_REASONS.map((r) => ({ label: t(`rr.${r}`), run: () => askDetail(uid, r, src) })) });
}
function askDetail(uid, why, src) {
  const text = h('textarea', { class: 'input', id: 'rp-desc', rows: 3, maxlength: 300, placeholder: t('report.descPh') });
  const dlg = openSheet({ title: t(`rr.${why}`), message: t('report.descMsg'), actions: [] });
  const box = dlg.querySelector('.sheet-actions'); box.before(text);
  box.prepend(h('button', { class: 'btn btn-primary btn-block', type: 'button', id: 'rp-send', text: t('report.send'), onclick: async () => { if (await actions.report(uid, why, src, text.value)) dlg.close(); } }));
}
