"""v6.1.0: 초대 링크·QR(프로필), 초대로 온 사람 환영 안내, 새 버전 알림 줄."""
from playwright.sync_api import sync_playwright
fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
with sync_playwright() as pw:
    b=pw.chromium.launch()
    # 1) 초대 링크로 처음 온 사람
    ctx=b.new_context(viewport={'width':390,'height':844},locale='ko-KR',timezone_id='Asia/Seoul',service_workers='block'); p=ctx.new_page(); errs=[]; p.on('pageerror',lambda e:errs.append(str(e)))
    p.goto('http://localhost:5173/?demo=1&from=invite'); p.wait_for_selector('#agree'); p.wait_for_timeout(1800)
    check('초대 링크 방문 → 환영 안내', p.locator('.toast', has_text='초대받고').count()==1)
    check('오류 없음', not errs, str(errs)); ctx.close()
    # 2) 로그인 후 프로필의 초대 카드 + QR
    ctx=b.new_context(viewport={'width':390,'height':844},locale='ko-KR',timezone_id='Asia/Seoul',service_workers='block'); p=ctx.new_page(); errs=[]; p.on('pageerror',lambda e:errs.append(str(e)))
    p.goto('http://localhost:5173/?demo=1&member=1'); p.wait_for_selector('#agree'); p.check('#agree'); p.click('text=게스트로 시작하기'); p.wait_for_selector('#pf-name'); p.fill('#pf-name','소다'); p.click('[data-gd=f]'); p.click('form button[type=submit]'); p.wait_for_selector('#tabbar',state='attached',timeout=15000)
    p.evaluate("location.hash='#/profile'"); p.wait_for_selector('.page-profile'); p.evaluate("document.querySelector(\".ptab[data-ptab='safe']\")?.click()"); p.wait_for_selector('#invite-panel'); p.wait_for_selector('.invite-qr:visible',timeout=5000)
    check('프로필에 초대 카드와 QR 표시', p.locator('.invite-qr').get_attribute('src').startswith('data:image/gif'))
    check('초대 버튼 2개', p.locator('#invite-share').count()==1 and p.locator('#invite-copy').count()==1)
    p.locator('#invite-panel').screenshot(path='/tmp/invite.png')
    # 3) 새 버전 알림: version.js 확인 요청(?_=)에만 다른 버전을 돌려준다
    p.route('**/src/js/config/version.js?_=*', lambda r: r.fulfill(status=200, content_type='text/javascript', body="export const VERSION = '99.0.0';"))
    p.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); p.wait_for_selector('.update-bar',timeout=5000)
    check('새 버전 알림 줄 표시', p.locator('.update-bar #upd-reload').count()==1)
    check('오류 없음', not errs, str(errs)); ctx.close(); b.close()
print('FAILS',fails)
