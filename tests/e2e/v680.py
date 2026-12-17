"""v6.14.8: 관리자 '테스트 위치' — 나라 선택 → 회원 앱이 그 나라 도시를 내 위치로 인식, 안내 띠, 해제 (DEMO)."""
from playwright.sync_api import sync_playwright
fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
PW='Xk9#mQ2$vLw8'
def enter(p):
    p.goto('http://localhost:5173/?demo=1#/admin'); p.wait_for_selector('.ax-login-card')
    p.fill('input[name=username]','admin'); p.fill('input[name=password]','demo-admin'); p.click('button[type=submit]'); p.wait_for_selector('.ax-rules')
    i=p.query_selector_all('.ax-login-card input[type=password]'); i[0].fill(PW); i[1].fill(PW); p.click('button[type=submit]'); p.wait_for_selector('input[name=username]')
    p.fill('input[name=username]','admin'); p.fill('input[name=password]',PW); p.click('button[type=submit]'); p.wait_for_selector('.ax-shell'); p.wait_for_selector('.ax-stat')
with sync_playwright() as pw:
    b=pw.chromium.launch(); ctx=b.new_context(viewport={'width':1400,'height':900},locale='ko-KR',timezone_id='Asia/Seoul'); p=ctx.new_page(); errs=[]; p.on('pageerror',lambda e:errs.append(str(e)))
    enter(p)
    p.evaluate("location.hash='#/admin/locations'"); p.wait_for_selector('.ax-card select')
    check('위치 화면에 테스트 위치 카드', '테스트 위치' in p.inner_text('.ax-main'))
    check('초기: 꺼짐 표시', '꺼짐' in p.inner_text('.ax-main'))
    p.locator('.ax-card select').first.select_option('KR'); p.click('.ax-card button:has-text("이 나라로 적용")'); p.wait_for_selector('.ax-toast.ok')
    v=p.evaluate("Object.keys(localStorage).filter(k=>k.endsWith('locsim')).map(k=>localStorage.getItem(k))")
    check('localStorage 에 locsim 저장(서버 아님)', len(v)==1 and '"KR"' in v[0], str(v))
    check('적용 중 배지', '적용 중' in p.inner_text('.ax-main'))
    p.evaluate("location.hash='#/'"); p.wait_for_selector('#sim-banner', timeout=8000)
    check('회원 앱에 테스트 위치 안내 띠', p.locator('#sim-banner').count()==1 and '서울 (KR)' in p.inner_text('#sim-banner'), p.inner_text('body')[:80])
    p.click('#sim-banner button'); p.wait_for_timeout(300)
    check('해제하면 안내 띠 사라짐', p.locator('#sim-banner').count()==0)
    check('해제하면 locsim 삭제', p.evaluate("Object.keys(localStorage).filter(k=>k.endsWith('locsim')).length")==0)
    check('페이지 오류 없음', not errs, str(errs))
    b.close()
print('FAILS',fails)
