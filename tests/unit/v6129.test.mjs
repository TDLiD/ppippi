import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { wxScene, wxKind } from '../../src/js/ui/weather-fx.js';
const rd = (p) => fs.readFileSync(p, 'utf8');
test('장면 판정: 맑음(낮/밤/폭염)·비·천둥·눈·흐림·안개', () => {
  assert.equal(wxScene({ code: 0, day: 1, temp: 24 }), 'sun'); assert.equal(wxScene({ code: 1, day: 1, temp: 33 }), 'hot'); assert.equal(wxScene({ code: 0, day: 0, temp: 20 }), 'night');
  assert.equal(wxScene({ code: 61, day: 1 }), 'rain'); assert.equal(wxScene({ code: 96, day: 0 }), 'storm'); assert.equal(wxScene({ code: 73 }), 'snow'); assert.equal(wxScene({ code: 3 }), 'cloud'); assert.equal(wxScene({ code: 45 }), 'fog');
  assert.equal(wxScene(null), ''); assert.equal(wxScene({ code: 'x' }), ''); assert.equal(wxKind(0), '');
});
test('메인·대시보드·대화방 연결, 안드로이드 대비(lite 무시·수동 켜기)', () => {
  assert.match(rd('src/js/ui/views/welcome.js'), /mountWeatherFx\(root, \{[^}]*fixed: true/); assert.match(rd('src/js/ui/views/dashboard.js'), /mountWeatherFx\(root, \{[^}]*fixed: true/);
  const w = rd('src/js/ui/weather-fx.js'); assert.ok(!/classList\.contains\('lite'\)\) return/.test(w)); assert.match(w, /ppippi\.wx/); assert.match(w, /soft/);
  assert.match(rd('src/js/ui/views/chat.js'), /toggleWx/);
});
test('날씨 효과 문구 5개 언어', () => { for (const l of ['ko', 'en', 'id', 'ja', 'zh']) { const s = rd(`src/js/i18n/${l}.js`); for (const k of ['wx.off', 'wx.on', 'wx.offDone', 'wx.onDone']) assert.ok(s.includes(`"${k}"`), `${l}:${k}`); } });
