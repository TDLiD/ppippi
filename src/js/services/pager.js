// PPIPPI Pager Message (v6.10.0): 추억의 삐삐처럼 숫자로 호출을 보낸다.
// 별도 서버·규칙 변경 없이 기존 채팅 메시지 한 줄(`📟7942`)로 전달하고, 받는 쪽 화면에서만 삐삐 모양으로 그린다(스티커와 같은 방식).
// 숫자는 최대 8자리 — 신규 계정이 막히는 '연락처 형태(숫자 9자리 이상)' 검사에 걸리지 않게 한다.
export const PAGER_PREFIX = '📟';
export const PAGER_MAX = 8;
/** 추억의 숫자 코드(뜻은 i18n 키 pager.c<번호>) */
export const PAGER_CODES = [
  { n: '8282', k: 'pager.c8282' },
  { n: '1004', k: 'pager.c1004' },
  { n: '7942', k: 'pager.c7942' },
  { n: '1010235', k: 'pager.c1010235' },
];
export const cleanDigits = (v) => String(v ?? '').replace(/\D/g, '').slice(0, PAGER_MAX);
export const encodePager = (d) => { const s = cleanDigits(d); return s ? `${PAGER_PREFIX}${s}` : ''; };
/** 삐삐 메시지면 숫자 문자열, 아니면 '' */
export const parsePager = (text) => { const m = /^📟(\d{1,8})$/.exec(String(text ?? '').trim()); return m ? m[1] : ''; };
export const meaningKey = (d) => PAGER_CODES.find((c) => c.n === d)?.k || '';
/** 표시용: 4자리 앞뒤로 하이픈(7942-8282 처럼) */
export const spaced = (d) => (d.length > 4 ? `${d.slice(0, d.length - 4)}-${d.slice(-4)}` : d);

let ctx = null;
/** 받았을 때: 진동 + 짧은 삐삐 소리(브라우저가 막으면 조용히 건너뜀). 이 기기에서 끄려면 localStorage ppippi.pagerSound = '0' */
export function pagerAlert() {
  try { if (localStorage.getItem('ppippi.pagerSound') === '0') return; } catch { /* 저장소 사용 불가: 기본값 사용 */ }
  try { navigator.vibrate?.([150, 90, 150, 90, 250]); } catch { /* 미지원 */ }
  try {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = ctx || new AC();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const t0 = ctx.currentTime;
    [0, 0.22, 0.44].forEach((dt) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'square'; o.frequency.value = 1760; g.gain.setValueAtTime(0.0001, t0 + dt); g.gain.exponentialRampToValueAtTime(0.12, t0 + dt + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.16);
      o.connect(g).connect(ctx.destination); o.start(t0 + dt); o.stop(t0 + dt + 0.18);
    });
  } catch { /* 소리 재생 불가 */ }
}
