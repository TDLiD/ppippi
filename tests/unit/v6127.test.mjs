import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { wxKind } from '../../src/js/ui/weather-fx.js';
import { hasContactInfo } from '../../src/js/services/msgguard.js';
const rd = (p) => fs.readFileSync(p, 'utf8');
test('WMO 코드 → 효과 종류', () => {
  assert.equal(wxKind(0), ''); assert.equal(wxKind(1), ''); assert.equal(wxKind(3), 'cloud'); assert.equal(wxKind(45), 'fog'); assert.equal(wxKind(61), 'rain'); assert.equal(wxKind(81), 'rain');
  assert.equal(wxKind(73), 'snow'); assert.equal(wxKind(95), 'storm'); assert.equal(wxKind('x'), ''); assert.equal(wxKind(undefined), '');
});
test('만남 제안 본문은 연락처 패턴에 걸리지 않는다(가입 24시간 이내 계정 전송 거부 방지)', () => {
  const dt = new Date(2026, 11, 16, 16, 0); const p2 = (n) => String(n).padStart(2, '0');
  const text = `📅 ${p2(dt.getMonth() + 1)}/${p2(dt.getDate())} ${p2(dt.getHours())}:${p2(dt.getMinutes())}`;
  assert.equal(hasContactInfo(text), false, text); assert.equal(hasContactInfo('📅 2026-12-16 16:00 · 스타벅스'), true); // 예전 형식은 걸렸다
  assert.match(rd('src/js/services/backend/firebase.js'), /getMonth\(\) \+ 1\)\}\/\$\{p2\(dt\.getDate/);
});
test('삐삐 시트: 터치 기기 자동 포커스 없음 + 목록 스크롤 CSS', () => {
  const js = rd('src/js/ui/components/pager-sheet.js'); assert.match(js, /pointer: coarse/); assert.ok(!/paint\(\); input\.focus\(\)/.test(js));
  const css = rd('src/css/components.css'); assert.match(css, /\.pager-sheet \.pg-codes \{ max-height: 34dvh; overflow-y: auto/); assert.match(css, /\.pager-sheet \.sheet-body \{ max-height: min\(86dvh/);
});
test('채팅: 말풍선 옆 프로필·그룹 참여자 스택·날씨 레이어 연결', () => {
  const c = rd('src/js/ui/views/chat.js'); assert.match(c, /member-stack/); assert.match(c, /msg-av/); assert.match(c, /mountWeatherFx\(msgsWrap/); assert.match(c, /has-av/);
  assert.match(rd('src/js/services/backend/firebase.js'), /async getCards\(uids\)/); assert.match(rd('src/js/services/backend/firebase.js'), /\^\[A-Za-z0-9_-\]\{6,40\}\$/);
});
test('프로필 사진 붙여넣기: 이미지 파일일 때만 처리', () => {
  const s = rd('src/js/ui/components/profile-form.js'); assert.match(s, /addEventListener\('paste', onPaste\)/); assert.match(s, /\^image\\\//); assert.match(s, /pasted && bad === 'size'/);
});
