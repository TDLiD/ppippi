# v3.17.0 — 프리미엄 디자인 레이어: 스타일 적용, 3D 틸트(마우스), 모션 줄이기, 화면 넘침 없음, 로그인 후 각 화면 오류 없음
import sys
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:5173/?demo=1&member=1'
fails = []
def check(name, ok, info=''):
    print(('PASS ' if ok else 'FAIL ') + name, info)
    if not ok: fails.append(name)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    def ctx(**kw):
        c = b.new_context(**kw); c.route(lambda u: any(x in u for x in ('unpkg.com', 'openstreetmap.org', 'gstatic.com')), lambda r: r.abort()); return c
    # 1) 스타일 적용
    c = ctx(viewport={'width': 1440, 'height': 900}, color_scheme='dark'); pg = c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE + '?member=1#/welcome'); pg.wait_for_selector('.pcard')
    st = pg.evaluate("""() => { const q=(s)=>getComputedStyle(document.querySelector(s)); return {
      sheets: [...document.styleSheets].some(s => (s.href||'').includes('premium.css')),
      blur: q('.topbar').backdropFilter || q('.topbar').webkitBackdropFilter, grad: q('.btn-primary').backgroundImage,
      eyebrow: !!document.querySelector('.eyebrow'), cards: document.querySelectorAll('.pcard').length,
      radius: q('.welcome .pcard').borderTopLeftRadius, authBlur: q('.auth-panel').backdropFilter }; }""")
    check('premium.css 로드', st['sheets'])
    check('상단바 유리 효과(backdrop-filter)', 'blur' in st['blur'], st['blur'])
    check('주 버튼 그라데이션', 'linear-gradient' in st['grad'])
    check('랜딩: 배지/홍보 카드 8장/프레임 라운드', st['eyebrow'] and st['cards'] == 8 and st['radius'] in ('15px','20px','26px'), str(st))
    check('로그인 카드 유리 효과', 'blur' in st['authBlur'])
    check('오류 없음', not errs, str(errs[:2]))
    # 2) 자동화 브라우저에서는 틸트 꺼짐(클릭 방해 방지)
    pg.mouse.move(400, 300); pg.wait_for_timeout(200)
    check('webdriver 에서는 틸트 비활성', pg.evaluate("() => !document.querySelector('[data-fx]')"))
    c.close()
    # 3) 실제 마우스처럼: 틸트 동작
    c = ctx(viewport={'width': 1440, 'height': 900}); c.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false});")
    pg = c.new_page(); pg.goto(BASE + '?member=1#/welcome'); pg.wait_for_selector('.globe-fig'); pg.wait_for_timeout(1200)
    bb = pg.query_selector('.globe-fig').bounding_box()
    pg.mouse.move(bb['x'] + bb['width'] * 0.85, bb['y'] + bb['height'] * 0.2, steps=4); pg.wait_for_timeout(300)
    t = pg.evaluate("() => { const e=document.querySelector('.globe-fig'); return {fx:e.dataset.fx, ry:e.style.getPropertyValue('--ry'), rx:e.style.getPropertyValue('--rx'), tf:getComputedStyle(e).transform}; }")
    check('마우스 올리면 3D 틸트(오른쪽 위 → 양의 Y 회전)', t['fx'] == 'in' and float(t['ry'].replace('deg', '')) > 1 and float(t['rx'].replace('deg', '')) > 0.5 and 'matrix3d' in t['tf'], str(t))
    pg.mouse.move(5, 5); pg.wait_for_timeout(900)
    t = pg.evaluate("() => { const e=document.querySelector('.globe-fig'); return {fx:e.dataset.fx||'', ry:e.style.getPropertyValue('--ry')}; }")
    check('마우스를 치우면 원위치', t['fx'] == '' and t['ry'] == '', str(t))
    # 포인터 스포트라이트 변수
    px = pg.evaluate("() => getComputedStyle(document.documentElement).getPropertyValue('--px')")
    check('배경 스포트라이트가 마우스를 따라감', px.strip().endswith('%'), px)
    # 지구본 위에서도 드래그 동작(틸트와 공존)
    g = pg.query_selector('.globe-canvas').bounding_box(); before = pg.evaluate("() => document.querySelector('.globe-canvas').toDataURL()")
    pg.mouse.move(g['x'] + g['width'] / 2, g['y'] + g['height'] / 2); pg.mouse.down(); pg.mouse.move(g['x'] + g['width'] / 2 + 100, g['y'] + g['height'] / 2, steps=6); pg.mouse.up(); pg.wait_for_timeout(150)
    check('틸트 중에도 지구본 드래그 회전', before != pg.evaluate("() => document.querySelector('.globe-canvas').toDataURL()"))
    c.close()
    # 4) 모션 줄이기: 틸트/애니메이션 꺼짐
    c = ctx(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce'); c.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false});")
    pg = c.new_page(); pg.goto(BASE + '?member=1#/welcome'); pg.wait_for_selector('.globe-fig'); bb = pg.query_selector('.globe-fig').bounding_box()
    pg.mouse.move(bb['x'] + 300, bb['y'] + 40, steps=3); pg.wait_for_timeout(200)
    check('모션 줄이기: 틸트 없음 + 칩 애니메이션 없음', pg.evaluate("() => !document.querySelector('[data-fx]') && getComputedStyle(document.querySelector('.eyebrow .dot')).animationName === 'none'"))
    c.close()
    # 5) 라이트/다크 × PC/모바일: 로그인 후 각 화면 가로 넘침/오류 없음
    for scheme, vp in [('light', {'width': 1440, 'height': 900}), ('dark', {'width': 390, 'height': 844})]:
        c = ctx(viewport=vp, color_scheme=scheme, geolocation={'latitude': -6.2088, 'longitude': 106.8456}, permissions=['geolocation'], locale='ko-KR', timezone_id='Asia/Seoul')
        pg = c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BASE + "?member=1"); pg.wait_for_selector('#agree'); pg.check('#agree'); pg.click('text=게스트로 시작하기'); pg.wait_for_selector('#pf-name'); pg.fill('#pf-name', '디자인'); pg.click('[data-gd=m]'); pg.click('form button[type=submit]')
        pg.wait_for_selector('#tabbar a[data-tab=nearby]', state='attached'); pg.wait_for_timeout(800)
        bad = []
        for tab in ['map', 'nearby', 'friends', 'inbox', 'profile']:
            pg.evaluate(f"location.hash='#/{tab}'"); pg.wait_for_timeout(900)
            ov = pg.evaluate("() => { const v=document.querySelector('.view'); return v.scrollWidth - v.clientWidth; }")
            if ov > 1: bad.append((tab, ov))
        check(f'{scheme} {vp["width"]}px: 5개 화면 가로 넘침 없음', not bad, str(bad))
        check(f'{scheme} {vp["width"]}px: 화면 전환 중 오류 없음', not errs, str(errs[:2]))
        c.close()
    b.close()
print('\nFAILED:', fails) if fails else print('\nALL PASS')
sys.exit(1 if fails else 0)
