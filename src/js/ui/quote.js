// 상단바 요일별 '친구' 글귀: 기기 현지 요일(일=0 … 토=6)로 quote.N 사전 키를 고른다. 글이 칸보다 길면 천천히 좌우로 흐른다(모션 줄이기 설정이면 … 으로 줄임).
import { t } from '../i18n/index.js';

/** 요일 번호(0=일 … 6=토) → 사전 키 */
export const quoteKey = (date = new Date()) => `quote.${date.getDay()}`;
export const quoteOfDay = (date = new Date()) => t(quoteKey(date));

export function initTopQuote(el, now = () => new Date()) {
  if (!el) return () => {};
  let day = -1; let text = '';
  const span = document.createElement('span'); el.replaceChildren(span);
  const fit = () => { // 칸보다 길 때만 흐르게 한다
    el.classList.remove('run'); el.style.removeProperty('--d'); el.style.removeProperty('--dur');
    const over = span.scrollWidth - el.clientWidth;
    if (over > 4) { el.style.setProperty('--d', `-${Math.ceil(over + 8)}px`); el.style.setProperty('--dur', `${Math.max(8, Math.round(over / 14) + 6)}s`); el.classList.add('run'); }
  };
  const paint = () => {
    const d = now(); if (d.getDay() === day) return; day = d.getDay();
    text = quoteOfDay(d); span.textContent = text; el.title = text; el.setAttribute('aria-label', text); requestAnimationFrame(fit);
  };
  paint();
  const onResize = () => fit();
  addEventListener('resize', onResize);
  // 부팅 뒤 언어 버튼·내 칩·로그아웃 버튼이 생기며 칸 폭이 바뀌어도 다시 맞춘다(칸의 폭은 글 길이와 무관하므로 되먹임 없음)
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => requestAnimationFrame(fit)) : null; ro?.observe(el); document.addEventListener('visibilitychange', paint);
  const timer = setInterval(paint, 10 * 60 * 1000); // 자정을 넘기면 다음 요일 글귀로
  if (document.fonts?.ready) document.fonts.ready.then(fit).catch(() => {});
  return () => { ro?.disconnect(); clearInterval(timer); removeEventListener('resize', onResize); document.removeEventListener('visibilitychange', paint); };
}
