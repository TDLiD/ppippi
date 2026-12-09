// 회원 신뢰·평판 시스템의 '표시용' 기본값. 실제 값은 서버가 trustPolicy 에서 정하고(관리자가 변경 가능), 점수 계산은 전부 서버가 한다.
// 이 파일은 정책을 아직 못 읽었을 때의 안내 문구용이며, 서버 기본값과 같은지 테스트(tests/unit/v560.test.mjs)가 검사한다.
export const TRUST_POLICY_DEFAULT = {
  initGood: 50, maxGood: 100, showGood: true,
  rewards: { phone: 10, photo: 10, profile: 5, review: 3, friend: 2, fbMutual: 2, fbMeet: 3, t30: 5, t90: 5 },
  limits: { dailyCap: 3, monthlyCap: 10, pairDays: 30, minAgeDays: 1, massReports: 5 },
  warn: { inappropriate: 5, spam: 10, misleading: 15, fake: 20, harass: 20, fraud: 30, sexual: 40, threat: 40, safety: 0 },
  tiers: [{ key: 'normal', min: 0 }, { key: 'w1', min: 10 }, { key: 'w2', min: 20 }, { key: 'hr', min: 30 }, { key: 'sr', min: 40 }, { key: 'crit', min: 50 }],
  levels: [{ key: 'excellent', min: 90 }, { key: 'good', min: 75 }, { key: 'normal', min: 50 }, { key: 'caution', min: 30 }, { key: 'low', min: 0 }],
  decayDays: 180, severeDecayDays: 365, severeSuspendHours: 72, appealDays: 14,
};
export const TRUST_LEVEL_KEYS = ['excellent', 'good', 'normal', 'caution', 'low'];
export const FEEDBACK_CATS = ['friendly', 'honest', 'comm', 'respect', 'reliable', 'positive', 'meet'];
// 신고 카테고리(서버에는 이 id 가 저장된다). 예전 id 'profile' 은 'fake' 와 같은 취급.
export const REPORT_CATS = ['fake', 'impersonate', 'spam', 'unwanted', 'harass', 'inappropriate', 'scam', 'threat', 'sexual', 'suspicious', 'other'];
