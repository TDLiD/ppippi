// 신뢰·평판 표시 로직(읽기 전용). 점수·등급은 서버가 계산해 DB 에 쓰고, 클라이언트는 보여주기만 한다 — 여기서 바꿔도 서버/규칙에는 영향이 없다.
import { TRUST_POLICY_DEFAULT } from '../config/trust-defaults.js';

export const policyOf = (p) => p || TRUST_POLICY_DEFAULT;
export function levelOf(g, policy = TRUST_POLICY_DEFAULT) {
  for (const l of [...policy.levels].sort((a, b) => b.min - a.min)) if (g >= l.min) return l.key;
  return 'low';
}
/** 서버 기록이 아직 없는 새 회원은 기본 시작 점수로 보여 준다(서버 정산이 실제 기록을 만들 때까지의 표시용). */
export function trustView(raw, policy) {
  const p = policyOf(policy); const g = Number.isFinite(raw?.g) ? raw.g : p.initGood;
  return { g, lv: raw?.lv || levelOf(g, p), init: Boolean(raw), vp: raw?.vp === true, vh: raw?.vh === true, verified: raw?.vp === true || raw?.vh === true, res: activeRes(raw?.res) };
}
/** 만료된 제한은 없는 것으로 본다(서버·규칙도 같은 기준). */
export function activeRes(res, now = Date.now()) {
  if (!res || !res.s) return null; if (res.until && res.until <= now) return null; return res;
}
/** 공개 배지: 등급 배지 + (인증 시) 인증 배지. 제한/경고 정보는 공개 배지에 절대 포함되지 않는다. */
export const badgeKey = (lv) => ({ excellent: 'excellent', good: 'trusted', normal: 'normal', caution: 'caution', low: 'caution' }[lv] || 'normal');
export const canMessage = (res) => !res || !['muted', 'suspended', 'banned'].includes(res.s);

/** 알림 한 줄(토스트/목록). 서버가 보낸 템플릿 문구(tpl)가 있으면 그것을 우선한다. 신고자 정보는 어떤 알림에도 없다. */
export function noteText(n, t) {
  if (n.tpl) return n.tpl;
  const p = Number(n.p) || 0;
  switch (n.k) {
    case 'reward': return t('tn.reward', { p: p > 0 ? `+${p}` : p, what: t(`tn.kind.${n.kind}`) });
    case 'award': return t('tn.award', { p: `+${p}` });
    case 'deduct': return t('tn.deduct', { p });
    case 'warn': return t('tn.warn', { p, vt: t(`tn.vt.${n.vt}`) });
    case 'warn1': return t('tn.warn1', { pts: n.pts });
    case 'warnReversed': return t('tn.warnReversed');
    case 'restrict': return t(`tn.restrict.${n.s}`, { until: n.until ? new Date(n.until).toLocaleString() : '' });
    case 'restrictEnd': return t('tn.restrictEnd');
    case 'appeal': return t(n.s === 'approved' ? 'tn.appealOk' : 'tn.appealNo');
    default: return t('tn.other');
  }
}
/** 제한 설명(내 평판 화면·채팅 입력 차단 안내) */
export function restrictionText(res, t) {
  if (!res) return '';
  const until = res.until ? new Date(res.until).toLocaleString() : t('trust.res.untilReview');
  return t(`trust.res.${res.s}`, { until });
}
