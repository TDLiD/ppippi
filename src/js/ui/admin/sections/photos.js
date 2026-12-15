// 사진 검수(기존 v3.16 확장): 대기열 승인/거절·삭제, 처리 내역(이력), 반복 위반 표시. 이미지는 서버가 저장한 축소본(data URL)만 보여 준다.
import { h, T, btn, table, ago, short, badge, toast, errText, confirmDialog, loadInto, seg, fmtDate } from '../ui.js';

export function mount({ api }, el) {
  let status = 'pending'; const body = h('div'); const tabs = h('div');
  el.append(h('div', { class: 'ax-pagehead' }, h('h2', { text: T('nav.photos') })), tabs, body);
  async function decide(r, decision) { const ok = await confirmDialog({ title: T(`photo.${decision}`), body: r.name || short(r.uid, 10), reason: decision !== 'approve', danger: decision !== 'approve' }); if (!ok) return; try { const res = await api.call('photoAction', { uid: r.uid, decision, reason: ok.reason }); toast(res.repeatViolations ? T('photo.repeat') : T('common.done'), res.repeatViolations ? 'error' : 'ok'); load(); } catch (e) { toast(errText(e), 'error'); } }
  function load() {
    tabs.replaceChildren(seg([['pending', T('photo.pending')], ['history', T('photo.history')]], status, (k) => { status = k; load(); }));
    loadInto(body, () => api.call('listPhotos', { status }), (d, box) => {
      if (status === 'pending') {
        const cardOf = (r) => h('article', { class: 'ax-photo' }, h('div', { class: 'img' }, r.d ? h('img', { src: r.d, alt: r.name || '', loading: 'lazy' }) : h('span', { text: '🖼' })),
          h('div', { class: 'meta' }, h('b', { text: r.name || '—' }), h('small', { text: `${short(r.uid, 10)} · ${ago(r.t)}` }), r.prev && h('div', { class: 'ax-tags' }, badge(`${T('photo.prev')}: ${r.prev.s}`, r.prev.n >= 2 ? 'bad' : 'warn'))),
          h('div', { class: 'ax-row wrap' }, btn(T('photo.approve'), () => decide(r, 'approve'), 'primary'), btn(T('photo.reject'), () => decide(r, 'reject'), 'danger')));
        const grid = h('div', { class: 'ax-photos' }, d.rows.map(cardOf)); const more = h('div', { class: 'ax-row center' });
        const paintMore = (next) => more.replaceChildren(next ? btn(T('common.more'), async () => { try { const d2 = await api.call('listPhotos', { status, cursor: next }); grid.append(...d2.rows.map(cardOf)); paintMore(d2.next); } catch (e) { toast(errText(e), 'error'); } }) : []); // 20장 이후도 이어서 검수
        paintMore(d.next);
        box.append(d.rows.length ? h('div', null, grid, more) : h('div', { class: 'ax-empty' }, h('p', { text: T('photo.none') })));
      } else box.append(table([{ label: T('audit.time'), render: (r) => fmtDate(r.t) }, { label: 'UID', render: (r) => h('a', { href: `#/admin/members/${r.uid}`, text: short(r.uid, 10) }) }, { label: T('mem.status'), render: (r) => badge(r.s === 'ok' ? T('photo.approved') : T('photo.removed'), r.s === 'ok' ? 'ok' : 'bad') }, { label: T('photo.violations'), render: (r) => String(r.n ?? 0) }], d.rows, { empty: T('common.empty') }));
    });
  }
  load();
}
