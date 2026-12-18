"""v3.16.0 → v5.6.12 갱신: 운영 기능은 관리자 센터(v500a/v500b)로 이전·확장됨.
이 테스트는 '회원 앱에서의 접근 통제'를 확인한다: 일반(데모) 회원은 관리자 패널이 없고, 예전 ?admin=1 플래그는 더 이상 권한을 주지 않으며,
#/admin 으로 가면 회원 앱이 아니라 별도의 관리자 로그인 화면이 열린다."""
from playwright.sync_api import sync_playwright
fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
def start(p,url):
    p.goto(url); p.wait_for_selector("#agree"); p.check("#agree")
    p.click("text=게스트로 시작하기"); p.wait_for_selector("#pf-name"); p.fill("#pf-name","운영"); p.click("[data-gd=m]"); p.click("form button[type=submit]")
with sync_playwright() as pw:
    b=pw.chromium.launch()
    for flag in ["", "&admin=1"]:
        c=b.new_context(viewport={"width":1280,"height":900},geolocation={"latitude":-6.2,"longitude":106.8},permissions=["geolocation"],locale="ko-KR", timezone_id="Asia/Seoul")
        p=c.new_page(); errs=[]; p.on("pageerror",lambda e:errs.append(str(e)))
        start(p,"http://localhost:5173/?demo=1&member=1"+flag)
        p.click("#tabbar a[data-tab=profile]"); p.wait_for_selector(".page-profile"); p.evaluate("document.querySelector(\".ptab[data-ptab='set']\")?.click()"); p.wait_for_selector("#app-panel"); p.wait_for_timeout(300)
        check(f"회원 앱: 관리자 패널 숨김 (flag='{flag}')", p.is_hidden("#admin-panel"))
        p.evaluate("location.hash='#/admin'"); p.wait_for_selector(".ax-login-card",timeout=8000)
        check(f"#/admin → 별도 관리자 로그인(flag='{flag}')", '#/admin-login' in p.url and p.is_hidden("#tabbar"))
        check("회원 화면 요소가 관리자 화면에 섞이지 않음", p.locator(".topbar").count()==1 and not p.is_visible(".topbar"))
        check("JS 오류 없음", not errs, str(errs[:2])); c.close()
    b.close()
print("FAILS:",fails); raise SystemExit(1 if fails else 0)
