'use strict';
// PPIPPI 회원 신뢰·평판·경고 시스템 서버 코어 (v5.6.0)
// 원칙: ① 점수·경고·제재는 이 파일(서버/관리자 클레임 경로)만 바꾼다. 회원 클라이언트는 DB 규칙상 trust*/moderation 에 쓸 수 없다.
//       ② 신고 접수는 점수에 영향을 주지 않는다. 관리자가 사례를 '확정(confirm)'할 때만 경고가 생긴다.
//       ③ 모든 점수 변동은 trustTx 기록(영구, 수정/삭제 불가)을 남기고, 보상은 결정적 거래 ID 선점으로 중복 지급을 막는다.
//       ④ 만료된 경고는 기록에 남는다(상태만 expired). 좋은 점수는 경고와 서로 상쇄되지 않는다.
const DAY = 86400000;

const DEFAULT_POLICY = {
  initGood: 50, maxGood: 100, showGood: true,
  rewards: { phone: 10, photo: 10, profile: 5, review: 3, friend: 2, fbMutual: 2, fbMeet: 3, t30: 5, t90: 5 },
  limits: { dailyCap: 3, monthlyCap: 10, pairDays: 30, minAgeDays: 1, massReports: 5 },
  // 위반 유형: p=경고 점수, sev=severe 이면 누적과 무관하게 즉시 안전 검토·임시 정지
  warn: { inappropriate: { p: 5, sev: 'normal' }, spam: { p: 10, sev: 'normal' }, misleading: { p: 15, sev: 'normal' }, fake: { p: 20, sev: 'normal' },
    harass: { p: 20, sev: 'normal' }, fraud: { p: 30, sev: 'severe' }, sexual: { p: 40, sev: 'severe' }, threat: { p: 40, sev: 'severe' }, safety: { p: 0, sev: 'severe' } },
  tiers: [{ key: 'normal', min: 0 }, { key: 'w1', min: 10 }, { key: 'w2', min: 20, act: 'muted' }, { key: 'hr', min: 30, act: 'suspended', hours: 24 },
    { key: 'sr', min: 40, act: 'suspended', hours: 168 }, { key: 'crit', min: 50, act: 'suspended', review: true }],
  levels: [{ key: 'excellent', min: 90 }, { key: 'good', min: 75 }, { key: 'normal', min: 50 }, { key: 'caution', min: 30 }, { key: 'low', min: 0 }],
  decayDays: 180, severeDecayDays: 365, severeSuspendHours: 72, appealDays: 14,
  tpl: { warn: '', restrict: '', reward: '', appeal: '' },
};
// 신고 카테고리 → 위반 유형(관리자 확정 때 기본 선택) · 중대 신고 카테고리(우선 검토 표시, 점수 영향 없음)
const WHY_TO_VT = { fake: 'misleading', impersonate: 'fake', spam: 'spam', unwanted: 'inappropriate', harass: 'harass', inappropriate: 'inappropriate', scam: 'fraud', threat: 'threat', sexual: 'sexual', suspicious: 'misleading', other: 'inappropriate' };
const SEVERE_WHY = new Set(['scam', 'threat', 'sexual']);
const STATUSES = ['pending', 'review', 'info', 'confirmed', 'rejected', 'closed'];
const REWARD_KINDS = ['phone', 'photo', 'profile', 'review', 'friend', 'fbMutual', 'fbMeet', 't30', 't90'];
const FB_CATS = ['friendly', 'honest', 'comm', 'respect', 'reliable', 'positive', 'meet'];
const RANK = { review: 1, restricted: 2, muted: 3, suspended: 4, banned: 5 };
const deep = (o) => JSON.parse(JSON.stringify(o));
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

function mergePolicy(stored) {
  const p = deep(DEFAULT_POLICY); if (!stored || typeof stored !== 'object') return p;
  const m = (a, b) => { for (const k of Object.keys(b || {})) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object') m(a[k], b[k]); else if (typeof a[k] === typeof b[k] || a[k] === undefined) a[k] = b[k]; } };
  const { tiers, levels, ...rest } = stored; m(p, rest);
  if (Array.isArray(tiers) && tiers.length === p.tiers.length) p.tiers = p.tiers.map((t, i) => ({ ...t, min: isNum(tiers[i]?.min) ? tiers[i].min : t.min, ...(t.hours ? { hours: isNum(tiers[i]?.hours) ? tiers[i].hours : t.hours } : {}) }));
  if (Array.isArray(levels) && levels.length === p.levels.length) p.levels = p.levels.map((t, i) => ({ ...t, min: isNum(levels[i]?.min) ? levels[i].min : t.min }));
  return p;
}
const levelOf = (g, p) => { for (const l of [...p.levels].sort((a, b) => b.min - a.min)) if (g >= l.min) return l.key; return 'low'; };
const tierOf = (pts, p) => { let t = p.tiers[0]; for (const x of [...p.tiers].sort((a, b) => a.min - b.min)) if (pts >= x.min) t = x; return t; };
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

// 정책 수정 스키마(평탄 키). 서버가 모든 값을 검증한다.
function policySchema() {
  const s = { initGood: { t: 'num', min: 0, max: 100 }, maxGood: { t: 'num', min: 1, max: 100 }, showGood: { t: 'bool' }, decayDays: { t: 'num', min: 1, max: 3650 }, severeDecayDays: { t: 'num', min: 1, max: 3650 },
    severeSuspendHours: { t: 'num', min: 1, max: 8760 }, appealDays: { t: 'num', min: 1, max: 365 },
    'limits.dailyCap': { t: 'num', min: 0, max: 50 }, 'limits.monthlyCap': { t: 'num', min: 0, max: 500 }, 'limits.pairDays': { t: 'num', min: 0, max: 365 }, 'limits.minAgeDays': { t: 'num', min: 0, max: 365 }, 'limits.massReports': { t: 'num', min: 2, max: 100 } };
  for (const k of REWARD_KINDS) s[`rewards.${k}`] = { t: 'num', min: 0, max: 50 };
  for (const k of Object.keys(DEFAULT_POLICY.warn)) s[`warn.${k}.p`] = { t: 'num', min: 0, max: 100 };
  DEFAULT_POLICY.tiers.forEach((t, i) => { s[`tiers.${i}.min`] = { t: 'num', min: 0, max: 1000 }; if (t.hours) s[`tiers.${i}.hours`] = { t: 'num', min: 1, max: 8760 }; });
  DEFAULT_POLICY.levels.forEach((t, i) => { s[`levels.${i}.min`] = { t: 'num', min: 0, max: 100 }; });
  for (const k of Object.keys(DEFAULT_POLICY.tpl)) s[`tpl.${k}`] = { t: 'str', max: 200 };
  return s;
}
const SCHEMA = policySchema();

function makeTrust({ db, now, val, entries, audit, fail, clip, applyModeration, regUids, ROLE_RANK, TS }) {
  const policy = async () => mergePolicy(await val('trustPolicy').catch(() => null));
  const newId = (path) => db.ref(path).push().key;
  const fresh = (p) => ({ g: p.initGood, lv: levelOf(p.initGood, p), v: 0, u: now() });

  async function note(uid, k, extra = {}) { // 회원에게 보이는 알림(본인과 관리자만 읽음). 징계 상세는 본인에게만.
    const id = newId(`trustNote/${uid}`);
    await db.ref(`trustNote/${uid}/${id}`).set({ k, t: now(), ...Object.fromEntries(Object.entries(extra).map(([a, b]) => [a, typeof b === 'string' ? clip(b, 160) : b])) });
  }
  async function queue(kind, uid, msg, extra = {}) { // 관리자 검토 대기열(치명 단계·중대 사건·의심 패턴)
    const id = newId('trustQueue'); await db.ref(`trustQueue/${id}`).set({ k: kind, uid, t: now(), x: clip(msg, 160), st: 'open', ...extra }); return id;
  }

  async function publish(uid, bal, p) { // 공개 노드: 징계 정보 없음. 등급·인증 여부(·정책이 허용하면 좋은 점수)만.
    await db.ref(`trustPub/${uid}`).set({ lv: bal.lv, vf: bal.vp === true || bal.vh === true, ...(p.showGood ? { g: bal.g } : {}), u: now() });
  }

  // ───────── 점수 반영(좋은 점수) ─────────
  // id 를 주면 결정적 거래 ID — 먼저 선점(트랜잭션)한 한 번만 적용되어 동시 요청/반복 호출에도 중복 지급이 없다.
  async function commit(uid, { delta, k, r = '', ref = '', id = null, by = 'system' }) {
    const p = await policy(); const t = now();
    const txId = id || newId(`trustTx/${uid}`); const txRef = db.ref(`trustTx/${uid}/${txId}`);
    const claim = await txRef.transaction((c) => (c ? undefined : { k, t, pend: true }));
    if (!claim.committed) return { dup: true, id: txId };
    let before = 0; let after = 0; const meta = { id: txId, k, rq: delta, r: clip(r, 120), ref: clip(ref, 40), by: clip(by, 40), t };
    let seed = null; // RTDB 트랜잭션의 첫 호출은 캐시가 비어 null 로 들어온다. 여기서 중단하면 서버 값을 못 보므로, 방금 읽은 값을 첫 후보로 쓴다(서버 값이 다르면 SDK 가 실제 값으로 다시 호출).
    const apply = (c0) => { // 초기화는 '없을 때만', 그 외 변동은 '이미 있을 때만' 적용(동시 초기화·지급 경쟁 방지)
      const cur = c0 || seed;
      if (k === 'init') { if (cur) return undefined; before = 0; after = clamp(delta, 0, p.maxGood); return { g: after, lv: levelOf(after, p), v: 1, u: t, last: { ...meta, p: after, b: 0, a: after } }; }
      if (!cur) return undefined; before = cur.g; after = clamp(cur.g + delta, 0, p.maxGood);
      return { ...cur, g: after, lv: levelOf(after, p), v: (cur.v || 0) + 1, u: t, last: { ...meta, p: after - before, b: before, a: after } };
    };
    try {
      seed = (await db.ref(`trust/${uid}`).get()).val();
      let res = await db.ref(`trust/${uid}`).transaction(apply);
      for (let i = 0; !res.committed && k !== 'init' && i < 6; i += 1) { await ensureInit(uid, p); await new Promise((ok) => setTimeout(ok, 10)); seed = (await db.ref(`trust/${uid}`).get()).val(); res = await db.ref(`trust/${uid}`).transaction(apply); }
      if (!res.committed) { if (k === 'init') { await txRef.remove(); return { dup: true, id: txId }; } throw new Error('TRUST_NOT_READY'); }
      const bal = res.snapshot.val();
      await txRef.set({ k, p: after - before, rq: delta, b: before, a: after, r: clip(r, 120), ref: clip(ref, 40), by: clip(by, 40), t });
      await publish(uid, bal, p);
      return { id: txId, before, after, applied: after - before };
    } catch (e) { await txRef.remove().catch(() => {}); throw e; }
  }
  async function ensureInit(uid, p) { // 신규 회원은 정확히 initGood 점으로 시작(거래 기록 'init' 1건)
    if ((await db.ref(`trust/${uid}`).get()).exists()) return false;
    const r = await commit(uid, { delta: p.initGood, k: 'init', r: 'initial', id: 'init' });
    return !r.dup;
  }
  async function reconcile(uid) { // 잔액은 반영됐는데 거래 기록 확정이 끊긴 경우 복구(저널 last 기준)
    const bal = await val(`trust/${uid}`); if (!bal?.last) return false;
    const tx = await val(`trustTx/${uid}/${bal.last.id}`);
    if (tx && !tx.pend) return false;
    const { id, ...rec } = bal.last; await db.ref(`trustTx/${uid}/${id}`).set(rec); return true;
  }

  // ───────── 경고 · 제재 ─────────
  async function warnings(uid) { return entries(await db.ref(`trustWarn/${uid}`).get()).map(([id, w]) => ({ id, ...w })); }
  const activeOf = (list) => list.filter((w) => w.st === 'active' && (!w.exp || w.exp > now()));
  const sumPts = (list) => list.reduce((s, w) => s + (Number(w.p) || 0), 0);

  async function mirrorRes(uid, res) { await db.ref(`trust/${uid}/res`).set(res); }
  async function enforce(uid, { severe = false, reason = '' } = {}) {
    const p = await policy(); const list = await warnings(uid); const pts = sumPts(activeOf(list)); const tier = tierOf(pts, p);
    const cur = await val(`moderation/${uid}`); const t = now();
    const curActive = cur && (!cur.exp || cur.exp > t);
    const manual = curActive && !String(cur.by || '').startsWith('trust:');
    let want = null; // {state, exp}
    if (severe) want = { state: 'suspended', exp: t + p.severeSuspendHours * 3600000, rs: 'severe violation: safety review' };
    if (tier.act && (!want || RANK[tier.act] > RANK[want.state] || (tier.act === 'suspended' && !tier.hours))) want = { state: tier.act, exp: tier.hours ? t + tier.hours * 3600000 : 0, rs: `tier ${tier.key}: ${pts}pt` };
    if (tier.review) await queue('critical', uid, `Active warning points ${pts} (critical)`, { pts });
    if (severe) await queue('severe', uid, reason || 'severe violation', { pts });
    let applied = null;
    const enough = curActive && (manual ? RANK[cur.state] >= RANK[want?.state || 'review'] : RANK[cur.state] > RANK[want?.state || 'review'] || (RANK[cur.state] === RANK[want?.state || 'review'] && (want?.exp ? !!cur.exp && cur.exp >= want.exp : !cur.exp)));
    if (want && !enough) {
      await applyModeration({ uid: 'trust:auto' }, uid, want.state, want.rs, want.exp || 0); applied = want;
      await mirrorRes(uid, { s: want.state, until: want.exp || 0, tier: tier.key, t });
      await note(uid, 'restrict', { s: want.state, until: want.exp || 0, pts });
    } else if (tier.key === 'w1' && !severe) { await note(uid, 'warn1', { pts }); }
    return { pts, tier: tier.key, applied };
  }
  async function relax(uid) { // 경고가 만료/취소돼 단계가 내려가면 '자동(trust:*)' 제재만 완화·해제. 관리자가 건 수동 제재/영구 정지는 건드리지 않는다.
    const p = await policy(); const list = await warnings(uid); const pts = sumPts(activeOf(list)); const tier = tierOf(pts, p);
    const cur = await val(`moderation/${uid}`); if (!cur || !String(cur.by || '').startsWith('trust:')) return { lifted: false, pts };
    if (cur.state === 'banned') return { lifted: false, pts };
    const need = tier.act ? RANK[tier.act] : 0;
    if (RANK[cur.state] > need) {
      if (!need) { await applyModeration({ uid: 'trust:auto' }, uid, 'active', '', 0); await mirrorRes(uid, null); await note(uid, 'restrictEnd', {}); return { lifted: true, pts }; }
      await applyModeration({ uid: 'trust:auto' }, uid, tier.act, `tier ${tier.key}: ${pts}pt`, tier.hours ? now() + tier.hours * 3600000 : 0);
      await mirrorRes(uid, { s: tier.act, until: tier.hours ? now() + tier.hours * 3600000 : 0, tier: tier.key, t: now() }); return { lifted: false, lowered: true, pts };
    }
    return { lifted: false, pts };
  }

  async function issueWarning(ctx, uid, { vt, points, rid = '', reason = '' }) {
    const p = await policy(); const def = p.warn[vt]; if (!def) fail('invalid-argument', 'BAD_VIOLATION');
    const pts = points == null ? def.p : Number(points); if (!isNum(pts) || pts < 0 || pts > 100) fail('invalid-argument', 'BAD_POINTS');
    const severe = def.sev === 'severe'; const t = now(); const wid = newId(`trustWarn/${uid}`);
    const rec = { vt, p: pts, sev: def.sev, st: 'active', t, exp: t + (severe ? p.severeDecayDays : p.decayDays) * DAY, by: ctx.uid, rid: clip(rid, 40), ap: 'none', rs: clip(reason, 120) };
    await db.ref(`trustWarn/${uid}/${wid}`).set(rec);
    await note(uid, 'warn', { wid, vt, p: pts, tpl: p.tpl.warn ? clip(p.tpl.warn, 160) : '' });
    const en = await enforce(uid, { severe, reason: `${vt} confirmed` });
    return { wid, ...en };
  }

  // ───────── 신고 사례(관리자 검토 필수) ─────────
  async function listCases(ctx, { status = 'open', limit = 100 } = {}) {
    const p = await policy();
    const [rs, cases, rv, mod] = await Promise.all([db.ref('reports').orderByChild('t').limitToLast(Math.min(300, limit)).get(), val('trustCase'), val('reportReview'), val('moderation')]);
    const all = entries(rs).map(([id, r]) => ({ id, ...r })); const day = now() - DAY;
    const distinct = {}; const byUser = {};
    all.forEach((r) => { if (r.t > day) { (distinct[r.target] ||= new Set()).add(r.by); byUser[r.by] = (byUser[r.by] || 0) + 1; } });
    const seen = {}; const rows = [];
    for (const r of all.sort((a, b) => a.t - b.t)) {
      const c = cases?.[r.id] || null; const st = c?.s || (rv?.[r.id]?.s === 'dismissed' ? 'rejected' : rv?.[r.id]?.s === 'actioned' ? 'confirmed' : 'pending');
      const key = `${r.target}|${r.why}|${r.c?.src || ''}`; const prev = seen[key]; // 같은 대상·사유·경로로 24시간 안 중복 접수 → 한 사건으로 묶는다(중복 처벌 방지)
      const dup = prev && r.t - prev.t < DAY ? prev.id : (c?.dup || ''); if (!prev || r.t - prev.t >= DAY) seen[key] = r;
      rows.push({ id: r.id, t: r.t, by: r.by, target: r.target, why: r.why, d: r.d || '', c: r.c || {}, m: r.m || [], s: st, as: c?.as || '', notes: c?.notes ? Object.values(c.notes) : [], fin: c?.fin || '', wp: c?.wp || 0, wid: c?.wid || '', dup,
        sev: SEVERE_WHY.has(r.why) ? 'severe' : 'normal', mass: (distinct[r.target]?.size || 0) >= p.limits.massReports, spamReporter: (byUser[r.by] || 0) >= p.limits.massReports, mod: mod?.[r.target]?.state || 'active', reporters: distinct[r.target]?.size || 0 });
    }
    const open = (s) => ['pending', 'review', 'info'].includes(s);
    const out = rows.filter((r) => (status === 'all' ? true : status === 'open' ? open(r.s) : r.s === status)).sort((a, b) => (b.sev === 'severe') - (a.sev === 'severe') || b.t - a.t);
    return { rows: out };
  }
  async function caseAction(ctx, { id, action, text = '', vt = '', points = null, reason = '' }) {
    const rep = await val(`reports/${id}`); if (!rep) fail('not-found', 'NO_SUCH_REPORT');
    const cur = (await val(`trustCase/${id}`)) || { s: 'pending', t: now() }; const t = now(); const upd = {}; let out = { ok: true }; let a = `trust.case.${action}`;
    const setS = (s) => { upd[`trustCase/${id}/s`] = s; };
    if (action === 'assign') { upd[`trustCase/${id}/as`] = ctx.uid; setS('review'); }
    else if (action === 'info') setS('info');
    else if (action === 'note') { if (!String(text).trim()) fail('invalid-argument', 'TEXT_REQUIRED'); upd[`trustCase/${id}/notes/${newId(`trustCase/${id}/notes`)}`] = { t, by: ctx.uid, x: clip(text, 300) }; }
    else if (action === 'reject') { if (!String(reason).trim()) fail('invalid-argument', 'REASON_REQUIRED'); setS('rejected'); upd[`trustCase/${id}/fin`] = clip(reason, 200); upd[`reportReview/${id}`] = { s: 'dismissed', by: ctx.uid, t }; }
    else if (action === 'close') { setS('closed'); if (reason) upd[`trustCase/${id}/fin`] = clip(reason, 200); }
    else if (action === 'reopen') { setS('review'); }
    else if (action === 'confirm') {
      if (ROLE_RANK[ctx.role] < ROLE_RANK.admin) fail('permission-denied', 'NEEDS_ADMIN');
      if (!String(reason).trim()) fail('invalid-argument', 'REASON_REQUIRED');
      if (cur.wid) fail('failed-precondition', 'ALREADY_CONFIRMED'); // 같은 사건에서 경고 중복 발급 금지
      if (rep.target === ctx.uid || (await val(`adminRoster/${rep.target}`))) fail('failed-precondition', 'CANNOT_MODERATE_ADMIN');
      const dupOf = await listCases(ctx, { status: 'all', limit: 300 }); const me = dupOf.rows.find((r) => r.id === id);
      if (me?.dup && (await val(`trustCase/${me.dup}/wid`))) fail('failed-precondition', 'DUPLICATE_OF_CONFIRMED'); // 이미 확정된 같은 사건의 중복 신고
      const r = await issueWarning(ctx, rep.target, { vt: vt || WHY_TO_VT[rep.why] || 'inappropriate', points, rid: id, reason });
      out = { ok: true, ...r }; setS('confirmed'); upd[`trustCase/${id}/wid`] = r.wid; upd[`trustCase/${id}/wp`] = (await val(`trustWarn/${rep.target}/${r.wid}/p`)) || 0; upd[`trustCase/${id}/vt`] = vt || WHY_TO_VT[rep.why] || ''; upd[`trustCase/${id}/fin`] = clip(reason, 200);
      upd[`reportReview/${id}`] = { s: 'actioned', by: ctx.uid, t };
      // 같은 사건으로 묶인 중복 신고는 점수 없이 종결
      for (const o of dupOf.rows) if (o.dup === id && !o.wid && ['pending', 'review', 'info'].includes(o.s)) { upd[`trustCase/${o.id}/s`] = 'closed'; upd[`trustCase/${o.id}/dup`] = id; upd[`trustCase/${o.id}/fin`] = 'duplicate of confirmed case'; }
    } else fail('invalid-argument', 'BAD_ACTION');
    upd[`trustCase/${id}/u`] = t; if (!cur.t) upd[`trustCase/${id}/t`] = t; if (action === 'info') upd[`trustCase/${id}/as`] = cur.as || ctx.uid;
    await db.ref().update(upd);
    return { result: out, audit: { a, tg: rep.target, rs: reason || text, af: { report: id, vt: vt || '', pts: out.pts ?? null } } };
  }

  // ───────── 회원 상세 · 점수 관리 ─────────
  async function trustMember(ctx, { uid }) {
    if (!uid || typeof uid !== 'string') fail('invalid-argument', 'BAD_UID');
    const p = await policy();
    const [prof, bal, pub, warns, txs, mod, appeals, fbOutAll, ph, notes] = await Promise.all([val(`users/${uid}`), val(`trust/${uid}`), val(`trustPub/${uid}`), warnings(uid), db.ref(`trustTx/${uid}`).orderByChild('t').limitToLast(100).get(),
      val(`moderation/${uid}`), val(`trustAppeal/${uid}`), val('trustFb'), val(`photoReview/${uid}`), db.ref(`trustNote/${uid}`).orderByChild('t').limitToLast(20).get()]);
    if (!prof && !bal) fail('not-found', 'NO_SUCH_MEMBER');
    const reps = await db.ref('reports').orderByChild('target').equalTo(uid).limitToLast(30).get(); const cases = (await val('trustCase')) || {};
    const fbIn = []; const fbOut = [];
    for (const [chat, m] of Object.entries(fbOutAll || {})) for (const [from, r] of Object.entries(m || {})) { if (r.to === uid) fbIn.push({ chat, from, t: r.t, c: r.c }); if (from === uid) fbOut.push({ chat, to: r.to, t: r.t, c: r.c }); }
    const pairs = {}; fbIn.forEach((x) => { pairs[x.from] = (pairs[x.from] || 0) + 1; });
    const b = bal || fresh(p);
    return { uid, profile: prof ? { n: prof.n, e: prof.e, u: prof.u, c: prof.c, cc: prof.cc, pv: prof.pv === true } : null, bal: { g: b.g, lv: b.lv, vp: b.vp === true, vh: b.vh === true, res: b.res || null, init: !!bal },
      pub: pub || null, activePts: sumPts(activeOf(warns)), histPts: sumPts(warns), warns: warns.sort((a, b2) => b2.t - a.t), tx: entries(txs).map(([id, x]) => ({ id, ...x })).reverse(),
      moderation: mod || null, photo: ph || null, appeals: Object.entries(appeals || {}).map(([id, x]) => ({ id, ...x })), notes: entries(notes).map(([id, x]) => ({ id, ...x })).reverse(),
      reports: entries(reps).map(([id, r]) => ({ id, why: r.why, t: r.t, s: cases[id]?.s || 'pending' })).reverse(), fbIn, fbOut, suspiciousPairs: Object.entries(pairs).filter(([, n]) => n >= 3).map(([from, n]) => ({ from, n })) };
  }
  async function trustAdjust(ctx, { uid, delta, reason }) {
    delta = Number(delta); if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 100) fail('invalid-argument', 'BAD_DELTA');
    if (!String(reason || '').trim()) fail('invalid-argument', 'REASON_REQUIRED');
    if (uid === ctx.uid) fail('failed-precondition', 'CANNOT_SELF_AWARD'); // 자기 점수 자가 지급 금지
    if (!(await db.ref(`users/${uid}`).get()).exists()) fail('not-found', 'NO_SUCH_MEMBER');
    const p = await policy(); await ensureInit(uid, p);
    const r = await commit(uid, { delta, k: delta > 0 ? 'admin+' : 'admin-', r: reason, by: ctx.uid });
    await note(uid, delta > 0 ? 'award' : 'deduct', { p: r.applied, why: 'admin' });
    return { result: { ok: true, ...r }, audit: { a: delta > 0 ? 'trust.award' : 'trust.deduct', tg: uid, rs: reason, b: r.before, af: { after: r.after, tx: r.id } } };
  }
  async function trustReverse(ctx, { uid, txId, reason }) {
    if (!String(reason || '').trim()) fail('invalid-argument', 'REASON_REQUIRED');
    const tx = await val(`trustTx/${uid}/${txId}`); if (!tx || tx.pend) fail('not-found', 'NO_SUCH_TX');
    if (String(txId).startsWith('rev_') || tx.k === 'reverse') fail('failed-precondition', 'CANNOT_REVERSE_REVERSAL');
    const r = await commit(uid, { delta: -tx.p, k: 'reverse', r: `reverse ${txId}: ${reason}`, ref: txId, id: `rev_${txId}`, by: ctx.uid });
    if (r.dup) fail('failed-precondition', 'ALREADY_REVERSED');
    return { result: { ok: true, ...r }, audit: { a: 'trust.reverse', tg: uid, rs: reason, af: { tx: txId, after: r.after } } };
  }
  async function trustWarn(ctx, { uid, vt, points = null, reason }) { // 관리자 직접 경고(신고 없이도 가능, 사유 필수). 확정 권한 = admin 이상.
    if (!String(reason || '').trim()) fail('invalid-argument', 'REASON_REQUIRED');
    if (uid === ctx.uid || (await val(`adminRoster/${uid}`))) fail('failed-precondition', 'CANNOT_MODERATE_ADMIN');
    if (!(await db.ref(`users/${uid}`).get()).exists()) fail('not-found', 'NO_SUCH_MEMBER');
    const r = await issueWarning(ctx, uid, { vt, points, reason });
    return { result: { ok: true, ...r }, audit: { a: 'trust.warn', tg: uid, rs: reason, af: { vt, pts: r.pts, wid: r.wid } } };
  }
  async function warnAction(ctx, { uid, wid, action, reason }) { // 잘못 발급한 경고 취소/복원(기록은 남는다)
    if (!String(reason || '').trim()) fail('invalid-argument', 'REASON_REQUIRED');
    const w = await val(`trustWarn/${uid}/${wid}`); if (!w) fail('not-found', 'NO_SUCH_WARNING');
    if (action === 'reverse') { await db.ref(`trustWarn/${uid}/${wid}`).update({ st: 'reversed', rv: ctx.uid, rt: now() }); await relax(uid); await note(uid, 'warnReversed', { wid }); }
    else if (action === 'restore') { if (w.st !== 'reversed') fail('failed-precondition', 'NOT_REVERSED'); await db.ref(`trustWarn/${uid}/${wid}`).update({ st: 'active', rv: null, rt: null }); await enforce(uid, {}); }
    else fail('invalid-argument', 'BAD_ACTION');
    return { result: { ok: true }, audit: { a: `trust.warn.${action}`, tg: uid, rs: reason, af: { wid } } };
  }

  // ───────── 이의제기 ─────────
  async function listAppeals(ctx, { status = 'pending' } = {}) {
    const all = (await val('trustAppeal')) || {}; const rows = [];
    for (const [uid, m] of Object.entries(all)) for (const [wid, a] of Object.entries(m || {})) if (status === 'all' || a.s === status) rows.push({ uid, wid, ...a, warn: (await val(`trustWarn/${uid}/${wid}`)) || null });
    return { rows: rows.sort((a, b) => b.t - a.t) };
  }
  async function appealDecide(ctx, { uid, wid, decision, comment }) {
    if (!['approve', 'reject'].includes(decision)) fail('invalid-argument', 'BAD_DECISION');
    if (!String(comment || '').trim()) fail('invalid-argument', 'REASON_REQUIRED');
    const a = await val(`trustAppeal/${uid}/${wid}`); if (!a) fail('not-found', 'NO_SUCH_APPEAL'); if (a.s !== 'pending') fail('failed-precondition', 'ALREADY_DECIDED');
    const t = now(); const s = decision === 'approve' ? 'approved' : 'rejected';
    await db.ref(`trustAppeal/${uid}/${wid}`).update({ s, by: ctx.uid, dt: t, cm: clip(comment, 200), [`h/${t}`]: { s, by: ctx.uid, cm: clip(comment, 200) } });
    await db.ref(`trustWarn/${uid}/${wid}`).update({ ap: s === 'approved' ? 'granted' : 'rejected', ...(s === 'approved' ? { st: 'reversed', rv: ctx.uid, rt: t } : {}) });
    if (s === 'approved') await relax(uid);
    await note(uid, 'appeal', { wid, s });
    return { result: { ok: true }, audit: { a: `trust.appeal.${decision}`, tg: uid, rs: comment, af: { wid } } };
  }

  // ───────── 정책 ─────────
  async function trustPolicyGet() { return { policy: await policy(), defaults: DEFAULT_POLICY, schema: Object.fromEntries(Object.entries(SCHEMA).map(([k, v]) => [k, { t: v.t, min: v.min, max: v.max }])) }; }
  async function trustPolicySet(ctx, { patch, reason }) {
    if (!patch || typeof patch !== 'object' || !Object.keys(patch).length) fail('invalid-argument', 'EMPTY_PATCH');
    if (!String(reason || '').trim()) fail('invalid-argument', 'REASON_REQUIRED');
    const cur = await policy(); const next = deep(cur); const changes = [];
    for (const [k, v] of Object.entries(patch)) {
      const sc = SCHEMA[k]; if (!sc) fail('invalid-argument', `UNKNOWN_KEY:${k}`);
      if (sc.t === 'num' && (!isNum(v) || v < sc.min || v > sc.max)) fail('invalid-argument', `BAD_VALUE:${k}`);
      if (sc.t === 'bool' && typeof v !== 'boolean') fail('invalid-argument', `BAD_VALUE:${k}`);
      if (sc.t === 'str' && (typeof v !== 'string' || v.length > sc.max)) fail('invalid-argument', `BAD_VALUE:${k}`);
      const path = k.split('.'); let o = next; for (const seg of path.slice(0, -1)) o = o[seg]; const last = path.at(-1); const prev = o[last]; o[last] = v; changes.push([k, prev, v]);
    }
    const asc = (arr) => arr.every((x, i) => !i || x.min > arr[i - 1].min);
    if (!asc(next.tiers)) fail('invalid-argument', 'TIERS_NOT_ASCENDING');
    if (!asc([...next.levels].reverse())) fail('invalid-argument', 'LEVELS_NOT_ASCENDING');
    if (next.initGood > next.maxGood) fail('invalid-argument', 'INIT_ABOVE_MAX');
    await db.ref('trustPolicy').set(next);
    for (const [k, prev, v] of changes) await audit(ctx, { a: 'trust.policy', tg: k, b: prev, af: v, rs: reason }); // 키마다 이전 값·새 값·관리자·시각을 개별 기록
    return { result: { ok: true, n: changes.length }, audit: { a: 'trust.policy.set', tg: String(changes.length), rs: reason, af: Object.keys(patch).slice(0, 20) } };
  }

  // ───────── 요약 ─────────
  async function trustSummary() {
    const p = await policy();
    const [regAll, roster, trust, warns, cases, mod, appeals, queueV] = await Promise.all([regUids(), val('adminRoster'), val('trust'), val('trustWarn'), val('trustCase'), val('moderation'), val('trustAppeal'), val('trustQueue')]);
    const reg = new Set([...regAll].filter((u) => !roster?.[u]));
    const lv = { excellent: 0, good: 0, normal: 0, caution: 0, low: 0 }; let verified = 0;
    reg.forEach((u) => { const b = trust?.[u]; const g = b ? b.g : p.initGood; lv[levelOf(g, p)] += 1; if (b?.vp || b?.vh) verified += 1; });
    let activeW = 0; const wm = new Set(); let confirmed = 0; let histPts = 0; let activePts = 0;
    for (const [u, m] of Object.entries(warns || {})) for (const w of Object.values(m || {})) { histPts += w.p || 0; if (w.st === 'active' && (!w.exp || w.exp > now())) { wm.add(u); activePts += w.p || 0; } }
    activeW = wm.size;
    for (const c of Object.values(cases || {})) if (c.s === 'confirmed') confirmed += 1;
    const reps = Object.keys((await val('reportReview').catch(() => null)) || {}).length; const allReports = (await db.ref('reports').get()).numChildren();
    const pending = Math.max(0, allReports - Object.values(cases || {}).filter((c) => ['confirmed', 'rejected', 'closed'].includes(c.s)).length - Object.keys((await val('reportReview')) || {}).filter((k) => !cases?.[k]).length);
    const ms = Object.values(mod || {}); const act = (m) => !m.exp || m.exp > now();
    let pendingAppeals = 0; for (const m of Object.values(appeals || {})) for (const a of Object.values(m || {})) if (a.s === 'pending') pendingAppeals += 1;
    const q = Object.values(queueV || {}).filter((x) => x.st === 'open').length;
    return { total: reg.size, verified, levels: lv, restricted: ms.filter((m) => act(m) && ['restricted', 'muted', 'review'].includes(m.state)).length, activeWarnMembers: activeW, activePts, histPts, pendingReports: pending, confirmed, reviewed: reps,
      suspended: ms.filter((m) => act(m) && m.state === 'suspended').length, banned: ms.filter((m) => m.state === 'banned').length, pendingAppeals, queue: q, at: now() };
  }
  async function trustQueueList() { return { rows: entries(await db.ref('trustQueue').orderByChild('t').limitToLast(50).get()).map(([id, r]) => ({ id, ...r })).reverse() }; }
  async function trustQueueClose(ctx, { id, reason }) {
    if (!(await val(`trustQueue/${id}`))) fail('not-found', 'NO_SUCH_ITEM'); await db.ref(`trustQueue/${id}`).update({ st: 'closed', by: ctx.uid, ct: now() });
    return { result: { ok: true }, audit: { a: 'trust.queue.close', tg: id, rs: reason } };
  }

  // ───────── 정산(보상 지급 · 경고 만료 · 제재 만료 · 기록 복구) ─────────
  // 보상 판단은 전부 서버가 DB 의 사실(전화 인증 클레임 반영값 pv, 승인된 사진, 수락된 친구, 상호 피드백, 가입일)만으로 한다.
  async function trustSweep(ctx = { uid: 'system', role: 'admin' }, { only = null } = {}) {
    const p = await policy(); const t = now(); const roster = (await val('adminRoster')) || {}; const reg = [...(await regUids())].filter((u) => !roster[u]); const stat = { members: 0, init: 0, rewards: 0, expired: 0, lifted: 0, reconciled: 0, skipped: 0 };
    const fbAll = (await val('trustFb')) || {}; const mod = (await val('moderation')) || {}; const profiles = {};
    const prof = async (u) => (profiles[u] ||= (await val(`users/${u}`)) || null);
    const ageDays = async (u) => { const x = await prof(u); return x?.c ? (t - x.c) / DAY : 0; };
    const incoming = {}; // 수신자 → [{chat, from, rec}]
    for (const [chat, m] of Object.entries(fbAll)) for (const [from, rec] of Object.entries(m || {})) if (rec?.to) (incoming[rec.to] ||= []).push({ chat, from, rec, mutual: !!fbAll[chat]?.[rec.to] && fbAll[chat][rec.to].to === from });
    for (const uid of reg) {
      if (only && uid !== only) continue;
      const me = await prof(uid); if (!me) { stat.skipped += 1; continue; }
      stat.members += 1; if (await ensureInit(uid, p)) stat.init += 1;
      if (await reconcile(uid)) stat.reconciled += 1;
      const bal = (await val(`trust/${uid}`)) || fresh(p); const m = mod[uid]; const blocked = m && (!m.exp || m.exp > t) && ['suspended', 'banned', 'muted'].includes(m.state);
      const photoOk = (await val(`photoReview/${uid}/s`)) === 'ok' && (await db.ref(`photos/${uid}/t`).get()).exists();
      const vp = me.pv === true; const flags = { ...(bal.vp !== vp ? { vp } : {}), ...(bal.vh !== photoOk ? { vh: photoOk } : {}) };
      if (Object.keys(flags).length) { await db.ref(`trust/${uid}`).update(flags); await publish(uid, { ...bal, ...flags }, p); } // 인증 상태는 평판과 별개로 사실 그대로 반영
      const give = async (kind, id, r, ref = '') => { const amt = p.rewards[kind]; if (!amt) return; const x = await commit(uid, { delta: amt, k: `r_${kind}`, r, ref, id }); if (!x.dup && x.applied > 0) { stat.rewards += 1; await note(uid, 'reward', { p: x.applied, kind, tpl: p.tpl.reward ? clip(p.tpl.reward, 160) : '' }); } };
      if (!blocked) {
        if (vp) await give('phone', 'r_phone', 'phone verified');
        if (photoOk) await give('photo', 'r_photo', 'photo verified');
        if (['n', 'e', 'b', 'i', 'l', 'cc', 'gd'].every((k) => me[k])) await give('profile', 'r_profile', 'profile complete');
        const age = await ageDays(uid); const list = await warnings(uid);
        const recent = (days) => list.some((w) => w.st !== 'reversed' && t - w.t < days * DAY);
        if (age >= 30 && !recent(30)) await give('t30', 'r_t30', '30 days compliant');
        if (age >= 90 && !recent(90)) await give('t90', 'r_t90', '90 days compliant');
        // 사회적 보상(친구·피드백): 일/월 한도 + 상대 계정 연령 + 같은 상대 반복 보상 금지
        const txs = entries(await db.ref(`trustTx/${uid}`).orderByChild('t').limitToLast(200).get()).map(([id, x]) => ({ id, ...x }));
        const social = (x) => /^r_(friend|fb)/.test(x.k || ''); const cnt = (ms) => txs.filter((x) => social(x) && t - x.t < ms && !x.pend).length;
        let d = cnt(DAY); let mo = cnt(30 * DAY);
        const can = () => d < p.limits.dailyCap && mo < p.limits.monthlyCap;
        const friends = entries(await db.ref(`friends/${uid}`).get()).sort((a, b) => (a[1].t || 0) - (b[1].t || 0));
        for (const [f, fv] of friends) {
          if (!can()) break; const id = `fr_${f}`; if (txs.some((x) => x.id === id)) continue;
          const fp = await prof(f); const fm = mod[f]; if (!fp || !reg.includes(f) || (fm && (!fm.exp || fm.exp > t))) continue;
          if (age < p.limits.minAgeDays || (await ageDays(f)) < p.limits.minAgeDays) continue; // 갓 만든 계정끼리의 보상 파밍 차단
          const x = await commit(uid, { delta: p.rewards.friend, k: 'r_friend', r: 'friendship', ref: f, id }); if (!x.dup) { stat.rewards += 1; d += 1; mo += 1; await note(uid, 'reward', { p: x.applied, kind: 'friend' }); }
        }
        for (const inc of incoming[uid] || []) {
          if (!can()) break; if (!inc.mutual || inc.from === uid) continue; const id = `fb_${inc.chat}_${inc.from}`; if (txs.some((x) => x.id === id)) continue;
          if (txs.some((x) => x.k?.startsWith('r_fb') && x.ref === inc.from && t - x.t < p.limits.pairDays * DAY)) continue; // 같은 상대로부터 pairDays 안에는 1회만
          const fm = mod[inc.from]; if (fm && (!fm.exp || fm.exp > t)) continue; if ((await ageDays(inc.from)) < p.limits.minAgeDays || !reg.includes(inc.from)) continue;
          const meet = String(inc.rec.c || '').split(',').includes('meet'); const kind = meet ? 'fbMeet' : 'fbMutual';
          const x = await commit(uid, { delta: p.rewards[kind], k: `r_${kind}`, r: meet ? 'positive meeting feedback' : 'positive mutual feedback', ref: inc.from, id }); if (!x.dup) { stat.rewards += 1; d += 1; mo += 1; await note(uid, 'reward', { p: x.applied, kind }); }
        }
      }
      // 경고 만료(개별 계산). 기록은 남기고 상태만 expired.
      for (const w of await warnings(uid)) if (w.st === 'active' && w.exp && w.exp <= t) { await db.ref(`trustWarn/${uid}/${w.id}/st`).set('expired'); stat.expired += 1; }
      const rl = await relax(uid); if (rl.lifted) stat.lifted += 1;
    }
    // 기간이 끝난 제재 정리(규칙은 이미 exp 를 무시하지만 DB 와 회원 안내 미러를 정리한다)
    for (const [uid, m] of Object.entries(mod)) if (m?.exp && m.exp <= t && m.state !== 'banned') {
      await db.ref(`moderation/${uid}`).remove(); if (String(m.by || '').startsWith('trust:')) await mirrorRes(uid, null); await note(uid, 'restrictEnd', {}); stat.lifted += 1;
    }
    await db.ref('systemJobs/trustSweep').set({ t, ok: true, n: stat.members }).catch(() => {}); // 브라우저 모드에선 규칙이 거부(서버 전용 노드) → 무시
    return stat;
  }
  async function runSweep(ctx, args) { const r = await trustSweep(ctx, args || {}); return { result: r, audit: { a: 'trust.sweep', tg: String(r.members), rs: 'manual', af: r } }; }

  return { trustMember, trustAdjust, trustReverse, trustWarn, warnAction, listCases, caseAction, listAppeals, appealDecide, trustPolicyGet, trustPolicySet, trustSummary, trustQueueList, trustQueueClose, runSweep, trustSweep,
    _x: { commit, enforce, relax, issueWarning, ensureInit, policy, publish } };
}
module.exports = { makeTrust, DEFAULT_POLICY, mergePolicy, levelOf, tierOf, WHY_TO_VT, SEVERE_WHY, STATUSES, REWARD_KINDS, FB_CATS, SCHEMA, RANK };
