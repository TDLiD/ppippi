// 큰 글씨 · 간단 모드 (v3.22.0). 설정은 이 기기(prefs)에 저장되고 <html data-fs data-simple> 로 반영된다.
import { load, save } from '../utils/storage.js';

export const FONT_SIZES = ['md', 'lg', 'xl'];
export const normFs = (v) => (FONT_SIZES.includes(v) ? v : 'md');

export function applyDisplay(root = document.documentElement) {
  const p = load('prefs', {});
  const fs = normFs(p.fs);
  if (fs === 'md') delete root.dataset.fs; else root.dataset.fs = fs;
  if (p.simple === true) root.dataset.simple = '1'; else delete root.dataset.simple;
}
export function setDisplay(patch) {
  const p = load('prefs', {});
  const next = { ...p };
  if ('fs' in patch) next.fs = normFs(patch.fs);
  if ('simple' in patch) next.simple = patch.simple === true;
  save('prefs', next);
  applyDisplay();
}
