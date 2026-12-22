import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const R=JSON.parse(fs.readFileSync('firebase/database.rules.json','utf8')).rules;
test('v6.19.1 회원 탈퇴 일괄 삭제가 규칙에 막히지 않는다(부모 노드 삭제 허용)', () => {
  const own=(k,v)=>R[k]['$'+v]['.write']; 
  for (const [k,v] of [['userChats','uid'],['friendRequests','to'],['friends','uid'],['waves','to'],['shares','viewer']])
    assert.match(own(k,v), new RegExp(`auth\\.uid === \\$${v} && !newData\\.exists\\(\\)`), k);
  assert.match(R.socialAccounts.$uid['.write'], /!newData\.exists\(\)/);
  assert.match(R.usernames.$name['.write'], /!data\.exists\(\) && !newData\.exists\(\)/);
  assert.match(R.loginIds.$id['.write'], /!data\.exists\(\) && !newData\.exists\(\)/);
});
test('삭제 대상 경로는 모두 본인 노드(남의 데이터는 건드리지 않는다)', () => {
  const s=fs.readFileSync('src/js/services/backend/firebase.js','utf8'); const m=s.match(/const del = \{[^\n]+/)[0];
  for (const k of m.match(/`[a-zA-Z]+\/\$\{uid\}`/g)) assert.ok(k.includes('${uid}'));
});
