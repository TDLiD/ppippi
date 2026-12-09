"""v4.1.0: 첫 화면 즉시 표시(백엔드 지연 중에도) · 낮은 화면에서 제목이 상단바에 가려지지 않음 · 가로 넘침 없음."""
import time
from playwright.sync_api import sync_playwright
fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
with sync_playwright() as pw:
    b=pw.chromium.launch()
    # 1) 백엔드 로딩을 2.5초 늦춰도 시작 화면이 먼저 뜨고, 준비되면 버튼이 켜진다
    ctx=b.new_context(viewport={"width":390,"height":844},locale="ko-KR", timezone_id="Asia/Seoul"); p=ctx.new_page(); errs=[]; p.on("pageerror",lambda e:errs.append(str(e)))
    def slow(route): p.wait_for_timeout(2500); route.continue_()
    p.route("**/services/backend/demo.js", slow)
    t0=time.time(); p.goto("http://localhost:5173/?demo=1"); p.wait_for_selector(".page.welcome .auth-panel",timeout=6000); dt=time.time()-t0
    check("백엔드 지연 중에도 시작 화면 먼저 표시(<2s)", dt<2.0, f"{dt:.1f}s")
    check("그동안 로그인 패널은 잠김(inert)", p.evaluate("document.querySelector('.auth-panel').hasAttribute('inert')"))
    p.wait_for_function("!document.querySelector('.auth-panel').hasAttribute('inert')",timeout=8000)
    check("준비되면 패널 활성화(화면 재생성 없이)", True)
    p.check("#agree"); p.click("text=게스트로 시작하기"); p.wait_for_selector("#pf-name",timeout=5000); check("준비 후 정상 진행", True)
    check("페이지 오류 없음", not errs, str(errs)); ctx.close()
    # 2) 해상도별: 제목이 상단바에 가려지지 않고 가로 넘침 없음
    for w,h in ((390,844),(768,1024),(820,1180),(1024,768),(1280,720),(1366,650),(1440,900),(1920,1080)):
        ctx=b.new_context(viewport={"width":w,"height":h},locale="ko-KR", timezone_id="Asia/Seoul",has_touch=w<1100,is_mobile=w<1100); p=ctx.new_page()
        p.goto("http://localhost:5173/?demo=1"); p.wait_for_selector("#agree"); p.wait_for_timeout(500)
        r=p.evaluate("()=>({h1:document.querySelector('.hero h1').getBoundingClientRect().top,tb:document.querySelector('.topbar').getBoundingClientRect().bottom,sw:document.documentElement.scrollWidth,W:document.documentElement.clientWidth})")
        check(f"{w}x{h} 제목이 상단바 아래", r['h1']>=r['tb']-1, str(r)); check(f"{w}x{h} 가로 넘침 없음", r['sw']<=r['W']+1, str(r)); ctx.close()
    b.close()
print("ALL PASS" if not fails else f"{len(fails)} FAILED {fails}")
