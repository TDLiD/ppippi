// 뉴스 상태: 메인 앱 뉴스(newsCache)가 제때 갱신되는지 한눈에 본다. 국가별 마지막 갱신·건수와 갱신 작업(GitHub Actions)의 마지막 실행/실패 사유.
// 키·기사 본문은 다루지 않는다. 오래 갱신이 없으면 '정체' 로 표시해 사용자가 알기 전에 먼저 알 수 있게 한다.
import { h, T, btn, card, badge, table, ago, fmtDate, loadInto } from '../ui.js';

const STALE_H = 3; // 3시간 넘게 갱신이 없으면 정체(작업은 20분 간격)

export function mount({ api }, el) {
  const body = h('div'); el.append(h('div', { class: 'ax-pagehead' }, h('h2', { text: T('nav.news') }), h('span', { class: 'sp' }), btn(T('common.refresh'), () => load())), h('p', { class: 'ax-muted', text: T('news.note') }), body);
  const kv = (rows) => h('dl', { class: 'ax-kv' }, rows.map(([k, v]) => [h('dt', { text: k }), h('dd', null, v)]));
  const load = () => loadInto(body, () => api.call('newsStatus', {}), (d, box) => {
    const ageH = d.newest ? (Date.now() - d.newest) / 3600000 : null;
    const state = ageH == null ? badge(T('news.never'), 'bad') : ageH > STALE_H ? badge(T('news.stale', { h: Math.floor(ageH) }), 'bad') : badge(T('news.fresh'), 'ok');
    const job = d.job ? kv([[T('sys.lastRun'), `${ago(d.job.t)} (${fmtDate(d.job.t)})`], [T('sys.status'), d.job.ok === false ? badge(d.job.err || 'FAIL', 'bad') : badge('OK', 'ok')]]) : h('p', { class: 'ax-muted', text: T('news.noJob') });
    box.append(h('div', { class: 'ax-grid two' }, card(T('news.overall'), kv([[T('sys.status'), state], [T('news.newest'), d.newest ? `${ago(d.newest)} (${fmtDate(d.newest)})` : '—']])), card(T('news.job'), job)),
      card(T('news.byCountry'), table([{ label: T('mem.cc'), render: (r) => h('b', { text: r.cc }) }, { label: T('news.updated'), render: (r) => (r.t ? ago(r.t) : '—') }, { label: T('news.count'), render: (r) => String(r.n) }, { label: T('news.local'), render: (r) => `${r.nl}${r.lt ? ` · ${ago(r.lt)}` : ''}` },
        { label: T('sys.status'), render: (r) => { const a = Math.max(r.t, r.lt); return !a || (Date.now() - a) / 3600000 > STALE_H ? badge(T('news.staleShort'), 'bad') : badge('OK', 'ok'); } }], d.rows, { empty: T('news.empty') })),
      d.snapshot && card(T('news.snapshot'), kv([[T('sys.lastRun'), ago(d.snapshot.t)], [T('sys.status'), d.snapshot.ok === false ? badge(d.snapshot.err || 'FAIL', 'bad') : badge('OK', 'ok')]])));
  });
  load();
}
