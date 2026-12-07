# v3.17.0 — 아이디만으로 로그인(회원가입 때 만든 아이디 → 이메일 조회 → 로그인)이 로그인 화면으로 튕기던 문제.
# Firebase SDK 를 가짜 모듈로 바꿔 끼워 실제 firebase.js 백엔드를 실행한다.
# 가짜 SDK 는 실제 SDK 동작을 따른다: deleteUser(u) 는 대상이 현재 사용자가 아니어도 auth.signOut() 까지 수행한다.
import sys, json
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:5173/?demo=1&member=1'
fails = []
def check(name, ok, info=''):
    print(('PASS ' if ok else 'FAIL ') + name, info)
    if not ok: fails.append(name)

APP = "export const initializeApp = () => ({});"
AUTH = """
const st = window.__fa = window.__fa || { cur: null, ls: new Set(), log: [] };
const fire = () => { const u = st.cur; setTimeout(() => st.ls.forEach((cb) => cb(u)), 0); };
export const getAuth = () => ({ get currentUser() { return st.cur; } });
export const onAuthStateChanged = (a, cb) => { st.ls.add(cb); setTimeout(() => cb(st.cur), 0); return () => st.ls.delete(cb); };
export const signInAnonymously = async () => { st.cur = { uid: 'anon' + (st.n = (st.n || 0) + 1), isAnonymous: true, email: null }; st.log.push('anon'); fire(); };
export const signInWithEmailAndPassword = async (a, email, pw) => {
  if (email === 'sodapam@tdl.co.kr' && pw === 'Kit107669!') { st.cur = { uid: 'u1', isAnonymous: false, email }; st.log.push('login'); fire(); return; }
  throw Object.assign(new Error('bad'), { code: 'auth/invalid-credential' });
};
export const signOut = async () => { st.cur = null; st.log.push('signOut'); fire(); };
export const deleteUser = async (u) => { st.log.push('deleteUser:' + u.uid); await signOut(); }; // 실제 SDK: 삭제 후 auth.signOut() 호출
export class GoogleAuthProvider {}
export const EmailAuthProvider = { credential: () => ({}) };
export const linkWithCredential = async () => {};
export const sendPasswordResetEmail = async () => {};
export const signInWithPopup = async () => {};
"""
DB = """
const DATA = { 'loginIds/sodapam': { u: 'u1', e: 'sodapam@tdl.co.kr' } };
export const getDatabase = () => ({});
export const ref = (db, p) => ({ p });
export const get = async (r) => ({ exists: () => r.p in DATA, val: () => DATA[r.p] });
export const serverTimestamp = () => 0;
export const update = async () => {}; export const set = async () => {}; export const remove = async () => {};
export const onValue = () => () => {}; export const onChildAdded = () => () => {}; export const query = (r) => r; export const orderByChild = () => ({});
export const equalTo = () => ({}); export const startAt = () => ({}); export const endAt = () => ({}); export const orderByKey = () => ({});
export const limitToLast = () => ({}); export const limitToFirst = () => ({}); export const push = () => ({ key: 'k' }); export const onDisconnect = () => ({ set() {}, remove() {}, cancel() {} });
export const runTransaction = async () => {}; export const child = (r) => r; export const off = () => {}; export const orderByValue = () => ({});
"""

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page()
    mods = {'firebase-app.js': APP, 'firebase-auth.js': AUTH, 'firebase-database.js': DB}
    def handle(route):
        name = route.request.url.rsplit('/', 1)[-1]
        route.fulfill(status=200, content_type='application/javascript', headers={'access-control-allow-origin': '*'}, body=mods.get(name, ''))
    pg.route('https://www.gstatic.com/firebasejs/**', handle)
    pg.goto(BASE + "?member=1"); pg.wait_for_timeout(500)

    def run(idv, pw):
        return pg.evaluate("""async ([idv, pw]) => {
          const m = await import('/src/js/services/backend/firebase.js');
          await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js'); // 가짜 SDK 상태 객체 생성
          Object.assign(window.__fa, { cur: null, log: [] }); window.__fa.ls.clear();
          const be = await m.createFirebaseBackend();
          const seen = []; be.onAuth((u) => seen.push(u ? u.uid : null));
          await new Promise((r) => setTimeout(r, 30));
          const n0 = seen.length; let err = null;
          try { await be.signInWithId(idv, pw); } catch (e) { err = e.code || String(e); }
          await new Promise((r) => setTimeout(r, 150));
          return { err, cur: window.__fa.cur && window.__fa.cur.uid, seen: seen.slice(n0), log: window.__fa.log };
        }""", [idv, pw])

    r = run('sodapam', 'Kit107669!')
    check('아이디 로그인 성공 후에도 로그인 상태 유지', r['err'] is None and r['cur'] == 'u1', json.dumps(r))
    check('앱에는 중간 상태(익명/로그아웃) 이벤트가 전달되지 않고 u1 만 전달', set(r['seen']) == {'u1'}, json.dumps(r['seen']))
    r = run('SodaPam', 'Kit107669!')
    check('아이디 대소문자 무관', r['err'] is None and r['cur'] == 'u1', json.dumps(r))
    r = run('sodapam@tdl.co.kr', 'Kit107669!')
    check('이메일 로그인(회귀)', r['err'] is None and r['cur'] == 'u1', json.dumps(r))
    r = run('sodapam', 'wrong')
    check('비밀번호 오류: 에러 + 임시 세션 정리', r['err'] == 'auth/invalid-credential' and r['cur'] is None, json.dumps(r))
    r = run('nobody', 'x')
    check('없는 아이디: 같은 에러(계정 열거 방지) + 세션 정리', r['err'] == 'auth/invalid-credential' and r['cur'] is None, json.dumps(r))
    b.close()
print('\nFAILED:', fails) if fails else print('\nALL PASS')
sys.exit(1 if fails else 0)
