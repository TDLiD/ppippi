"""v4.0.0-C: 시간 제한 고스트(자동 해제) · 만료 후 재진입 시 해제."""
from playwright.sync_api import sync_playwright
S="window.__ppippi.store.get()"; fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
with sync_playwright() as pw:
    b=pw.chromium.launch(); ctx=b.new_context(viewport={"width":1280,"height":900},geolocation={"latitude":-6.2088,"longitude":106.8456},permissions=["geolocation"],locale="ko-KR", timezone_id="Asia/Seoul")
    p=ctx.new_page(); errs=[]; p.on("pageerror",lambda e:errs.append(str(e)))
    p.goto("http://localhost:5173/?demo=1&member=1"); p.wait_for_selector("#agree"); p.check("#agree")
    p.click("text=게스트로 시작하기"); p.wait_for_selector("#pf-name"); p.fill("#pf-name","고스트"); p.click("[data-gd=m]"); p.click("form button[type=submit]"); p.wait_for_selector("#tabbar",state="visible")
    p.evaluate("window.__ppippi.backend._test.addFriend('demo-f1','친구A')")
    p.goto("http://localhost:5173/?demo=1&member=1#/friends"); p.wait_for_selector("#share-card")
    check("고스트 버튼 3종(1시간/8시간/직접)", p.locator("#share-card [data-act=ghost]").count()==3)
    p.click("#share-card [data-act=ghost][data-for='1h']"); p.wait_for_function(S+".visible===false")
    u=p.evaluate(S+".ghostUntil"); import time
    check("1시간 뒤 해제 시각 저장", 3500e3 < u-time.time()*1000 < 3700e3, str(u))
    try: p.wait_for_function("document.querySelector('#share-card').innerText.includes('자동 해제')",timeout=4000); ok=True
    except Exception: ok=False
    check("공유 카드에 자동 해제 시각", ok, p.inner_text("#share-card"))
    # 만료 시각을 과거로 만들고 재진입 → 해제
    p.evaluate("window.__ppippi.actions.setGhost(true, 1500)"); p.wait_for_function(S+".visible===false")
    p.wait_for_function(S+".visible===true", timeout=6000); check("시간이 지나면 자동으로 다시 보임", p.evaluate(S+".share.m")!="ghost", p.evaluate(S+".share.m"))
    p.click("#share-card [data-act=ghost][data-for=manual]"); p.wait_for_function(S+".visible===false")
    check("직접 해제 방식은 시한 없음", p.evaluate(S+".ghostUntil")==0)
    p.click("#share-card [data-act=unghost]"); p.wait_for_function(S+".visible===true")
    check("페이지 오류 없음", not errs, str(errs))
    b.close()
import sys; sys.exit(1 if fails else 0)
