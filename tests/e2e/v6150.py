"""v6.15.0 E2E: 폰(390) — 내 정보 상단 탭, 대시보드 접기, 홈 화면 길이. PC(1280)는 예전 그대로."""
import os, sys
from playwright.sync_api import sync_playwright
URL = os.environ.get('PPIPPI_URL', 'http://localhost:5173/')
fails = []
def check(n, ok, d=''):
    print(('PASS ' if ok else 'FAIL ') + n, d if not ok else ''); (not ok) and fails.append(n)
def signup(p):
    p.goto(URL + '?demo=1&member=1', wait_until='load'); p.wait_for_timeout(2500)
    p.check('#agree'); p.click('text=게스트로 시작하기'); p.fill('#pf-name', '테스터'); p.click('[data-gd=m]'); p.click('[data-lang=ko]'); p.click('form button[type=submit]'); p.wait_for_selector('#tabbar', timeout=15000); p.wait_for_timeout(1500)
VIS = "[...document.querySelectorAll('.page-profile .panel')].filter(e=>e.offsetParent!==null).length"
with sync_playwright() as pw:
    b = pw.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', locale='ko-KR', timezone_id='Asia/Seoul'); p = ctx.new_page(); errs = []; p.on('pageerror', lambda e: errs.append(str(e)))
    signup(p)
    p.evaluate("location.hash='#/profile'"); p.wait_for_selector('.ptabs', timeout=8000); p.wait_for_timeout(500)
    check('폰: 탭 줄이 보임(4개)', p.locator('.ptab').count() == 4 and p.is_visible('.ptabs'))
    check('폰: 첫 탭=프로필 폼만', p.evaluate(VIS) == 1 and p.locator('.page-profile form').is_visible())
    for k, n in (('safe', 3), ('set', 4), ('act', 3)):
        p.click(f'.ptab[data-ptab={k}]'); p.wait_for_timeout(250)
        check(f'폰: {k} 탭 패널 {n}개', p.evaluate(VIS) == n, str(p.evaluate(VIS)))
        check(f'폰: {k} 탭 aria-selected', p.get_attribute(f'.ptab[data-ptab={k}]', 'aria-selected') == 'true')
    p.reload(); p.wait_for_selector('.ptabs', timeout=8000); p.wait_for_timeout(800)
    check('폰: 마지막 선택한 탭이 유지됨(새로고침)', p.get_attribute('.ptab[data-ptab=act]', 'aria-selected') == 'true')
    p.evaluate("location.hash='#/dashboard'"); p.wait_for_selector('.dash-trio', timeout=8000); p.wait_for_timeout(1200)
    hd = p.locator('.dash-trio > .dash-card > h2').first
    check('폰: 접힌 카드 제목에 role=button', hd.get_attribute('role') == 'button')
    body_vis = lambda: p.evaluate("(()=>{const c=document.querySelector('.dash-trio > .dash-card');return [...c.children].filter(e=>e.tagName!=='H2'&&e.offsetParent!==null).length})()")
    check('폰: 활동 카드는 처음에 접힘', body_vis() == 0)
    hd.click(); p.wait_for_timeout(200)
    check('폰: 제목을 누르면 펼쳐짐', body_vis() >= 1 and hd.get_attribute('aria-expanded') == 'true')
    sh = p.evaluate("document.querySelector('.view').scrollHeight")
    check('폰: 대시보드 길이가 2,300px 이하(원래 3,213)', sh <= 2300, str(sh))
    check('폰: 가로 넘침 없음', not p.evaluate("document.documentElement.scrollWidth>innerWidth+1"))
    check('폰: 오류 없음', not errs, str(errs))
    ctx.close()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', locale='ko-KR'); p = ctx.new_page()
    p.goto(URL + '?demo=1', wait_until='load'); p.wait_for_selector('.page.welcome', timeout=15000); p.wait_for_timeout(3500)
    check('폰 홈: 갤러리 숨김, 기능 바 5칸이 화면 안', not p.is_visible('.promo') and p.evaluate("[...document.querySelectorAll('.fbar li')].every(e=>{const r=e.getBoundingClientRect();return r.x>=-1&&r.right<=391})"))
    sh = p.evaluate("document.querySelector('.view').scrollHeight")
    check('폰 홈: 길이 2,000px 이하(원래 2,384)', sh <= 2000, str(sh))
    ctx.close()
    ctx = b.new_context(viewport={'width': 1280, 'height': 800}, service_workers='block', locale='ko-KR', timezone_id='Asia/Seoul'); p = ctx.new_page(); errs = []; p.on('pageerror', lambda e: errs.append(str(e)))
    signup(p); p.evaluate("location.hash='#/profile'"); p.wait_for_timeout(1500)
    check('PC: 탭 줄 보임(4개), 내 프로필 탭만 열림', p.is_visible('.ptabs') and p.locator('.ptab').count()==4 and p.evaluate(VIS) < 9, str(p.evaluate(VIS)))
    p.evaluate("location.hash='#/dashboard'"); p.wait_for_selector('.dash-trio', timeout=8000); p.wait_for_timeout(1000)
    check('PC: 대시보드 3카드는 접히지 않음', p.evaluate("[...document.querySelectorAll('.dash-trio > .dash-card')].every(c=>[...c.children].filter(e=>e.tagName!=='H2').some(e=>e.offsetParent!==null))"))
    check('PC: 오류 없음', not errs, str(errs))
    b.close()
print('FAILS', fails); sys.exit(1 if fails else 0)
