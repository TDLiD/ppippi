// v6.14.9 — 소개 화면 '그 거리' 그림·기능 바 스타일 + 영상 전체 화면 닫은 뒤 화면 복구
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const css = readFileSync(new URL('../../src/css/landing.css', import.meta.url), 'utf8');
const bgm = readFileSync(new URL('../../src/js/ui/components/bgm.js', import.meta.url), 'utf8');

// v6.20.6: .pstreet/.fbar(소개 하단 영역)는 4단계 3D 카드(.steps)로 대체되어 해당 CSS 테스트를 제거했다.
test('영상 전체 화면을 닫으면 스크롤·크기를 다시 맞춘다', () => {
  for (const k of ['fullscreenchange', 'webkitfullscreenchange', 'webkitendfullscreen', 'scrollTo(0, 0)', "new Event('resize')"]) assert.ok(bgm.includes(k), k);
  assert.match(bgm, /removeEventListener\('fullscreenchange', onFs\)/); // destroy 에서 해제
});
