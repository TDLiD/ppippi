import sys
from playwright.sync_api import sync_playwright
fails = []
def chk(n, ok, d=''):
    print(('PASS ' if ok else 'FAIL ') + n, d if not ok else ''); (None if ok else fails.append(n))
def enter(pg, url):
    pg.goto(url); pg.wait_for_selector('#agree'); pg.check('#agree'); pg.click('text=게스트로 시작하기')
    pg.wait_for_selector('#pf-name'); pg.fill('#pf-name', '테스터'); pg.click('[data-gd=m]'); pg.fill('#pf-bio', '안녕하세요')
    pg.click(".chip:has-text('카페')"); pg.click("button[type=submit]:has-text('시작하기')"); pg.wait_for_selector('.page-dash .dash-hero', timeout=8000); pg.wait_for_timeout(2500)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name, vp in [('mobile', {'width': 390, 'height': 844}), ('desktop', {'width': 1280, 'height': 900})]:
        ctx = b.new_context(locale='ko-KR', timezone_id='Asia/Seoul', viewport=vp, permissions=['geolocation'], geolocation={'latitude': -6.2088, 'longitude': 106.8456})
        pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        enter(pg, 'http://localhost:5173/?member=1&demo=60')
        # 하단 탭 5개
        tabs = pg.evaluate("[...document.querySelectorAll('#tabbar a[data-tab]')].map(a=>a.dataset.tab)")
        chk(f'{name}: 하단 탭 6개(모임 탭 추가)', tabs == ['dashboard', 'map', 'nearby', 'events', 'inbox', 'profile'], tabs)
        # 지금 할 일
        n = pg.locator('#dash-todo .dtd-row').count()
        chk(f'{name}: 지금 할 일 1~3개', 1 <= n <= 3, n)
        ids = pg.evaluate("[...document.querySelectorAll('#dash-todo .dtd-row')].map(a=>a.dataset.todo)")
        chk(f'{name}: 모임 관련 안내 포함', 'events' in ids or 'host' in ids, ids)
        # 0 타일 숨김
        hid = pg.evaluate("['friends','waves','reqs'].map(k=>document.querySelector('.dash-tile[data-k='+k+']').hidden)")
        chk(f'{name}: 값 0 인 타일 숨김', all(hid), hid)
        chk(f'{name}: 가로 넘침 없음', pg.evaluate('document.documentElement.scrollWidth<=innerWidth+1'))
        # 메시지 탭에서 친구로
        pg.goto('http://localhost:5173/?member=1&demo=60#/inbox'); pg.wait_for_selector('#inbox-friends')
        pg.click('#inbox-friends'); pg.wait_for_selector('#friends-page')
        cur = pg.evaluate("document.querySelector('#tabbar a[aria-current=page]')?.dataset.tab")
        chk(f'{name}: 친구 화면에서 메시지 탭 강조', cur == 'inbox', cur)
        # 모임
        pg.goto('http://localhost:5173/?member=1&demo=60#/events'); pg.wait_for_selector('.ev-card')
        chk(f'{name}: 필터 줄 표시', pg.locator('#ev-filters .chip').count() >= 4)
        meta = pg.locator('.ev-meta').first.inner_text()
        chk(f'{name}: 상대 시간·거리 표시', ('오늘' in meta or '내일' in meta or '/' in meta) and '약' in meta, meta)
        before = pg.locator('.ev-card').count()
        pg.click('#ev-filters [data-flt=p-today]'); after = pg.locator('.ev-card').count()
        chk(f'{name}: 오늘 필터가 목록을 줄이거나 안내', after <= before and (after > 0 or pg.locator('#ev-nomatch').count() == 1), (before, after))
        pg.click('#ev-filters [data-flt=p-all]')
        pg.click('#ev-new'); pg.wait_for_selector('.ev-tpl [data-tpl=meal]'); pg.click('.ev-tpl [data-tpl=meal]')
        tv = pg.input_value('[data-f=t]'); cap = pg.input_value('[data-f=cap]'); iv = pg.input_value('[data-f=i]')
        chk(f'{name}: 템플릿이 제목·주제·정원을 채움', tv == '식사 동행' and iv == 'food' and cap == '4', (tv, iv, cap))
        pg.fill('[data-f=p]', '단지 앞 식당'); pg.click('[data-act=ev-submit]'); pg.wait_for_timeout(800)
        chk(f'{name}: 내 모임에 다시 열기 버튼', pg.locator('[data-my=host] [data-act=ev-rehost]').count() >= 1)
        # 퀴즈
        pg.goto('http://localhost:5173/?member=1&demo=60#/profile?quiz=1'); pg.wait_for_selector('#quiz-sheet')
        for q, o in [('rest', 'walk'), ('free', 'eve'), ('with', 'talk'), ('world', 'yes'), ('first', 'park')]:
            pg.click(f'#quiz-sheet [data-q={q}][data-o={o}]'); pg.wait_for_timeout(80)
        res = pg.locator('#quiz-result').inner_text()
        chk(f'{name}: 퀴즈 결과 칩', '산책' in res and '저녁' in res, res)
        pg.click('#quiz-apply'); pg.wait_for_timeout(1200)
        sel = pg.evaluate("[...document.querySelectorAll('#pf-plan .chip[aria-pressed=true]')].map(c=>c.textContent.trim())")
        chk(f'{name}: 퀴즈 결과가 프로필 폼에 반영', any('산책' in x for x in sel) and any('저녁' in x for x in sel), sel)
        # 공개 범위
        pg.evaluate("document.querySelector(\".ptab[data-ptab='set']\")?.click()")  # v6.20.3 폰: 공개·설정 탭
        chk(f'{name}: 위치 공개 범위 패널', pg.locator('#scope-ghost').count() == 1 and pg.locator('#scope-friends').count() == 1)
        pg.set_checked('#scope-ghost', True); pg.wait_for_timeout(400)
        gh = pg.evaluate("document.querySelector('#scope-ghost').checked")
        chk(f'{name}: 유령 모드 켜짐 유지', gh is True)
        chk(f'{name}: 페이지 오류 없음', not errs, errs)
        pg.screenshot(path=f'/tmp/shots/v530_{name}_profile.png')
        ctx.close()
    b.close()
print('FAILS:', fails); sys.exit(1 if fails else 0)
