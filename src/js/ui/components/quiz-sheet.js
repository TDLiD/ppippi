// 취향 퀴즈 시트 (v5.3.0): 5문항 → 찾는 친구 유형·시간대(m). 결과는 확인 후에만 저장하고, 프로필에서 언제든 고칠 수 있다.
import { h } from '../../utils/dom.js';
import { t } from '../../i18n/index.js';
import { QUIZ, quizResult, quizComplete } from '../../services/quiz.js';
import { GOALS, TIMES } from '../../services/plan.js';

const ICON = Object.fromEntries([...GOALS, ...TIMES].map((x) => [x.id, x.icon]));
/** onApply(m) → Promise<boolean>. 반환: 시트 DOM(테스트용) */
export function openQuiz({ onApply }) {
  const ans = {}; let step = 0;
  const body = h('div', { class: 'sheet-body quiz' });
  const dlg = h('dialog', { class: 'sheet', id: 'quiz-sheet', 'aria-label': t('quiz.title') }, body);
  const close = () => dlg.close();
  function paint() {
    const done = step >= QUIZ.length;
    if (!done) {
      const q = QUIZ[step];
      body.replaceChildren(
        h('h3', { class: 'sheet-title', text: `🧩 ${t('quiz.title')}` }),
        h('p', { class: 'muted small', text: t('quiz.step', { i: step + 1, n: QUIZ.length }) }),
        h('p', { class: 'quiz-q', id: 'quiz-q', text: t(`quiz.${q.id}.q`) }),
        h('div', { class: 'quiz-opts', role: 'radiogroup', 'aria-labelledby': 'quiz-q' }, q.opts.map((o) => h('button', {
          class: 'quiz-opt', type: 'button', role: 'radio', 'aria-checked': String(ans[q.id] === o.id), dataset: { q: q.id, o: o.id }, text: t(`quiz.${q.id}.${o.id}`),
          onclick: () => { ans[q.id] = o.id; if (step < QUIZ.length - 1) { step += 1; } else { step = QUIZ.length; } paint(); },
        }))),
        h('div', { class: 'sheet-actions' },
          step > 0 ? h('button', { class: 'btn btn-plain btn-block', type: 'button', dataset: { act: 'quiz-back' }, text: t('quiz.back'), onclick: () => { step -= 1; paint(); } }) : '',
          h('button', { class: 'btn btn-plain btn-block', type: 'button', text: t('quiz.skip'), onclick: close })));
    } else {
      const r = quizResult(ans);
      body.replaceChildren(
        h('h3', { class: 'sheet-title', text: `🧩 ${t('quiz.result')}` }),
        h('div', { class: 'chips', id: 'quiz-result' }, [...r.goals.map((g) => h('span', { class: 'chip', text: `${ICON[g] || ''} ${t(`goal.${g}`)}` })), ...r.times.map((x) => h('span', { class: 'chip', text: `${ICON[x] || ''} ${t(`time.${x}`)}` }))]),
        h('p', { class: 'muted small', text: t('quiz.desc') }),
        h('div', { class: 'sheet-actions' },
          h('button', { class: 'btn btn-primary btn-block', type: 'button', id: 'quiz-apply', disabled: !quizComplete(ans) || !r.m, text: t('quiz.done'), onclick: async () => { if (await onApply(r.m)) close(); } }),
          h('button', { class: 'btn btn-plain btn-block', type: 'button', dataset: { act: 'quiz-back' }, text: t('quiz.back'), onclick: () => { step = QUIZ.length - 1; paint(); } })));
    }
  }
  dlg.addEventListener('close', () => dlg.remove());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
  paint(); document.body.append(dlg); dlg.showModal();
  return dlg;
}
