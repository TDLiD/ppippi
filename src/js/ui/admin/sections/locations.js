// 위치 관리: 개인정보 보호를 위해 정확한 좌표 대신 약 1km 격자(geohash 6자리)만 다룬다. 모든 조치는 감사 로그에 기록된다.
import { simCountries, simInfo, setSim, clearSim } from '../../../services/locsim.js';
import { h, T, btn, table, ago, short, badge, toast, errText, confirmDialog, card, loadInto, sel } from '../ui.js';

export function mount({ api, go }, el) {
  let cc = ''; const body = h('div');
  const ko = (() => { try { return new Intl.DisplayNames(['ko'], { type: 'region' }); } catch { return null; } })();
  const nm = (c) => `${ko?.of(c) || c} (${c})`;
  const simBox = h('div'); let pick = simInfo()?.cc || 'KR';
  const paintSim = () => { const cur = simInfo(); simBox.replaceChildren(card(T('loc.sim.title'), h('p', { class: 'ax-muted', text: T('loc.sim.note') }),
    h('div', { class: 'ax-simbar' }, sel(simCountries().sort((a, b) => nm(a).localeCompare(nm(b), 'ko')).map((c) => [c, nm(c)]), pick, (v) => { pick = v; }, T('loc.sim.pick')),
      btn(T('loc.sim.apply'), () => { const r = setSim(pick); toast(T('loc.sim.done', { n: r ? nm(r.cc) : pick }), 'ok'); paintSim(); }), btn(T('loc.sim.clear'), () => { clearSim(); toast(T('loc.sim.cleared'), 'ok'); paintSim(); }, cur ? '' : 'ghost'), h('span', { class: 'sp' }),
      cur ? badge(T('loc.sim.now', { n: nm(cur.cc) }), 'warn') : badge(T('loc.sim.none'), ''))));
  };
  paintSim();
  el.append(h('div', { class: 'ax-pagehead' }, h('h2', { text: T('nav.locations') })), simBox, h('p', { class: 'ax-muted', text: T('loc.privacy') }), body);
  const load = () => loadInto(body, () => api.call('listLocations', { cc }), (d, box) => {
    box.append(
      h('div', { class: 'ax-grid stats' }, h('div', { class: 'ax-stat static' }, h('span', { class: 'l', text: T('loc.sharing') }), h('strong', { text: String(d.rows.length) })), h('div', { class: 'ax-stat static' }, h('span', { class: 'l', text: T('loc.stale') }), h('strong', { text: String(d.stale) })), h('div', { class: 'ax-stat static' }, h('span', { class: 'l', text: T('loc.future') }), h('strong', { text: String(d.future) })), h('div', { class: 'ax-stat static' }, h('span', { class: 'l', text: T('loc.clusters') }), h('strong', { text: String(d.clusters.length) }))),
      h('div', { class: 'ax-toolbar' }, sel([['', T('mem.f.all')], ...(d.ccs || []).map((c) => [c, c])], cc, (v) => { cc = v; load(); }, T('mem.cc')), h('span', { class: 'sp' }),
        btn(T('loc.purge'), async () => { const ok = await confirmDialog({ title: T('loc.purge'), body: T('loc.purgeNote'), reason: true, danger: true }); if (!ok) return; try { const r = await api.call('locationAction', { action: 'purgeStale', minutes: 30, reason: ok.reason }); toast(T('loc.purged', { n: r.removed }), 'ok'); load(); } catch (e) { toast(errText(e), 'error'); } }, 'danger')),
      d.clusters.length ? card(T('loc.abnormal'), h('p', { class: 'ax-muted', text: T('loc.abnormalNote') }), h('div', { class: 'ax-tags' }, d.clusters.map((c) => badge(`${c.g} × ${c.n}`, 'warn')))) : null,
      table([{ label: T('mem.name'), render: (r) => h('span', { class: 'ax-who' }, h('b', { text: r.n || '—' }), h('small', { text: short(r.uid, 10) })) }, { label: T('mem.cc'), render: (r) => r.cc || '—' }, { label: T('loc.cell'), render: (r) => h('code', { text: r.g }) },
        { label: T('mem.last'), render: (r) => ago(r.t) }, { label: T('mem.status'), render: (r) => h('span', { class: 'ax-tags' }, r.online ? badge(T('common.onlineNow'), 'ok') : badge(T('loc.stale'), ''), r.cluster && badge(T('loc.cluster'), 'warn')) },
        { label: '', render: (r) => btn(T('loc.hide'), async () => { const ok = await confirmDialog({ title: T('loc.hide'), body: r.n, reason: true, danger: true }); if (!ok) return; try { await api.call('locationAction', { action: 'hideUser', uid: r.uid, reason: ok.reason }); toast(T('common.done'), 'ok'); load(); } catch (e) { toast(errText(e), 'error'); } }) }], d.rows, { empty: T('common.empty'), onRow: (r) => go(`members/${r.uid}`) }));
  });
  load();
}
