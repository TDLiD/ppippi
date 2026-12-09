"""v5.0.0: 관리자 센터 반응형·접근성·언어·테마 (DEMO)."""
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
def overflow(p): return p.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
SECS=['dashboard','members','accounts','locations','social','chats','events','reports','photos','safety','notifications','analytics','settings','system','audit','admins']
with sync_playwright() as pw:
    b=pw.chromium.launch()
    for name,(w,h) in {'phone':(390,800),'tablet':(820,1100),'laptop':(1200,740),'desktop':(1600,900)}.items():
        ctx=b.new_context(viewport={'width':w,'height':h},locale='ko-KR', timezone_id='Asia/Seoul'); p=ctx.new_page(); errs=[]; p.on('pageerror',lambda e:errs.append(str(e)))
        p.goto('http://localhost:5173/?demo=1#/admin'); p.wait_for_selector('.ax-login-card')
        check(f'{name}: 로그인 가로 넘침 없음', overflow(p)<=1, str(overflow(p)))
        check(f'{name}: 로그인 카드가 화면 안', p.evaluate("(()=>{const r=document.querySelector('.ax-login-card').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth})()"))
        enter(p)
        bad=[]
        for s in SECS:
            p.evaluate(f"location.hash='#/admin/{s}'"); p.wait_for_function(f"document.title.includes('PPIPPI ADMIN') && !document.querySelector('.ax-main .ax-skel')",timeout=8000); p.wait_for_timeout(200)
            if overflow(p)>1 or p.query_selector('.ax-main .ax-error'): bad.append((s,overflow(p)))
        check(f'{name}: 16개 섹션 가로 넘침/오류 없음', not bad, str(bad))
        if w<900:
            check(f'{name}: 사이드바 기본 숨김', p.evaluate("document.querySelector('.ax-sidewrap').getBoundingClientRect().right<=0"))
            p.click('.ax-burger'); p.wait_for_timeout(300); check(f'{name}: 햄버거로 사이드바 열림', p.evaluate("document.querySelector('.ax-sidewrap').getBoundingClientRect().left>=0"))
            p.click('.ax-side a:has-text("회원 관리")'); p.wait_for_timeout(300); check(f'{name}: 메뉴 선택 시 닫힘', p.evaluate("document.querySelector('.ax-sidewrap').getBoundingClientRect().right<=0") and '#/admin/members' in p.url)
        else:
            check(f'{name}: 사이드바 고정 표시', p.evaluate("document.querySelector('.ax-sidewrap').getBoundingClientRect().left>=0 && document.querySelector('.ax-sidewrap').getBoundingClientRect().width>=60"))
        if w<=700:
            p.evaluate("location.hash='#/admin/members'"); p.wait_for_selector('.ax-table tbody tr'); check(f'{name}: 표가 카드형으로 전환', p.evaluate("getComputedStyle(document.querySelector('.ax-table thead')).display")=='none')
        check(f'{name}: JS 오류 없음', not errs, str(errs[:2])); ctx.close()
    # 테마/언어/접근성
    ctx=b.new_context(viewport={'width':1280,'height':860},locale='ko-KR', timezone_id='Asia/Seoul'); p=ctx.new_page(); enter(p)
    bg=lambda: p.evaluate("getComputedStyle(document.querySelector('.ax-root')).backgroundColor")
    d=bg(); p.click('.ax-icon-btn[aria-label="테마 전환"]'); l=bg(); check('라이트 테마 전환', d!=l, f'{d} {l}')
    check('현재 메뉴 aria-current', p.get_attribute('.ax-side a.on','aria-current')=='page')
    check('상단 알림 버튼 aria 라벨', p.get_attribute('.ax-icon-btn[aria-haspopup]','aria-label')=='알림')
    p.evaluate("location.hash='#/admin/members'"); p.wait_for_selector('.ax-table tbody tr'); p.locator('.ax-table tbody tr').first.click(); p.wait_for_selector('.ax-kv')
    p.click('button:has-text("회원 완전 삭제")'); p.wait_for_selector('.ax-modal'); check('모달 role=dialog + aria-modal', p.get_attribute('.ax-modal','role')=='dialog' and p.get_attribute('.ax-modal','aria-modal')=='true')
    p.keyboard.press('Escape'); p.wait_for_timeout(200); check('Esc 로 모달 닫힘', p.locator('.ax-modal').count()==0)
    # 언어: 저장된 prefs.lang 사용 → 재로딩 후 문구 변경
    check('언어 선택은 ko·en 두 가지뿐', sorted(p.eval_on_selector_all('.ax-top select.ax-lang option','o=>o.map(x=>x.value)'))==['en','ko'])
    for code,word in [('en','Dashboard'),('ko','대시보드')]:
        p.select_option('.ax-top select.ax-lang',code); p.wait_for_load_state('load'); p.wait_for_selector('.ax-shell',timeout=8000) if False else None
        p.wait_for_timeout(600)
        if p.locator('.ax-login-card').count(): enter(p)
        check(f'언어 {code}: 메뉴 번역', word in p.inner_text('.ax-side'), p.inner_text('.ax-side')[:40])
    b.close()
print('FAILS:',fails); raise SystemExit(1 if fails else 0)
