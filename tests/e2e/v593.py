"""v5.9.3: 로고를 누르면 메인 페이지(/welcome)가 열리고, 로그인한 회원에게는 5개 화면 바로가기가 보인다"""
import sys
from playwright.sync_api import sync_playwright
fails = []
def chk(n, ok, d=''):
    print(('PASS ' if ok else 'FAIL ') + n, d if not ok else ''); (None if ok else fails.append(n))
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for vp in ({'width': 1366, 'height': 900}, {'width': 390, 'height': 844}):
        ctx = b.new_context(locale='ko-KR', timezone_id='Asia/Seoul', viewport=vp, permissions=['geolocation'], geolocation={'latitude': -6.2088, 'longitude': 106.8456}); p = ctx.new_page()
        p.route('**/*', lambda q: q.abort() if not q.request.url.startswith('http://localhost:5173') else q.continue_())
        errs = []; p.on('pageerror', lambda e: errs.append(str(e)))
        p.goto('http://localhost:5173/?member=1&demo=3'); p.wait_for_selector('#agree'); p.check('#agree'); p.click('text=게스트로 시작하기'); p.wait_for_selector('#pf-name'); p.fill('#pf-name', '테스터')
        p.click('[data-gd=m]'); p.fill('#pf-bio', 'a'); p.click(".chip:has-text('카페')"); p.click("button[type=submit]:has-text('시작하기')"); p.wait_for_selector('.page-dash .dash-hero', timeout=15000)
        w = vp['width']
        chk(f'[{w}] 로그인 직후는 대시보드', p.evaluate('location.hash') == '#/dashboard')
        p.click('.brand'); p.wait_for_selector('.welcome .hub-card', timeout=8000)
        chk(f'[{w}] 로고 → 메인 페이지(#/welcome)에 머문다', p.evaluate('location.hash') == '#/welcome')
        chk(f'[{w}] 바로가기 5개', p.locator('.hub-card').count() == 5)
        chk(f'[{w}] 로그인 패널(구글/게스트 버튼)은 없다', p.locator('#go-login').count() == 0)
        chk(f'[{w}] 환영 문구에 이름', '테스터' in p.inner_text('.auth-panel h2'), p.inner_text('.auth-panel h2'))
        if w < 500: chk(f'[{w}] 가로 넘침 없음', p.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'))
        for hub, path in (('dashboard', '#/dashboard'), ('map', '#/map'), ('nearby', '#/nearby'), ('inbox', '#/inbox'), ('profile', '#/profile')):
            if hub != 'dashboard': p.click('.brand'); p.wait_for_selector('.welcome .hub-card')
            p.click(f'.hub-card[data-hub={hub}]'); p.wait_for_timeout(700)
            chk(f'[{w}] 바로가기 {hub} → {path}', p.evaluate('location.hash') == path, p.evaluate('location.hash'))
            if hub != 'dashboard': p.click('.brand'); p.wait_for_selector('.welcome .hub-card')
        p.click('.hub-card[data-hub=dashboard]'); p.wait_for_selector('.page-dash')
        p.evaluate("location.hash='#/welcome'"); p.wait_for_timeout(800)
        chk(f'[{w}] 주소창으로 직접 #/welcome 은 예전처럼 대시보드로 보낸다(로고 클릭만 메인 유지)', p.evaluate('location.hash') in ('#/dashboard',), p.evaluate('location.hash'))
        chk(f'[{w}] 페이지 오류 없음', not errs, errs[:2]); ctx.close()
    b.close()
print('FAILS:', fails); sys.exit(1 if fails else 0)
