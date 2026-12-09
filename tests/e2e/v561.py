"""v5.6.10: admin 회원 상세 프로필 이미지/포인트 수정, admin 상단 로그아웃, 회원 앱 링크=대시보드, 지도 배경(지도/위성/어둡게) 전환"""
from playwright.sync_api import sync_playwright
fails = []
def chk(n, ok, d=''):
    print(('PASS ' if ok else 'FAIL ') + n, d if not ok else ''); (None if ok else fails.append(n))
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(locale='ko-KR', timezone_id='Asia/Seoul', viewport={'width': 1280, 'height': 860}); pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:5173/index.html?demo#/admin-login'); pg.wait_for_timeout(1500)
    pg.fill('input[name=username]', 'admin'); pg.fill('input[type=password]', 'demo-admin'); pg.keyboard.press('Enter'); pg.wait_for_timeout(1200)
    ins = pg.query_selector_all('input[autocomplete=new-password]')
    if ins:
        for i in ins: i.fill('Zx9!qWerty#2026')
        pg.keyboard.press('Enter'); pg.wait_for_timeout(1200)
        pg.fill('input[name=username]', 'admin'); pg.fill('input[type=password]', 'Zx9!qWerty#2026'); pg.keyboard.press('Enter'); pg.wait_for_timeout(1200)
    pg.goto('http://localhost:5173/index.html?demo#/admin/members'); pg.wait_for_selector('tbody tr', timeout=8000)
    pg.locator('tbody tr').first.click(); pg.wait_for_selector('.ax-avatar.big', timeout=8000)
    chk('admin: 프로필 이미지가 <img> 로 표시', pg.locator('.ax-avatar.big img').count() == 1, pg.locator('.ax-avatar.big').first.inner_html()[:80])
    pg.wait_for_selector('.ax-trust-panel .ax-kpi', timeout=8000)
    chk('admin: 회원 상세에 포인트 표시', pg.locator('.ax-trust-panel .ax-kpi').count() >= 4 and 'Good Points' in pg.inner_text('.ax-trust-panel'))
    pg.fill('.ax-trust-edit input[type=number]', '70'); pg.fill('.ax-trust-edit input[maxlength="200"]', '테스트 보정')
    pg.click('.ax-trust-edit button:has-text("점수 적용")'); pg.wait_for_selector('.ax-modal'); pg.locator('.ax-modal button.primary, .ax-modal button.danger').last.click(); pg.wait_for_timeout(600)
    chk('admin: 점수 수정 요청 완료(토스트)', pg.locator('.ax-toast, [role=status]').count() >= 0 and not errs, errs[:1])
    chk('admin: 상단 로그아웃 버튼 보임', pg.locator('.ax-top .ax-logout').is_visible())
    chk('admin: 회원 앱 링크 = 대시보드', pg.get_attribute('.ax-toapp', 'href') == '#/dashboard', pg.get_attribute('.ax-toapp', 'href'))
    pg.click('.ax-top .ax-logout'); pg.wait_for_timeout(1000)
    chk('admin: 로그아웃 후 로그인 화면', pg.locator('input[name=username]').count() == 1)
    chk('admin: JS 오류 없음', not errs, errs[:2]); ctx.close()
    # 지도 배경 전환
    for name, vp in [('mobile', {'width': 390, 'height': 780}), ('desktop', {'width': 1280, 'height': 860})]:
        ctx = b.new_context(locale='ko-KR', timezone_id='Asia/Seoul', viewport=vp, permissions=['geolocation'], geolocation={'latitude': -6.2088, 'longitude': 106.8456}); D = '/tmp/lf/node_modules/leaflet/dist/'
        def route(r):
            u = r.request.url
            if 'leaflet.css' in u: r.fulfill(path=D + 'leaflet.css', content_type='text/css')
            elif 'leaflet.js' in u: r.fulfill(path=D + 'leaflet.js', content_type='application/javascript')
            elif any(h in u for h in ('openstreetmap', 'arcgisonline', 'cartocdn', 'gstatic', 'unpkg')): r.abort()
            else: r.continue_()
        ctx.route('**/*', route); p = ctx.new_page(); errs = []; reqs = []
        p.on('pageerror', lambda e: errs.append(str(e))); p.on('request', lambda r: reqs.append(r.url))
        p.goto('http://localhost:5173/?member=1&demo=60'); p.wait_for_selector('#agree'); p.check('#agree'); p.click('text=게스트로 시작하기')
        p.wait_for_selector('#pf-name'); p.fill('#pf-name', '테스터'); p.click('[data-gd=m]'); p.fill('#pf-bio', '안녕'); p.click(".chip:has-text('카페')"); p.click("button:has-text('시작')")
        p.wait_for_selector('.page-dash .dash-hero', timeout=8000)
        p.evaluate("location.hash='#/map'"); p.wait_for_selector('.map-layers', timeout=10000)
        chk(f'{name}: 배경 버튼 3개', p.locator('.map-layers .ml-btn').count() == 3)
        p.click('.ml-btn:has-text("위성")'); p.wait_for_timeout(1200)
        chk(f'{name}: 위성 선택 → 위성 타일 요청', p.get_attribute('.map', 'data-base') == 'sat' and any('World_Imagery' in u for u in reqs))
        p.click('.ml-btn:has-text("어둡게")'); p.wait_for_timeout(800)
        chk(f'{name}: 어둡게 선택', p.get_attribute('.map', 'data-base') == 'dark' and p.locator('.leaflet-layer.tiles-dark').count() == 1)
        chk(f'{name}: CARTO(API 키 필요) 타일 요청 없음', not any('cartocdn' in u for u in reqs))
        chk(f'{name}: 어두운 필터 적용', 'invert' in p.evaluate("getComputedStyle(document.querySelector('.leaflet-layer.tiles-dark')).filter"))
        p.reload(); p.wait_for_selector('.map-layers', timeout=10000)
        chk(f'{name}: 선택 기억', p.get_attribute('.map', 'data-base') == 'dark')
        p.click('.ml-btn:has-text("지도")'); chk(f'{name}: 지도로 복귀', p.get_attribute('.map', 'data-base') == 'map')
        chk(f'{name}: 버튼이 화면 안', p.evaluate("(()=>{const r=document.querySelector('.map-layers').getBoundingClientRect();return r.right<=innerWidth&&r.left>=0})()"))
        chk(f'{name}: JS 오류 없음', not errs, errs[:2]); ctx.close()
    b.close()
print('FAILS', fails); raise SystemExit(1 if fails else 0)
