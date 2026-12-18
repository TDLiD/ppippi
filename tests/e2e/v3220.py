"""v3.22.0: 큰 글씨 · 간단 모드."""
from playwright.sync_api import sync_playwright
fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
with sync_playwright() as pw:
    b=pw.chromium.launch(); ctx=b.new_context(viewport={"width":390,"height":800},geolocation={"latitude":-6.2088,"longitude":106.8456},permissions=["geolocation"],locale="ko-KR", timezone_id="Asia/Seoul")
    p=ctx.new_page(); errs=[]; p.on("pageerror",lambda e:errs.append(str(e)))
    p.goto("http://localhost:5173/?demo=1&member=1"); p.wait_for_selector("#agree"); p.check("#agree")
    p.click("text=게스트로 시작하기"); p.wait_for_selector("#pf-name"); p.fill("#pf-name","큰글씨"); p.click("[data-gd=m]"); p.click("form button[type=submit]"); p.wait_for_selector("#tabbar",state="visible")
    fs=lambda:p.evaluate("parseFloat(getComputedStyle(document.body).fontSize)")
    base=fs(); check("기본 15px", base==15, str(base))
    p.click("#tabbar a[data-tab=profile]"); p.wait_for_selector(".page-profile"); p.evaluate("document.querySelector(\".ptab[data-ptab='set']\")?.click()"); p.wait_for_selector("#fs-select")
    p.select_option("#fs-select","lg"); check("크게 → 18px", fs()==18, str(fs()))
    p.select_option("#fs-select","xl"); check("아주 크게 → 21px", fs()==21)
    check("가로 넘침 없음(xl)", p.evaluate("document.documentElement.scrollWidth<=window.innerWidth+1"))
    check("탭바 5개 모두 보임", p.locator("#tabbar a:visible").count()==5)
    p.check("#simple-mode"); check("간단 모드 → 지도 탭 숨김", p.locator("#tabbar a[data-tab=map]").is_hidden() and p.locator("#tabbar a:visible").count()==4)
    p.reload(); p.wait_for_selector("#tabbar",state="visible")
    check("새로고침 후 유지", fs()==21 and p.locator("#tabbar a[data-tab=map]").is_hidden())
    p.click("#tabbar a[data-tab=profile]"); p.wait_for_selector(".page-profile"); p.evaluate("document.querySelector(\".ptab[data-ptab='set']\")?.click()"); p.select_option("#fs-select","md"); p.uncheck("#simple-mode")
    check("원래대로", fs()==15 and p.locator("#tabbar a:visible").count()==5)
    check("페이지 오류 없음", not errs, str(errs))
    b.close()
print("ALL PASS" if not fails else f"FAILED {fails}")
raise SystemExit(1 if fails else 0)
