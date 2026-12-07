import './_ko.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { normFs, FONT_SIZES } from '../../src/js/ui/display.js';
test('글자 크기 값 검증', () => {
  assert.deepEqual(FONT_SIZES, ['md', 'lg', 'xl']);
  assert.equal(normFs('xl'), 'xl'); assert.equal(normFs('huge'), 'md'); assert.equal(normFs(undefined), 'md');
});
