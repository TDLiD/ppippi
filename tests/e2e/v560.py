"""v5.6.12 신뢰·안전: 상단 칩/로그아웃, 내 평판, 경고·제한 표시, 이의신청, 신고 시트(신고만으로 점수 불변), 관리자 신뢰 화면(데모 백엔드)"""
from playwright.sync_api import sync_playwright
fails = []
def chk(n, ok, d=''):
    print(('PASS ' if ok else 'FAIL ') + n, d if not ok else ''); (None if ok else fails.append(n))
U = 'http://localhost:5173/?member=1&demo=60'
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name, vp in [('mobile', {'width': 390, 'height': 780}), ('desktop', {'width': 1280, 'height': 860})]:
        ctx = b.new_context(locale='ko-KR', timezone_id='Asia/Seoul', viewport=vp, permissions=['geolocation'], geolocation={'latitude': -6.2088, 'longitude': 106.8456})
        p = ctx.new_page(); errs = []; p.on('pageerror', lambda e: errs.append(str(e)))
        p.goto(U); p.wait_for_selector('#agree'); p.check('#agree'); p.click('text=게스트로 시작하기')
        p.wait_for_selector('#pf-name'); p.fill('#pf-name', '테스터'); p.click('[data-gd=m]'); p.fill('#pf-bio', '안녕'); p.click(".chip:has-text('카페')"); p.click("button:has-text('시작')")
        p.wait_for_selector('.page-dash .dash-hero', timeout=8000)
        p.evaluate("window.__ppippi.backend._test.trustSet({g:62,lv:'good',vp:true})"); p.wait_for_timeout(300)
        chip = p.locator('#trust-chip'); txt = chip.inner_text()
        chk(f'{name}: 상단 칩에 좋은 점수 표시', chip.is_visible() and '62' in txt, txt)
        chk(f'{name}: 로그아웃 버튼 표시', p.locator('#logout-btn').is_visible())
        # 내 평판
        chip.click(); p.wait_for_selector('#rp-good'); chk(f'{name}: 평판 화면 점수', p.inner_text('#rp-good') == '62')
        # 경고 부여(서버가 한 것처럼) → 유효 경고점 표시 + 이의신청
        p.evaluate("window.__ppippi.backend._test.trustWarn({vt:'spam',p:10,r:'테스트'})"); p.wait_for_timeout(400)
        body = p.inner_text('#rp-warns'); chk(f'{name}: 경고 내역 표시', '스팸' in body or '10' in body, body[:80])
        chk(f'{name}: 점수는 클라이언트에서 못 바꿈(읽기 전용 노드)', p.evaluate("typeof window.__ppippi.actions.setGood") == 'undefined')
        # 이의신청
        p.locator('#rp-warns button').first.click(); p.wait_for_selector('.sheet textarea'); p.fill('.sheet textarea', '오해입니다')
        p.locator('.sheet button.btn-primary').click(); p.wait_for_timeout(500)
        chk(f'{name}: 이의신청 접수', p.evaluate("Object.keys(window.__ppippi.store.get().trustAppeals||{}).length") == 1)
        # 이용 제한 상태
        p.evaluate("window.__ppippi.backend._test.trustSet({res:{s:'muted',until:Date.now()+3600000}})"); p.wait_for_timeout(400)
        chk(f'{name}: 제한 안내 표시', p.locator('#rp-res').is_visible())
        # 로그아웃 → 상태 초기화
        p.goto(U + '#/map'); p.wait_for_selector('#logout-btn'); p.click('#logout-btn'); p.wait_for_selector('dialog.sheet .sheet-actions button'); p.locator('dialog.sheet .sheet-actions button').first.click(); p.wait_for_timeout(800)
        chk(f'{name}: 로그아웃 후 칩 숨김', not p.locator('#trust-chip').is_visible())
        chk(f'{name}: JS 오류 없음', not errs, errs[:2])
        ctx.close()
    # 관리자 신뢰·안전 화면
    ctx = b.new_context(locale='ko-KR', timezone_id='Asia/Seoul', viewport={'width': 1280, 'height': 860}); pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:5173/index.html?demo#/admin-login'); pg.wait_for_timeout(1500)
    pg.fill('input[name=username]', 'admin'); pg.fill('input[type=password]', 'demo-admin'); pg.keyboard.press('Enter'); pg.wait_for_timeout(1200)
    ins = pg.query_selector_all('input[autocomplete=new-password]')
    if ins:
        for i in ins: i.fill('Zx9!qWerty#2026')
        pg.keyboard.press('Enter'); pg.wait_for_timeout(1200)
        pg.fill('input[name=username]', 'admin'); pg.fill('input[type=password]', 'Zx9!qWerty#2026'); pg.keyboard.press('Enter'); pg.wait_for_timeout(1200)
    pg.goto('http://localhost:5173/index.html?demo#/admin/trust'); pg.wait_for_selector('.ax-kpis', timeout=8000)
    chk('admin: 대시보드 KPI', pg.locator('.ax-kpi').count() >= 8)
    pg.click('button[role=tab]:has-text("신고 사건")'); pg.wait_for_selector('table', timeout=5000)
    chk('admin: 신고 사건 표시', pg.locator('tbody tr').count() >= 1)
    pg.click('button[role=tab]:has-text("회원 점수")'); pg.fill('input[aria-label="회원 UID"]', pg.evaluate("1") and 'demo001'); pg.keyboard.press('Enter'); pg.wait_for_timeout(800)
    chk('admin: 회원 점수 조회', pg.locator('text=Good Points').count() >= 1)
    chk('admin: JS 오류 없음', not errs, errs[:2])
    b.close()
print('FAILS', fails); raise SystemExit(1 if fails else 0)
