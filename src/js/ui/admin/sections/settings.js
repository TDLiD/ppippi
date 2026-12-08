// 전역 설정(super 전용): 서버가 모든 값을 검증하고, 각 항목에 '어디서 실제로 적용되는지(scope)'를 함께 표시한다 — 적용되지 않는 설정을 적용되는 것처럼 보이지 않게.
import { h, T, btn, card, toast, errText, confirmDialog, loadInto } from '../ui.js';

const GROUPS = [['mem', ['public.reg', 'public.guest', 'private.phoneReq', 'public.friendReqDaily']], ['loc', ['public.loc', 'public.radiusDef', 'public.radiusMax', 'public.refreshSec', 'public.onlineTtl']],
  ['soc', ['public.events', 'public.waveCd', 'public.groupMax']], ['safe', ['private.reportReview', 'private.reportSuspend']], ['app', ['public.maint', 'public.maintMsg', 'public.banner.on', 'public.banner.text', 'public.banner.lvl', 'public.minV']]];
const getp = (o, p) => p.split('.').reduce((a, k) => a?.[k], o);

export function mount({ api }, el) {
  const body = h('div'); el.append(h('div', { class: 'ax-pagehead' }, h('h2', { text: T('nav.settings') })), h('p', { class: 'ax-muted', text: T('set.note') }), body);
  const load = () => loadInto(body, () => api.call('getSettings', {}), ({ settings, schema }, box) => {
    const inputs = {};
    const field = (k) => {
      const sc = schema[k]; const v = getp(settings, k); let inp;
      if (sc.t === 'bool') inp = h('input', { type: 'checkbox', checked: !!v, class: 'ax-switch', 'aria-label': T(`set.${k}`) });
      else if (sc.t === 'num') inp = h('input', { type: 'number', class: 'ax-input', value: v, min: sc.min, max: sc.max, step: 1, 'aria-label': T(`set.${k}`) });
      else if (sc.t === 'enum') inp = h('select', { class: 'ax-input', 'aria-label': T(`set.${k}`) }, sc.v.map((o) => h('option', { value: o, selected: o === v, text: o })));
      else inp = h('input', { class: 'ax-input', value: v ?? '', maxlength: 140, 'aria-label': T(`set.${k}`) });
      inputs[k] = { inp, sc, v };
      return h('label', { class: `ax-set ${sc.t}` }, h('span', { class: 'lb' }, h('b', { text: T(`set.${k}`) }), h('small', { class: `ax-scope ${sc.scope}`, text: T(`scope.${sc.scope}`) }), sc.critical && h('small', { class: 'ax-crit', text: T('set.critical') })), inp);
    };
    const read = (k) => { const { inp, sc } = inputs[k]; return sc.t === 'bool' ? inp.checked : sc.t === 'num' ? Number(inp.value) : inp.value.trim(); };
    box.append(...GROUPS.map(([g, keys]) => card(T(`set.g.${g}`), h('div', { class: 'ax-setlist' }, keys.map(field)))),
      h('div', { class: 'ax-row end sticky' }, btn(T('common.save'), async () => {
        const patch = {}; for (const k of Object.keys(inputs)) { const nv = read(k); if (nv !== (inputs[k].v ?? (inputs[k].sc.t === 'bool' ? false : ''))) patch[k] = nv; }
        if (!Object.keys(patch).length) { toast(T('mem.nochange')); return; }
        const crit = Object.keys(patch).some((k) => schema[k].critical);
        const ok = await confirmDialog({ title: T('set.saveTitle'), body: Object.entries(patch).map(([k, v]) => `${T(`set.${k}`)} → ${v}`).join('\n'), reason: true, danger: crit, confirmText: crit ? 'CONFIRM' : undefined }); if (!ok) return;
        try { await api.call('setSettings', { patch, reason: ok.reason, confirm: true }); toast(T('common.saved'), 'ok'); if (body.isConnected) load(); } catch (e) { toast(errText(e), 'error'); }
      }, 'primary')));
  });
  load();
}
