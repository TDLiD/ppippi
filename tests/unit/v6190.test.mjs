import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const r=(p)=>fs.readFileSync(p,'utf8');
test('v6.19.0 회원 탈퇴 본인 확인',()=>{
  const f=r('src/js/services/backend/firebase.js');
  assert.match(f,/reauthKind\(\)/); assert.match(f,/reauthenticateWithCredential\(u, A\.EmailAuthProvider\.credential\(u\.email, password\)\)/);
  assert.match(f,/reauthenticateWithPopup\(u, new A\.FacebookAuthProvider/); assert.match(f,/reauthAt/);
  const p=r('src/js/ui/views/profile.js'); assert.match(p,/promptSheet\(\{[^}]*type: 'password'/); assert.match(p,/actions\.reauth\(/);
  assert.ok(p.indexOf("actions.reauth(")<p.indexOf("actions.deleteMyData()", p.indexOf("actions.reauth(")), '재인증 후에 삭제');
  assert.match(r('src/js/ui/sheet.js'),/isPw/); assert.match(r('src/js/services/backend/demo.js'),/reauthKind/);
  for (const l of ['ko','en','id','ja','zh']) { const s=r(`src/js/i18n/${l}.js`); for (const k of ['prof.deleteGo','prof.deletePwTitle','prof.deletePwMsg','err.reauthPw','err.reauthCancel','err.reauthFail','err.reauthMismatch']) assert.ok(s.includes(`"${k}"`),`${l} ${k}`); }
  const lg=r('src/js/config/legal.js'); assert.match(lg,/회원 탈퇴\(내 데이터 삭제\)/); assert.match(lg,/Delete account \(delete my data\)/);
});
test('비밀번호를 로그·저장하지 않는다',()=>{ for (const f of ['src/js/core/app.js','src/js/ui/views/profile.js']) { const s=r(f); assert.doesNotMatch(s,/console\.\w+\([^)]*\bpw\b/); assert.doesNotMatch(s,/save\([^)]*password/i); } });
