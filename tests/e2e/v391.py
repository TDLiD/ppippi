import sys
from playwright.sync_api import sync_playwright
BASE='http://localhost:5173/?demo=1&member=1'; fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
with sync_playwright() as p:
    b=p.chromium.launch()
    for vp in [{'width':2184,'height':1500},{'width':1366,'height':768},{'width':390,'height':844}]:
        c=b.new_context(viewport=vp,locale='ko-KR', timezone_id='Asia/Seoul'); pg=c.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.goto(BASE+'#/welcome'); pg.wait_for_selector('#agree'); pg.check('#agree'); pg.click('text=게스트로 시작하기'); pg.wait_for_selector('#pf-name'); pg.wait_for_timeout(700)
        r=pg.evaluate("()=>({mode:document.querySelector('.auth-panel')?.dataset.mode, globe:!!document.querySelector('.wl-b .globe-canvas'), h1:!!document.querySelector('.page.welcome h1'), out:!!document.querySelector('.auth-panel .link-btn'), ov:document.querySelector('.view').scrollWidth-document.querySelector('.view').clientWidth})")
        check(f'{vp["width"]}px 프로필 만들기에서도 메인 화면 유지', r['mode']=='profile' and r['globe'] and r['h1'] and r['out'] and r['ov']<=1, str(r))
        check(f'{vp["width"]}px 오류 없음', not errs, str(errs[:2])); c.close()
    b.close()
print('FAILED',fails) if fails else print('ALL PASS'); sys.exit(1 if fails else 0)
