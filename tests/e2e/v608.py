"""v6.0.8: 언어를 바꿔도 보던 페이지(메인 페이지 포함)에 머문다."""
from playwright.sync_api import sync_playwright
fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
with sync_playwright() as pw:
    b=pw.chromium.launch(); ctx=b.new_context(viewport={"width":390,"height":800},geolocation={"latitude":-6.2088,"longitude":106.8456},permissions=["geolocation"],locale="ko-KR", timezone_id="Asia/Seoul")
    p=ctx.new_page(); errs=[]; p.on("pageerror",lambda e:errs.append(str(e)))
    p.goto("http://localhost:5173/?demo=1&member=1"); p.wait_for_selector("#agree"); p.check("#agree")
    p.click("text=게스트로 시작하기"); p.wait_for_selector("#pf-name"); p.fill("#pf-name","이모"); p.click("[data-gd=m]"); p.click("form button[type=submit]"); p.wait_for_selector("#tabbar",state="visible")
    p.click("#tabbar a[data-tab=nearby]"); p.wait_for_selector(".daily-card",timeout=10000)
    p.wait_for_function("document.querySelectorAll('.daily-card').length>=2",timeout=8000)
    p.click("#tabbar a[data-tab=nearby]")
    p.wait_for_selector("#tabbar",state="visible")
    def wait_reload():
        p.wait_for_load_state("load"); p.wait_for_timeout(1500)
    # 1) 메인 페이지(/welcome)에서 언어 변경 → 메인 페이지에 머문다
    p.click(".brand"); p.wait_for_function("location.hash.startsWith('#/welcome')",timeout=4000)
    p.wait_for_timeout(500)
    with p.expect_navigation():
        p.click("#lang-switch [data-lang=en]")
    wait_reload()
    check("메인 페이지에서 언어 변경 → 메인 페이지 유지", p.evaluate("location.hash").startswith("#/welcome"), p.evaluate("location.hash"))
    check("언어가 실제로 바뀜(EN)", p.evaluate("document.documentElement.lang")=="en")
    # 2) 다시 로고 없이 새로고침하면 보통대로 대시보드로(한 번만 유지)
    p.reload(); wait_reload()
    check("그 뒤 새로고침은 대시보드로", p.evaluate("location.hash").startswith("#/dashboard"), p.evaluate("location.hash"))
    # 3) 다른 페이지에서 언어 변경 → 그 페이지 유지
    p.evaluate("location.hash='#/nearby'"); p.wait_for_timeout(600)
    with p.expect_navigation():
        p.click("#lang-switch [data-lang=ko]")
    wait_reload()
    check("발견 탭에서 언어 변경 → 발견 탭 유지", p.evaluate("location.hash").startswith("#/nearby"), p.evaluate("location.hash"))
    check("페이지 오류 없음", not errs, str(errs))
    print('FAILS', fails)
    b.close()
