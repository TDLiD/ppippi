"""회원 앱 ↔ 관리자 센터 이동(DEMO 백엔드). v5.6.12: 회원 앱 상단바에는 관리자 버튼이 없고, 관리자는 주소(#/admin)로 직접 들어간다."""
from playwright.sync_api import sync_playwright
fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
PW='Xk9#mQ2$vLw8'
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); ctx=b.new_context(viewport={'width':1280,'height':860},locale='ko-KR', timezone_id='Asia/Seoul'); p=ctx.new_page(); errs=[]
    p.on('pageerror',lambda e:errs.append(str(e)))
    p.goto('http://localhost:5173/?demo=1#/welcome'); p.wait_for_selector('.topbar')
    check('회원 앱 상단바에 관리자 버튼 없음', p.locator('.topbar #admin-link, .topbar .admin-link').count()==0)
    p.goto('http://localhost:5173/?demo=1#/admin'); p.wait_for_selector('.ax-login-card')
    check('주소로 관리자 로그인 화면 진입', '#/admin' in p.url, p.url)
    check('관리자 화면에서 회원 UI 숨김', p.eval_on_selector('#app','e=>e.hidden') is True)
    p.fill('input[name=username]','admin'); p.fill('input[name=password]','demo-admin'); p.click('button[type=submit]'); p.wait_for_selector('.ax-rules')
    p.fill('input[type=password] >> nth=0',PW); p.fill('input[type=password] >> nth=1',PW); p.click('button[type=submit]')
    p.wait_for_selector('.ax-login-card'); p.fill('input[name=username]','admin'); p.fill('input[name=password]',PW); p.click('button[type=submit]'); p.wait_for_selector('.ax-top')
    check('관리자 상단바에 회원 앱 버튼', p.is_visible('.ax-toapp') and '회원 앱' in p.inner_text('.ax-toapp'), p.inner_text('.ax-top')[:60])
    p.click('.ax-toapp'); p.wait_for_selector('#app:not([hidden]) .topbar', timeout=8000); p.wait_for_timeout(600)
    check('회원 앱 버튼 → 회원 앱 화면', not p.is_visible('.ax-top') and '#/admin' not in p.url, p.url)
    p.set_viewport_size({'width':390,'height':760}); p.wait_for_timeout(200)
    check('모바일: 가로 넘침 없음', p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'))
    check('JS 오류 없음', not errs, str(errs[:2]))
    b.close()
print('FAILS:',fails)
