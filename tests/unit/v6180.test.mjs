import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const r=(p)=>fs.readFileSync(p,'utf8');
test('v6.18.0 Facebook 로그인',()=>{
  assert.match(r('src/js/services/backend/firebase.js'),/signInFacebook[\s\S]{0,200}FacebookAuthProvider/);
  assert.match(r('src/js/services/backend/demo.js'),/signInFacebook/);
  assert.match(r('src/js/core/app.js'),/signInFacebook\(\)/);
  assert.match(r('src/js/ui/views/welcome.js'),/btn-fb/);
  for (const l of ['ko','en','id','ja','zh']) { const s=r(`src/js/i18n/${l}.js`); for (const k of ['wel.facebook','err.signin.other','err.signin.off']) assert.ok(s.includes(`"${k}"`),`${l} ${k}`); }
});
test('시크릿·키가 코드에 없다',()=>{ for (const f of ['src/js/services/backend/firebase.js','src/js/ui/views/welcome.js','src/js/core/app.js']) assert.doesNotMatch(r(f),/app_?secret|1746117377246756/i); });
test('v6.18.1 중복 팝업 방지·Google 로그인 시 Facebook 연결',()=>{
  assert.match(r('src/js/core/app.js'),/socialBusy/);
  assert.match(r('src/js/services/backend/firebase.js'),/pendingFb[\s\S]{0,600}linkWithCredential/);
});
test('v6.18.2 닫기 버튼이 있는 안내(toast ms=0)',()=>{
  assert.match(r('src/js/ui/toast.js'),/toast-x/); assert.match(r('src/js/ui/toast.js'),/sticky/);
  assert.match(r('src/js/core/app.js'),/'error', 0\)/);
});
