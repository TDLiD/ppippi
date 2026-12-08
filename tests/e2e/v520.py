# v5.2.0 — 브라우저 직접 모드: 코어 로딩(fetch+Function)·동기 sha256·login 화면(이메일) 검증. 실제 Firebase 로그인은 샌드박스에서 불가(미검증).
import sys
from playwright.sync_api import sync_playwright
ok = True
def chk(n, c):
    global ok; print(('PASS ' if c else 'FAIL ') + n); ok = ok and bool(c)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:5173/index.html'); pg.wait_for_timeout(500)
    r = pg.evaluate("""async () => { const m = await import('/src/js/ui/admin/browser-api.js'); const c = await m.loadCore();
      const pw = c.randomPassword(); return { h: c.sha256(' Hello '), keys: Object.keys(c).length, pwok: !c.passwordProblem(pw, {}), role: c.ROLE_RANK.super }; }""")
    chk('코어가 브라우저에서 로드됨', r['keys'] > 5 and r['role'] == 3)
    import hashlib
    chk('브라우저 sha256 == Python sha256', r['h'] == hashlib.sha256(b'hello').hexdigest())
    chk('브라우저 randomPassword 가 정책 통과', r['pwok'])
    # 로그인 화면: 샌드박스는 gstatic(Firebase SDK)이 막혀 실제 로그인은 불가 → 가짜 api(transport=browser)로 화면만 검증
    r2 = pg.evaluate("""async () => { const { mountLogin } = await import('/src/js/ui/admin/login.js'); const root = document.createElement('div'); document.body.append(root);
      const calls = []; const api = { transport: 'browser', mode: 'live', signIn: async (e, p) => { calls.push(e); throw Object.assign(new Error('BAD_CREDENTIALS')); }, recover: async () => {}, signOut: async () => {}, changePassword: async () => {} };
      mountLogin(root, api); const inp = root.querySelector('input[name=username]'); const t1 = root.innerText;
      inp.value = 'Boss@Example.com'; root.querySelector('input[type=password]').value = 'x'; root.querySelector('form').requestSubmit(); await new Promise((r) => setTimeout(r, 200));
      const t2 = root.innerText; mountLogin(root, api, { step: 'change' }); return { type: inp.type, t1, t2, calls, t3: root.innerText }; }""")
    chk('이메일 입력으로 전환(type=email)', r2['type'] == 'email')
    chk('"false" 글자 없음', 'false' not in r2['t1'])
    chk('이메일은 소문자로 전달', r2['calls'] == ['boss@example.com'])
    chk('실패 시 같은 오류 문구', '올바르지' in r2['t2'] or 'Incorrect' in r2['t2'])
    chk('초기 비밀번호 화면은 PC 스크립트 안내', 'set-admin-password' in r2['t3'])
    chk('페이지 오류 없음', not errs)
    if errs: print(errs[:3])
    b.close()
sys.exit(0 if ok else 1)
