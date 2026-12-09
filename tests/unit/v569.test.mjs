// v5.6.9: 처음 접속 기본 언어 = 접속 지역 기준(인니 id · 한국 ko · 그 외 en)
import test from 'node:test';
import assert from 'node:assert/strict';
import { regionLang } from '../../src/js/i18n/index.js';

test('인도네시아 시간대(WIB/WITA/WIT) → id', () => {
  for (const tz of ['Asia/Jakarta', 'Asia/Pontianak', 'Asia/Makassar', 'Asia/Jayapura']) assert.equal(regionLang(tz, 'en-US'), 'id', tz);
});
test('한국 시간대 → ko', () => assert.equal(regionLang('Asia/Seoul', 'en-US'), 'ko'));
test('그 밖의 지역은 브라우저 언어와 상관없이 en', () => {
  for (const [tz, nav] of [['America/New_York', 'en-US'], ['Asia/Tokyo', 'ja-JP'], ['Asia/Shanghai', 'zh-CN'], ['Asia/Singapore', 'en-SG'], ['Europe/Paris', 'ko-KR'], ['Australia/Sydney', 'id-ID']]) assert.equal(regionLang(tz, nav), 'en', `${tz} ${nav}`);
});
test('시간대를 알 수 없을 때만 브라우저 언어(id/ko)로 판단, 그 외 en', () => {
  assert.equal(regionLang('', 'id-ID'), 'id'); assert.equal(regionLang('', 'ko-KR'), 'ko'); assert.equal(regionLang('', 'ja-JP'), 'en'); assert.equal(regionLang(undefined, undefined), 'en');
});
