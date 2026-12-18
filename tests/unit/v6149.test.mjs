// v6.14.9 — 소개 화면 '그 거리' 그림·기능 바 스타일 + 영상 전체 화면 닫은 뒤 화면 복구
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const css = readFileSync(new URL('../../src/css/landing.css', import.meta.url), 'utf8');
const bgm = readFileSync(new URL('../../src/js/ui/components/bgm.js', import.meta.url), 'utf8');

test('.pstreet 은 높이가 제한되고 grid-area street 에 놓인다', () => {
  const m = css.match(/\.page\.welcome \.pstreet \{([^}]*)\}/);
  assert.ok(m, '.pstreet 기본 규칙');
  assert.match(m[1], /grid-area:\s*street/);
  assert.match(m[1], /aspect-ratio/);
  assert.match(m[1], /max-height/);
  assert.match(css, /\.pstreet img \{[^}]*object-fit:\s*cover/);
});
test('.fbar 도 목록 점 없이 grid-area fbar 에 놓인다', () => {
  const m = css.match(/\.page\.welcome \.fbar \{([^}]*)\}/);
  assert.ok(m); assert.match(m[1], /grid-area:\s*fbar/); assert.match(m[1], /list-style:\s*none/);
});
test('영상 전체 화면을 닫으면 스크롤·크기를 다시 맞춘다', () => {
  for (const k of ['fullscreenchange', 'webkitfullscreenchange', 'webkitendfullscreen', 'scrollTo(0, 0)', "new Event('resize')"]) assert.ok(bgm.includes(k), k);
  assert.match(bgm, /removeEventListener\('fullscreenchange', onFs\)/); // destroy 에서 해제
});
