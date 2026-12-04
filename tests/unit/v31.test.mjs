import './_ko.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { passesFilters, DEFAULT_FILTERS, isDefaultFilters } from '../../src/js/services/filters.js';
import { createPresence } from '../../src/js/services/presence.js';
import { createStore } from '../../src/js/core/store.js';

const now = 1_000_000_000;
const u = { t: now - 60_000, l: 'ko,en', i: 'cafe,run', s: 'coffee', sx: now + 1000 };

test('필터: 기본값은 모두 통과', () => {
  assert.ok(isDefaultFilters(DEFAULT_FILTERS));
  assert.ok(passesFilters(u, DEFAULT_FILTERS, now));
});
test('필터: 활동 시간/언어/관심사/활동 상태', () => {
  assert.ok(passesFilters(u, { ...DEFAULT_FILTERS, fresh: 'live' }, now));
  assert.ok(!passesFilters({ ...u, t: now - 10 * 60_000 }, { ...DEFAULT_FILTERS, fresh: 'live' }, now));
  assert.ok(passesFilters({ ...u, t: now - 10 * 60_000 }, { ...DEFAULT_FILTERS, fresh: 'recent' }, now));
  assert.ok(!passesFilters({ ...u, t: now - 20 * 60_000 }, { ...DEFAULT_FILTERS, fresh: 'recent' }, now));
  assert.ok(passesFilters(u, { ...DEFAULT_FILTERS, lang: 'en' }, now));
  assert.ok(!passesFilters(u, { ...DEFAULT_FILTERS, lang: 'ja' }, now));
  assert.ok(!passesFilters(u, { ...DEFAULT_FILTERS, lang: 'e' }, now), '부분 일치 금지');
  assert.ok(passesFilters(u, { ...DEFAULT_FILTERS, interest: 'run' }, now));
  assert.ok(!passesFilters(u, { ...DEFAULT_FILTERS, interest: 'gym' }, now));
  assert.ok(passesFilters(u, { ...DEFAULT_FILTERS, active: true }, now));
  assert.ok(!passesFilters({ ...u, sx: now - 1 }, { ...DEFAULT_FILTERS, active: true }, now), '만료된 상태는 활동 중이 아님');
  assert.ok(!passesFilters({ ...u, s: '' }, { ...DEFAULT_FILTERS, active: true }, now));
});

// 2.2 수동 위치는 실제 위치로 게시되지 않는다
test('presence: 수동(manual) 위치는 게시하지 않고, GPS 로 바뀌면 게시', async () => {
  globalThis.document = { hidden: false, addEventListener() {}, removeEventListener() {} };
  const published = []; const removed = [];
  const backend = { publishLocation: async (uid, g) => published.push(g), removeLocation: async (uid) => removed.push(uid) };
  const store = createStore({ me: { lat: -6.2, lng: 106.8, source: 'manual' }, user: { uid: 'u1' }, profile: { n: 'A', e: '🙂' }, visible: true });
  const p = createPresence({ backend, store });
  p.start();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(published.length, 0, '수동 위치 게시 금지');
  store.set({ me: { lat: -6.2, lng: 106.8, source: 'gps' } });
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(published.length, 1, 'GPS 는 게시');
  store.set({ me: { lat: -6.25, lng: 106.9, source: 'manual' } });
  await new Promise((r) => setTimeout(r, 30));
  assert.deepEqual(removed, ['u1'], '수동 전환 시 기존 게시 위치 삭제');
  p.stop();
});

import { isAvatarCode, parseAvatar, buildAvatarCode, randomAvatarCode, avatarSvg, avatarText } from '../../src/js/ui/avatar.js';
test('아바타: 코드 검증/왕복/렌더', () => {
  assert.ok(isAvatarCode('a231403'));
  for (const bad of ['', '😀', 'a23140', 'a2314030', '<svg onload=x>', 'b231405', null]) assert.ok(!isAvatarCode(bad), String(bad));
  assert.equal(buildAvatarCode(parseAvatar('a231403')), 'a231403');
  assert.ok('a231403'.length <= 8, '규칙의 e 길이 한도(8) 이내');
  for (let i = 0; i < 200; i++) assert.ok(isAvatarCode(randomAvatarCode()));
  const svg = avatarSvg('a231403');
  assert.ok(svg.startsWith('<svg') && svg.includes('radialGradient'));
  assert.notEqual(svg.match(/id="(av\d+)c"/)[1], avatarSvg('a231403').match(/id="(av\d+)c"/)[1], '인스턴스마다 gradient id 가 달라야 충돌하지 않음');
  assert.equal(avatarSvg('<script>'), '', '잘못된 코드는 렌더하지 않음(주입 방지)');
  assert.equal(avatarText('a231403'), ''); assert.equal(avatarText('😀'), '😀');
});
