import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const f=fs.readFileSync('src/js/ui/components/profile-form.js','utf8'), p=fs.readFileSync('src/js/ui/views/profile.js','utf8');
test('v6.17.1 paste 리스너 누수 수정',()=>{ assert.match(f,/activePaste/); assert.match(f,/form\._destroy/); assert.match(f,/removeEventListener\('paste'/); assert.match(p,/profForm\._destroy\?\.\(\)/); });
