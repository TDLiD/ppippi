"""v5.6.11: 모든 화면 하단 푸터(회사 소개 + © ppippi-company. All rights reserved.) — 회원 앱 화면들과 관리자 센터"""
from playwright.sync_api import sync_playwright
fails = []
def chk(n, ok, d=''):
    print(('PASS ' if ok else 'FAIL ') + n, d if not ok else ''); (None if ok else fails.append(n))
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name, vp in [('mobile', {'width': 390, 'height': 780}), ('desktop', {'width': 1280, 'height': 860})]:
        ctx = b.new_context(locale='ko-KR', timezone_id='Asia/Seoul', viewport=vp, permissions=['geolocation'], geolocation={'latitude': -6.2088, 'longitude': 106.8456}); p = ctx.new_page(); errs = []; p.on('pageerror', lambda e: errs.append(str(e)))
        p.goto('http://localhost:5173/?member=1&demo=60')
        p.wait_for_selector('#agree')
        chk(f'{name}: 시작 화면 푸터', p.locator('#view .site-footer').count() == 1 and 'ppippi-company' in p.inner_text('#view .site-footer') and 'All rights reserved.' in p.inner_text('#view .site-footer'))
        p.check('#agree'); p.click('text=게스트로 시작하기'); p.wait_for_selector('#pf-name'); p.fill('#pf-name', '테스터'); p.click('[data-gd=m]'); p.fill('#pf-bio', '안녕'); p.click(".chip:has-text('카페')"); p.click("button:has-text('시작')")
        p.wait_for_selector('.page-dash .dash-hero', timeout=8000)
        for path in ['#/dashboard', '#/nearby', '#/inbox', '#/profile', '#/reputation', '#/safety']:
            p.evaluate(f"location.hash='{path}'"); p.wait_for_timeout(900)
            ok = p.locator('#view > .site-footer').count() == 1 and p.evaluate("document.querySelector('#view').lastElementChild.classList.contains('site-footer')")
            chk(f'{name}: {path} 푸터가 맨 아래', ok)
        p.evaluate("location.hash='#/profile'"); p.wait_for_timeout(700); p.evaluate("document.querySelector('#view').scrollTo(0, 99999)"); p.wait_for_timeout(300)
        chk(f'{name}: 스크롤 끝에서 푸터 보임', p.locator('#view .site-footer').is_visible() and p.evaluate("(()=>{const r=document.querySelector('.site-footer').getBoundingClientRect();return r.bottom<=innerHeight+1&&r.top>=0})()"))
        if name == 'mobile': p.screenshot(path='/tmp/foot_m.png')
        p.evaluate("location.hash='#/map'"); p.wait_for_timeout(800)
        chk(f'{name}: 지도(전체화면 뷰)에는 푸터 없음', p.locator('#view .site-footer').count() == 0)
        chk(f'{name}: 가로 넘침 없음', p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'))
        chk(f'{name}: JS 오류 없음', not errs, errs[:2]); ctx.close()
    ctx = b.new_context(locale='ko-KR', timezone_id='Asia/Seoul', viewport={'width': 1280, 'height': 860}); pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:5173/index.html?demo#/admin-login'); pg.wait_for_selector('.ax-login-card')
    chk('admin: 로그인 화면 푸터', pg.locator('.ax-login .site-footer').count() == 1 and 'ppippi-company' in pg.inner_text('.ax-login .site-footer'))
    pg.fill('input[name=username]', 'admin'); pg.fill('input[type=password]', 'demo-admin'); pg.keyboard.press('Enter'); pg.wait_for_timeout(1200)
    ins = pg.query_selector_all('input[autocomplete=new-password]')
    if ins:
        for i in ins: i.fill('Zx9!qWerty#2026')
        pg.keyboard.press('Enter'); pg.wait_for_timeout(1200)
        pg.fill('input[name=username]', 'admin'); pg.fill('input[type=password]', 'Zx9!qWerty#2026'); pg.keyboard.press('Enter'); pg.wait_for_timeout(1200)
    pg.goto('http://localhost:5173/index.html?demo#/admin/dashboard'); pg.wait_for_selector('.ax-top'); pg.wait_for_timeout(800)
    chk('admin: 대시보드 푸터', pg.locator('.ax-content .site-footer').count() == 1 and 'All rights reserved.' in pg.inner_text('.ax-content .site-footer'))
    pg.screenshot(path='/tmp/foot_a.png')
    chk('admin: JS 오류 없음', not errs, errs[:2])
    b.close()
print('FAILS', fails); raise SystemExit(1 if fails else 0)
