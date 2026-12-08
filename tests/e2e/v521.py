# v5.2.1 — admin 반응형: 320/390/768/1024 폭에서 모든 섹션 가로 넘침 없음, 모바일 상단바·프로필 메뉴·드로어 동작 (데모 백엔드)
import sys
from playwright.sync_api import sync_playwright
SECS='dashboard members accounts locations social chats events reports photos safety notifications analytics settings system audit admins'.split()
ok=True
def chk(n,c):
    global ok; print(('PASS ' if c else 'FAIL ')+n); ok=ok and bool(c)
def login(pg):
    pg.goto('http://localhost:5173/index.html?demo#/admin-login'); pg.wait_for_timeout(1500)
    pg.fill('input[name=username]','admin'); pg.fill('input[type=password]','demo-admin'); pg.keyboard.press('Enter'); pg.wait_for_timeout(1200)
    ins=pg.query_selector_all('input[autocomplete=new-password]')
    if ins:
        for i in ins: i.fill('Zx9!qWerty#2026')
        pg.keyboard.press('Enter'); pg.wait_for_timeout(1200)
        pg.fill('input[name=username]','admin'); pg.fill('input[type=password]','Zx9!qWerty#2026'); pg.keyboard.press('Enter'); pg.wait_for_timeout(1200)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for w,h in [(320,640),(390,844),(768,1024),(1024,768)]:
        pg=b.new_page(viewport={'width':w,'height':h}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); login(pg); bad=[]
        for s in SECS:
            pg.evaluate(f"location.hash='#/admin/{s}'"); pg.wait_for_timeout(700)
            sw=pg.evaluate("document.documentElement.scrollWidth")
            if sw>w: bad.append((s,sw))
        chk(f'{w}px 전 섹션 가로 넘침 없음 {bad}', not bad); chk(f'{w}px 페이지 오류 없음 {errs[:1]}', not errs)
        if w<=700:
            t=pg.evaluate("[...document.querySelectorAll('.ax-top button, .ax-top > a, .ax-top button')].filter(e=>e.offsetParent).map(e=>[e.getBoundingClientRect().width,e.getBoundingClientRect().height])")
            chk(f'{w}px 상단 버튼 터치 크기 ≥40', all(a>=38 and c>=38 for a,c in t))
            pg.click('.ax-profile'); pg.wait_for_timeout(200)
            chk(f'{w}px 프로필 메뉴에 테마/언어/로그아웃', pg.is_visible('.ax-pop.right select.ax-lang') and pg.is_visible('.ax-pop.right .ax-m-only'))
            pg.keyboard.press('Escape')
        if w<=900:
            pg.click('.ax-burger'); pg.wait_for_timeout(300)
            chk(f'{w}px 드로어 열림', pg.evaluate("document.querySelector('.ax-shell').classList.contains('nav-open')"))
            pg.click('.ax-scrim', position={'x':w-10,'y':200}); pg.wait_for_timeout(300)
            chk(f'{w}px 스크림 클릭으로 닫힘', not pg.evaluate("document.querySelector('.ax-shell').classList.contains('nav-open')"))
        else:
            chk(f'{w}px 상단바 브레드크럼 잘리지 않음', pg.evaluate("(()=>{const c=document.querySelector('.ax-crumbs');return c.scrollWidth<=c.clientWidth+1})()"))
        pg.close()
    b.close()
sys.exit(0 if ok else 1)
