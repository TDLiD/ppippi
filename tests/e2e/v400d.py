"""v4.0.0: 게스트 제한 → 회원가입 유도 / 랜딩 간격·네온 글귀."""
from playwright.sync_api import sync_playwright
S="window.__ppippi.store.get()"; fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
with sync_playwright() as pw:
    b=pw.chromium.launch()
    for (w,h) in [(1440,900),(1280,720),(1920,1080)]:
        c=b.new_context(viewport={"width":w,"height":h}); p=c.new_page(); p.goto("http://localhost:5173/?demo=1"); p.wait_for_selector(".pcard"); p.wait_for_timeout(700)
        r=p.evaluate("""()=>{const q=s=>document.querySelector(s).getBoundingClientRect();const n=q('.neon'),g=q('.globe-fig'),pr=q('.promo'),t=q('.topbar');return {nt:n.top,tb:t.bottom,gap:pr.top-g.bottom,vis:getComputedStyle(document.querySelector('.neon')).visibility}}""")
        check(f"{w}x{h} 네온 글귀가 상단바 아래에 보임", r['nt']>=r['tb']+8, str(r))
        check(f"{w}x{h} 지구본↔홍보 간격 ≤130px", r['gap']<=130, str(r)); c.close()
    ctx=b.new_context(viewport={"width":1280,"height":900},geolocation={"latitude":-6.2088,"longitude":106.8456},permissions=["geolocation"],locale="ko-KR", timezone_id="Asia/Seoul")
    p=ctx.new_page(); errs=[]; p.on("pageerror",lambda e:errs.append(str(e)))
    p.goto("http://localhost:5173/?demo=1"); p.wait_for_selector("#agree"); p.check("#agree"); p.click("text=게스트로 시작하기"); p.wait_for_selector("#pf-name"); p.fill("#pf-name","게스트"); p.click("[data-gd=m]"); p.click("form button[type=submit]"); p.wait_for_selector("#tabbar",state="visible")
    check("게스트로 로그인됨", p.evaluate(S+".user.anonymous")==True)
    for tab in ["nearby","friends","inbox"]:
        p.click(f"#tabbar a[data-tab={tab}]") if p.locator(f"#tabbar a[data-tab={tab}]").count() else None
    p.click("#tabbar a[data-tab=nearby]"); p.wait_for_selector(".person",timeout=10000)
    check("탭 둘러보기는 가능(근처 목록 표시)", p.locator(".person").count()>0)
    p.click(".person [data-act=wave]"); p.wait_for_selector("#guest-gate",timeout=3000)
    check("게스트가 인사 → 회원가입 안내", "인사" in p.inner_text("#guest-gate") and p.evaluate(S+".chats.length")==0)
    check("가입 폼(이메일·아이디·비밀번호)", p.locator("#gg-email").count()==1 and p.locator("#gg-id").count()==1 and p.locator("#gg-pw").count()==1)
    p.click("#guest-gate [data-act=gg-later]"); p.wait_for_selector("#guest-gate",state="detached")
    check("나중에 하기 → 닫힘, 인사 안 감", p.evaluate(S+".sentWaves && Object.keys("+S+".sentWaves).length")==0)
    # 대화 제한: 서버/데모에 이미 있는 대화방에서 보내기 시도
    p.evaluate("window.__ppippi.backend._test.incomingWave('demo-w1','웨이브','m01')"); p.wait_for_timeout(300)
    r=p.evaluate("window.__ppippi.actions.sendMessage('x','hello')"); check("게스트 sendMessage 거부", r is False or r==False)
    p.wait_for_selector("#guest-gate",timeout=3000); p.keyboard.press("Escape"); p.wait_for_selector("#guest-gate",state="detached")
    # 가입하면 같은 화면에서 제한 해제
    p.click(".person [data-act=wave]"); p.wait_for_selector("#guest-gate")
    p.fill("#gg-email","a@b.com"); p.fill("#gg-id","guest01"); p.fill("#gg-pw","Abcd1234!x"); p.check("#gg-agree"); p.click("#guest-gate [data-act=gg-submit]")
    p.wait_for_function(S+".user && !"+S+".user.anonymous",timeout=6000)
    check("가입 후 회원 상태", True)
    check("페이지 오류 없음", not errs, str(errs))
    b.close()
import sys; sys.exit(1 if fails else 0)
