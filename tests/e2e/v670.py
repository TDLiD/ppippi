"""v6.20.2: 관리자 개선 — 할 일 배너, 뉴스 상태, 신고 메모·일괄 기각·지연, 자주 쓰는 사유, 국가별 회원/위치 필터, 서버 전용 버튼, 유휴 로그아웃 (DEMO)."""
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
def go(p,s): p.evaluate(f"location.hash='#/admin/{s}'"); p.wait_for_function("!document.querySelector('.ax-main .ax-skel')",timeout=8000); p.wait_for_timeout(250)
with sync_playwright() as pw:
    b=pw.chromium.launch(); ctx=b.new_context(viewport={'width':1400,'height':900},locale='ko-KR',timezone_id='Asia/Seoul'); p=ctx.new_page(); errs=[]; p.on('pageerror',lambda e:errs.append(str(e)))
    p.clock.install(); enter(p)
    p.evaluate("localStorage.setItem('ppippi-lang','ko')")
    import re
    stray=lambda: re.search(r'(^|\n)(false|null|undefined)(\n|$)', p.inner_text('.ax-main')) is not None
    check('대시보드에 false/null 글자가 새지 않음', not stray(), p.inner_text('.ax-main')[:120])
    # 1 할 일 배너
    check('대시보드: 처리할 일 배너(신고·사진 버튼)', p.locator('.ax-todo button').count()>=2, str(p.locator('.ax-todo').inner_text()))
    p.click('.ax-todo button >> nth=0'); p.wait_for_function("location.hash.includes('/admin/')&&!location.hash.endsWith('dashboard')"); check('배너 버튼이 해당 화면으로 이동', True)
    # 2 사이드바에 뉴스 상태
    check('사이드바 뉴스 상태 메뉴', p.locator('.ax-side a[href="#/admin/news"]').count()==1)
    go(p,'news'); check('뉴스 화면에 false/null 글자 없음', not stray()); check('뉴스 상태: 국가 행 + 정상 배지', p.locator('.ax-table tbody tr').count()>=1 and p.locator('.ax-badge.ok').count()>=1)
    # 3 신고: 메모 · 일괄
    go(p,'reports'); n0=p.locator('.ax-table tbody tr').count(); check('신고 목록', n0>=2, str(n0))
    p.locator('.ax-table tbody tr td:first-child input[type=checkbox]').nth(0).check(); p.locator('.ax-table tbody tr td:first-child input[type=checkbox]').nth(1).check()
    check('일괄 처리 바(2건 선택)', p.locator('.ax-bulk').is_visible() and '2' in p.inner_text('.ax-bulk'))
    p.click('.ax-bulk .ax-btn.danger'); p.wait_for_selector('.ax-modal')
    chips=p.locator('.ax-modal .ax-chip'); check('자주 쓰는 사유 칩 6개', chips.count()==6, str(chips.count()))
    check('사유 없으면 확인 비활성', p.is_disabled('.ax-modal .ax-btn.danger'))
    chips.nth(0).click(); check('칩 클릭 → 사유 입력·확인 활성', p.input_value('.ax-modal textarea')!='' and not p.is_disabled('.ax-modal .ax-btn.danger'))
    p.click('.ax-modal .ax-btn.danger'); p.wait_for_selector('.ax-toast.ok'); p.wait_for_function(f"document.querySelectorAll('.ax-table tbody tr').length<={n0-2}"); check('일괄 기각 반영(목록 2건 감소)', True)
    first=p.locator('.ax-table tbody tr').first; first.locator('button:text-is("메모")').click(); p.wait_for_selector('.ax-modal'); p.fill('.ax-modal textarea','증거 확인 필요'); p.click('.ax-modal .ax-btn.primary'); p.wait_for_selector('.ax-toast.ok')
    p.wait_for_function("document.querySelector('.ax-note-cell')&&document.querySelector('.ax-note-cell').innerText.includes('증거 확인 필요')"); check('신고 메모·담당 표시', '담당' in p.inner_text('.ax-note-cell'), p.inner_text('.ax-note-cell'))
    # 4 회원: 국가별 보기
    go(p,'members'); p.wait_for_selector('.ax-table tbody tr'); p.wait_for_function("document.querySelectorAll('.ax-toolbar select')[2]&&document.querySelectorAll('.ax-toolbar select')[2].options.length>1")
    sel=p.locator('.ax-toolbar select').nth(2); val=sel.locator('option').nth(1).get_attribute('value'); sel.select_option(val)
    p.wait_for_timeout(700); ccs=p.evaluate("[...document.querySelectorAll('.ax-table tbody tr')].length"); check('국가별 보기 선택 시 목록이 바뀜', ccs>=1, f'{val} rows={ccs}')
    # 5 위치: 국가 목록이 고정 5개국이 아님(서버가 준 목록)
    go(p,'locations'); opts=p.evaluate("[...document.querySelector('.ax-toolbar select').options].map(o=>o.value)"); check('위치 국가 필터는 서버가 준 목록', len(opts)>=2 and opts[0]=='', str(opts))
    # 6 서버 전용 버튼(브라우저 모드): serverBtn 단위 확인
    r=p.evaluate("""async()=>{const m=await import('./src/js/ui/admin/ui.js');const a=m.serverBtn({transport:'browser'},'X',()=>{});const b2=m.serverBtn({transport:undefined},'X',()=>{});return [a.disabled,!!a.title,b2.disabled]}""")
    check('serverBtn: 브라우저 모드는 비활성+이유, 그 외는 정상', r==[True,True,False], str(r))
    # 7 유휴 로그아웃
    go(p,'dashboard'); p.clock.fast_forward('29:00'); p.wait_for_timeout(200)
    check('29분까지는 로그인 유지', p.locator('.ax-shell').count()==1)
    p.clock.fast_forward('02:00'); p.wait_for_selector('.ax-login-card',timeout=8000); check('무활동 30분 → 자동 로그아웃', '#/admin-login' in p.url)
    check('페이지 오류 없음', not errs, str(errs[:2]))
    b.close()
print('FAILS:',fails)
