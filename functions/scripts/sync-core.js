#!/usr/bin/env node
'use strict';
// 서버 코어(functions/lib/admin-core.js)를 브라우저 직접 모드용 사본(src/js/ui/admin/vendor/admin-core.src.txt)으로 복사한다. 코어를 고치면 반드시 실행(테스트가 불일치를 잡는다).
const fs = require('fs'); const path = require('path');
const from = path.join(__dirname, '../lib/admin-core.js'); const to = path.join(__dirname, '../../src/js/ui/admin/vendor/admin-core.src.txt');
fs.copyFileSync(from, to); console.log('복사 완료 →', to);
const from2 = path.join(__dirname, '../lib/trust-core.js'); const to2 = path.join(__dirname, '../../src/js/ui/admin/vendor/trust-core.src.txt');
fs.copyFileSync(from2, to2); console.log('복사 완료 →', to2);
