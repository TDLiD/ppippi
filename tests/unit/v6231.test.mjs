// v6.23.1 — 자동 회전 화면 깜빡임 제거 + 대시보드 안개 효과
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const rd = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const css = rd('src/css/deck.css'); const js = rd('src/js/ui/deck.js');

test('공통 등장 효과(rise-in)가 덱 화면에서 다시 재생되지 않는다', () => {
  assert.match(rd('src/css/premium.css'), /\.page > \*, .*animation: rise-in/); // 이 규칙이 있는 한 아래 해제가 필요하다
  assert.match(css, /\.deck\.page \.deck-slide,[^{]*\.deck\.page \.deck-slide > \* \{ animation: none; \}/);
  assert.match(css, /\.deck\.deck-neon \.deck-scroll > \.in-up \{[^}]*dkWipeInUp/); assert.match(css, /\.deck\.deck-mist \.deck-scroll > \.in-up,[^{]*\{[^}]*dkMistIn/); // 해제 규칙과 같은 우선순위, 뒤에 위치
  assert.ok(css.indexOf('.deck.page .deck-slide,') < css.indexOf('.deck.deck-neon .deck-scroll > .in-up'));
});
test('전환은 애니메이션이 실제로 끝난 뒤 정리하고, 다음 화면 사진은 미리 받는다', () => {
  assert.match(js, /addEventListener\('animationend', end\)/); assert.match(js, /m\.loading = 'eager'/);
});
