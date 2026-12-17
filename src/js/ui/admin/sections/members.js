// 회원 관리: 서버 페이지네이션·검색·필터·정렬 목록, 상세, 수정(허용 필드), 생성, 완전 삭제, 제재. 모든 쓰기는 서버(adminApi)가 권한·검증·감사를 처리한다.
import { T as T0, curLang } from '../strings.js';
import { avatarEl, primePhoto, isPhotoCode } from '../../avatar.js';
import { trustPanel } from './trust-panel.js';
import { attendPanel } from './attend-panel.js';
import { RANKS, rankOf } from '../../../services/attendance.js';
import { rankIconEl } from '../../components/crown.js';
import { t as tApp } from '../../../i18n/index.js';
import { h, card, btn, serverBtn, table, num, ago, fmtDate, short, loadInto, modBadge, badge, toast, errText, confirmDialog, secretDialog, debounce, sel, downloadCsv, empty } from '../ui.js';

// 윈도우 등 국기 이모지를 못 그리는 환경에서는 국기가 'ID' 같은 글자로 보여 국가 코드와 겹친다 → 캔버스로 지원 여부를 한 번 확인하고, 미지원이면 국기를 생략한다
const flagOK = (() => { try { const c = document.createElement('canvas'); c.width = 40; c.height = 20; const x = c.getContext('2d', { willReadFrequently: true }); x.font = '16px sans-serif'; x.textBaseline = 'top'; x.fillText('\u{1F1FA}\u{1F1F8}', 0, 0); const d = x.getImageData(0, 0, 40, 20).data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0 && (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2])) > 40) return true; return false; } catch { return false; } })();
const flagOf = (cc) => (flagOK && /^[A-Z]{2}$/.test(cc || '') ? String.fromCodePoint(...[...cc].map((c) => 0x1F1A5 + c.charCodeAt(0))) : '');
/** 회원이 마지막으로 저장한 프로필 이미지(사진·인물·3D 아바타·이모지)를 그대로 보여 준다. 이미지가 없으면 이름 첫 글자. */
function memAvatar(p, uid, photoD) {
  const code = p?.e;
  if (!code) return h('div', { class: 'ax-avatar big', text: (p?.n || '?')[0] });
  if (isPhotoCode(code) && photoD) primePhoto(uid, code, photoD);
  const el = avatarEl(code, 'ax-avatar big', uid); el.removeAttribute('aria-hidden'); el.setAttribute('role', 'img'); el.setAttribute('aria-label', p?.n || '');
  return el;
}
const FILTERS = ['all', 'member', 'guest', 'online', 'new', 'active', 'inactive', 'unverified', 'phone', 'review', 'suspended'];
const FB = { // strings.js 에 키가 없을 때(예전 파일이 캐시된 경우)만 쓰는 대체 문구
  ko: { 'mem.f.member': '정식 가입 회원', 'mem.registered': '정식', 'mem.ip': '최근 접속 IP(국가)', 'mem.ipGroup': '동일 IP {n}명', 'mem.noProfile': '프로필 미완성', 'mem.ipFail': '조회 실패', 'role.admin': '관리자' },
  en: { 'mem.f.member': 'Registered members', 'mem.registered': 'Registered', 'mem.ip': 'Last IP (country)', 'mem.ipGroup': 'Same IP ×{n}', 'mem.noProfile': 'Profile incomplete', 'mem.ipFail': 'Lookup failed', 'role.admin': 'Admin' },
};
const T = (key, vars) => {
  const v = T0(key, vars); if (v !== key) return v;
  let f = (FB[curLang() === 'ko' ? 'ko' : 'en'][key]) ?? key; if (vars) for (const [k, x] of Object.entries(vars)) f = f.replaceAll(`{${k}}`, String(x)); return f;
};
/** 회원 목록의 계급: 누적 출석일수(ad)로 계산한 계급과 관리자가 올려 준 최소 계급(al) 중 높은 쪽. 게스트는 출석 체크를 할 수 없으니 표시하지 않는다. */
const rankLv = (r) => Math.max(rankOf(Number(r.ad) || 0).lv, Math.min(RANKS.length - 1, Number(r.al) || 0));
const rankName = (lv) => tApp(`att.rank.${RANKS[lv].id}`);
const SORTS = ['reg', 'name', 'country', 'activity'];

export function mount(ctx, el, { sub, query }) {
  if (sub === 'new') return create(ctx, el);
  if (sub) return detail(ctx, el, sub);
  return list(ctx, el, query);
}

function list({ api, go, role }, el, query) {
  const st = { q: query.q || '', filter: query.filter || 'all', sort: 'reg', rows: [], next: null };
  const body = h('div'); const more = h('div', { class: 'ax-row center' });
  const qi = h('input', { class: 'ax-input', type: 'search', value: st.q, placeholder: T('mem.search'), 'aria-label': T('mem.search'), maxlength: 60, oninput: debounce(() => { st.q = qi.value.trim(); reload(); }, 350) });
  const ccSel = h('select', { class: 'ax-input', 'aria-label': T('mem.byCountry'), onchange: (e) => { qi.value = e.target.value; st.q = e.target.value; reload(); } }, h('option', { value: '', text: T('mem.byCountry') })); // 국가별 보기: 실제 가입자가 있는 국가만(캐시된 집계에서)
  api.call('dashboard', { lite: true }).then((d) => { for (const [c, n] of Object.entries(d.summary?.countries || {}).sort((a, b) => b[1] - a[1])) ccSel.append(h('option', { value: c, text: `${c} (${n})` })); }).catch(() => {});
  const bar = h('div', { class: 'ax-toolbar' }, qi, sel(FILTERS.map((f) => [f, T(`mem.f.${f}`)]), st.filter, (v) => { st.filter = v; reload(); }, T('mem.filter')), sel(SORTS.map((f) => [f, T(`mem.s.${f}`)]), st.sort, (v) => { st.sort = v; reload(); }, T('mem.sort')), ccSel,
    h('span', { class: 'sp' }), btn(T('common.csv'), () => downloadCsv('members.csv', cols, st.rows)), role !== 'moderator' && btn(`＋ ${T('mem.create')}`, () => go('members/new'), 'primary')); // v6.13.6: 서버 없이도 생성 가능(브라우저 직접 모드)
  el.append(h('div', { class: 'ax-pagehead' }, h('h2', { text: T('nav.members') })), bar, body, more);
  const cols = [
    { k: 'n', label: T('mem.name'), render: (r) => h('span', { class: 'ax-who' }, h('b', { text: r.n || '—' }), h('small', { text: short(r.uid, 10) }), r.np && badge(T('mem.noProfile'), 'warn'), r.ipGroup > 1 && badge(T('mem.ipGroup', { n: r.ipGroup }), 'warn')), csv: (r) => r.n },
    { k: 'rank', label: T('mem.attRank'), render: (r) => { if (r.guest) return h('span', { class: 'ax-muted', text: '—' }); const lv = rankLv(r); return h('span', { class: 'ax-rank' }, rankIconEl(lv, { size: 26, title: rankName(lv) }), h('span', { class: 'ax-who' }, h('b', { text: rankName(lv) }), h('small', { text: `${T('mem.attTotal', { n: Number(r.ad) || 0 })}` }))); }, csv: (r) => (r.guest ? '' : rankName(rankLv(r))) },
    { k: 'u', label: 'ID', render: (r) => r.loginId || '—', csv: (r) => r.loginId || '' }, { k: 'email', label: T('mem.email'), render: (r) => r.email || (role === 'moderator' ? '🔒' : '—') },
    { k: 'cc', label: T('mem.cc'), render: (r) => r.cc || '—' },
    { k: 'c', label: T('mem.joined'), render: (r) => fmtDate(r.c), csv: (r) => (r.c ? new Date(r.c).toISOString() : '') },
    { k: 'lastActive', label: T('mem.last'), render: (r) => (r.online ? badge(T('common.onlineNow'), 'ok') : ago(r.lastActive)), csv: (r) => (r.lastActive ? new Date(r.lastActive).toISOString() : '') },
    { k: 'mod', label: T('mem.status'), render: (r) => h('span', { class: 'ax-tags' }, modBadge(r.mod), r.disabled && badge(T('mem.disabled'), 'bad'), (r.isAdmin ? badge(T('role.admin'), 'ok') : r.guest ? badge(T('mem.guest'), '') : badge(T('mem.registered'), 'ok')), r.pv && badge('📱', '')), csv: (r) => r.mod },
    { k: 'ip', label: T('mem.ip'), render: (r) => (r.ipCc === 'ZZ' ? h('span', { class: 'ax-ip', title: r.ipT ? fmtDate(r.ipT) : '' }, `⚠ ${T('mem.ipFail')}`) : r.ipCc ? h('span', { class: 'ax-ip', title: r.ipT ? fmtDate(r.ipT) : '' }, `${flagOf(r.ipCc) ? `${flagOf(r.ipCc)} ` : ''}${r.ipCc}`, h('small', { text: ` #${(r.ipH || '').slice(0, 6)}` })) : '—'), csv: (r) => (r.ipCc && r.ipCc !== 'ZZ' ? `${r.ipCc} #${(r.ipH || '').slice(0, 6)}` : '') },
  ];
  async function loadStats() { // 필터 메뉴의 '전체 / 정식 가입 회원 / 게스트' 항목에 인원수를 붙인다
    try {
      const d = await api.call('memberStats', {}); const fs = bar.querySelector('select'); if (!fs?.isConnected) return;
      const n = { all: d.total, member: d.registered, guest: d.guests };
      for (const o of fs.options) if (o.value in n) o.textContent = `${T(`mem.f.${o.value}`)} (${n[o.value]})`;
    } catch { /* 개수 없이 표시 */ }
  }
  async function page(reset) {
    if (reset) { st.rows = []; st.next = null; body.replaceChildren(h('div', { class: 'ax-skel' }, h('div', { class: 'ax-skel-row' }), h('div', { class: 'ax-skel-row' }), h('div', { class: 'ax-skel-row' }))); }
    try {
      const d = await api.call('listMembers', { q: st.q, filter: st.filter, sort: st.sort, cursor: st.next, limit: 25 });
      if (!body.isConnected) return; st.rows.push(...d.rows); st.next = d.next;
      body.replaceChildren(table(cols, st.rows, { onRow: (r) => go(`members/${r.uid}`), empty: T('mem.none'), caption: T('nav.members') }));
      more.replaceChildren(st.next ? btn(T('common.more'), () => page(false)) : h('small', { class: 'ax-muted', text: T('mem.count', { n: st.rows.length }) }));
    } catch (e) { body.replaceChildren(h('div', { class: 'ax-error' }, h('p', { text: errText(e) }), btn(T('common.retry'), () => page(true)))); }
  }
  const reload = () => { page(true); loadStats(); };
  reload();
}

const FIELD_DEFS = [['n', 'mem.name', 20], ['b', 'mem.bio', 80], ['cc', 'mem.cc', 2], ['gd', 'mem.gender', 1], ['e', 'mem.emoji', 8], ['l', 'mem.langs', 20]];

function detail({ api, go, role }, el, uid) {
  const body = h('div');
  el.append(h('div', { class: 'ax-pagehead' }, btn(`← ${T('nav.members')}`, () => go('members')), h('h2', { text: T('mem.detail') }), h('code', { class: 'ax-muted', text: uid })), body);
  const load = () => loadInto(body, () => api.call('getMember', { uid }), (d, box) => paint(d, box));
  async function act(fn, okMsg) { try { const r = await fn(); toast(okMsg, 'ok'); return r; } catch (e) { toast(errText(e), 'error'); return null; } }
  function paint(d, box) {
    const p = d.profile || {}; const a = d.auth; const isAdm = !!a?.isAdmin; const canWrite = role !== 'moderator';
    const inputs = {};
    const form = h('form', { class: 'ax-form grid2', onsubmit: async (e) => {
      e.preventDefault(); const patch = {}; for (const [k] of FIELD_DEFS) { const v = inputs[k].value.trim(); if (v !== String(p[k] ?? '')) patch[k] = v; }
      if (!Object.keys(patch).length) { toast(T('mem.nochange')); return; }
      const ok = await confirmDialog({ title: T('mem.saveTitle'), body: Object.keys(patch).join(', '), reason: true }); if (!ok) return;
      if (await act(() => api.call('updateMember', { uid, patch, reason: ok.reason }), T('common.saved'))) load();
    } }, FIELD_DEFS.map(([k, lk, max]) => h('label', { class: 'ax-label' }, T(lk), inputs[k] = h('input', { class: 'ax-input', value: p[k] ?? '', maxlength: max, disabled: !canWrite || isAdm }))), canWrite && !isAdm && h('div', { class: 'ax-row end full' }, h('button', { type: 'submit', class: 'ax-btn primary', text: T('common.save') })));
    const kv = (rows) => h('dl', { class: 'ax-kv' }, rows.filter(Boolean).map(([k, v]) => [h('dt', { text: k }), h('dd', null, v)]));
    const modUi = () => {
      const state = h('select', { class: 'ax-input', 'aria-label': T('mod.set') }, ['active', 'review', 'restricted', 'suspended', 'banned'].map((s) => h('option', { value: s, text: T(`mod.${s}`), selected: s === (d.moderation?.state || 'active'), disabled: role === 'moderator' && ['suspended', 'banned'].includes(s) })));
      const exp = h('select', { class: 'ax-input', 'aria-label': T('mod.expiry') }, [[0, T('mod.noexp')], [1, '1 ' + T('unit.d')], [7, '7 ' + T('unit.d')], [30, '30 ' + T('unit.d')]].map(([v, l]) => h('option', { value: v, text: l })));
      return h('div', { class: 'ax-row wrap' }, state, exp, btn(T('mod.apply'), async () => {
        const s = state.value; if (s === (d.moderation?.state || 'active')) return;
        const ok = await confirmDialog({ title: `${T('mod.apply')}: ${T(`mod.${s}`)}`, body: p.n, reason: s !== 'active', danger: ['suspended', 'banned'].includes(s) }); if (!ok) return;
        if (await act(() => api.call('moderate', { uid, state: s, reason: ok.reason, expiresAt: Number(exp.value) ? Date.now() + Number(exp.value) * 86400000 : 0 }), T('common.done'))) load();
      }, 'primary'));
    };
    box.append(
      h('div', { class: 'ax-grid two' },
        card(T('mem.profile'), h('div', { class: 'ax-row' }, memAvatar(p, uid, d.photoD), h('div', null, h('h3', { text: p.n || '—' }), h('div', { class: 'ax-tags' }, modBadge(d.moderation?.state), a?.disabled && badge(T('mem.disabled'), 'bad'), isAdm && badge(T('role.admin'), 'warn'), a?.guest && badge(T('mem.guest'))))), form),
        card(T('mem.account'), kv([['ID', d.loginId || '—'], [T('mem.ip'), d.ip?.cc ? `${flagOf(d.ip.cc) ? `${flagOf(d.ip.cc)} ` : ''}${d.ip.cc} · #${(d.ip.h || '').slice(0, 6)} · ${fmtDate(d.ip.t)}` : '—'], [T('mem.email'), a?.email || (role === 'moderator' ? '🔒' : '—')], [T('mem.phone'), a?.phone || '—'], [T('mem.verified'), a ? (a.verified ? '✓' : '✗') : '—'], [T('mem.providers'), (a?.providers || []).join(', ') || '—'],
          [T('mem.joined'), fmtDate(a?.created || p.c)], [T('mem.lastSignIn'), fmtDate(a?.lastSignIn)], [T('mem.lastActive'), ago(a?.lastRefresh)], [T('mem.loc'), d.location.sharing ? `${T('common.onlineNow')} · ${d.location.cc}` : T('mem.locOff')], [T('mem.photo'), d.photo.has ? '✓' : '—']]))),
      card(T('trust.title'), h('div', { class: 'ax-trust-slot' })),
      h('div', { class: 'ax-att-slot' }),
      h('div', { class: 'ax-grid three' },
        card(T('mem.activity'), kv([[T('nav.social'), num(d.counts.friends)], [T('nav.chats'), `${num(d.counts.chats)} (${T('mem.groups')} ${num(d.counts.groups)})`], [T('mem.hosted'), num(d.counts.hosted)], [T('mem.joinedEv'), num(d.counts.joined)]])),
        card(T('mem.reports'), kv([[T('mem.reportsAgainst'), num(d.counts.reportsAgainst)], [T('mem.reportsBy'), num(d.counts.reportsBy)]]), d.reports.length ? h('ul', { class: 'ax-list' }, d.reports.map((r) => h('li', { text: `${ago(r.t)} · ${r.why}` }))) : null),
        card(T('mod.title'), d.moderation && kv([[T('mod.state'), T(`mod.${d.moderation.state}`)], [T('mod.reason'), d.moderation.rs || '—'], [T('mod.by'), short(d.moderation.by, 10)], [T('mod.at'), fmtDate(d.moderation.t)], d.moderation.exp && [T('mod.expiry'), fmtDate(d.moderation.exp)]]), isAdm ? h('p', { class: 'ax-muted', text: T('mem.adminProtected') }) : modUi())),
      card(T('mem.history'), d.history.length ? table([{ label: T('audit.time'), render: (r) => fmtDate(r.t) }, { label: T('audit.by'), render: (r) => r.bn || short(r.by) }, { label: T('audit.action'), render: (r) => r.a }, { label: T('audit.reason'), render: (r) => r.rs || '—' }], d.history) : h('p', { class: 'ax-muted', text: T('common.empty') })),
      role === 'super' && !isAdm && card(T('mem.danger'), h('p', { class: 'ax-muted', text: T('mem.deleteNote') }), h('div', { class: 'ax-row wrap' },
        a && serverBtn(api, a.disabled ? T('acc.enable') : T('acc.disable'), async () => { const ok = await confirmDialog({ title: a.disabled ? T('acc.enable') : T('acc.disable'), body: p.n, reason: true, danger: !a.disabled }); if (ok && await act(() => api.call('accountAction', { uid, action: a.disabled ? 'enable' : 'disable', reason: ok.reason }), T('common.done'))) load(); }, '', { action: 'accountAction', data: { uid } }),
        serverBtn(api, T('mem.delete'), async () => {
          const ok = await confirmDialog({ title: T('mem.delete'), body: T('mem.deleteConfirm', { n: p.n || uid }), danger: true, confirmText: p.n || uid, reason: true, okLabel: T('mem.delete') }); // 긴 UID 대신 닉네임을 입력해 확인 if (!ok) return;
          const r = await act(() => api.call('deleteMember', { uid, confirmUid: uid, reason: ok.reason }), T('mem.deleted')); if (r) go('members');
        }, 'danger', { action: 'deleteMember', data: { uid } }))));
    const aslot = box.querySelector('.ax-att-slot'); if (aslot) attendPanel({ api, role, uid }, aslot); // 출석 체크인(표시·수정)
    const slot = box.querySelector('.ax-trust-slot'); if (slot) trustPanel({ api, role, uid, go }, slot); // 회원 포인트(표시·수정)
  }
  load();
}

function create({ api, go }, el) {
  const f = { loginId: h('input', { class: 'ax-input', maxlength: 20, autocapitalize: 'none', 'aria-label': 'ID' }), email: h('input', { class: 'ax-input', type: 'email', maxlength: 100, 'aria-label': T('mem.email') }), nickname: h('input', { class: 'ax-input', maxlength: 20, 'aria-label': T('mem.name') }),
    status: sel([['active', T('mod.active')], ['review', T('mod.review')], ['restricted', T('mod.restricted')]], 'active', () => {}, T('mem.status')), mode: sel([['invite', T('mem.modeInvite')], ['temp', T('mem.modeTemp')]], 'invite', () => {}, T('mem.mode')) };
  const err = h('p', { class: 'ax-form-err', role: 'alert', hidden: true });
  el.append(h('div', { class: 'ax-pagehead' }, btn(`← ${T('nav.members')}`, () => go('members')), h('h2', { text: T('mem.create') })),
    card(null, h('form', { class: 'ax-form grid2', onsubmit: async (e) => {
      e.preventDefault(); err.hidden = true; const ok = await confirmDialog({ title: T('mem.create'), body: `${f.loginId.value} / ${f.email.value}`, reason: true }); if (!ok) return;
      try {
        const r = await api.call('createMember', { loginId: f.loginId.value.trim().toLowerCase(), email: f.email.value.trim(), nickname: f.nickname.value.trim(), status: f.status.value, mode: f.mode.value, reason: ok.reason });
        if (r.tempPassword) await secretDialog(T('mem.tempPw'), T('mem.secretNote'), r.tempPassword); else if (r.resetLink) await secretDialog(T('mem.resetLink'), T('mem.secretNote'), r.resetLink);
        else if (r.direct) await secretDialog(T(r.mailSent ? 'mem.mailSent' : 'mem.mailFail'), T(r.mailSent ? 'mem.mailSentNote' : 'mem.mailFailNote'), f.email.value.trim());
        go(`members/${r.uid}`);
      } catch (ex) { err.hidden = false; err.textContent = errText(ex); }
    } }, h('label', { class: 'ax-label' }, 'ID', f.loginId), h('label', { class: 'ax-label' }, T('mem.email'), f.email), h('label', { class: 'ax-label' }, T('mem.name'), f.nickname), h('label', { class: 'ax-label' }, T('mem.status'), f.status), h('label', { class: 'ax-label' }, T('mem.mode'), f.mode),
    err, h('div', { class: 'ax-row end full' }, h('button', { type: 'submit', class: 'ax-btn primary', text: T('mem.create') }))), h('p', { class: 'ax-muted', text: T('mem.createNote') })));
}
