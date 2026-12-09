"""v3.3.2 E2E: 위치 허용 후 재접속 시 '내 위치를 알려주세요' 안내가 다시 뜨지 않는다 (permissions.query 가 'prompt' 를 돌려주는 iOS Safari 상황을 흉내)."""
import os, sys
from playwright.sync_api import sync_playwright
BASE = os.environ.get("PPIPPI_URL", "http://localhost:5173/")
CHROME = sys.argv[1] if len(sys.argv) > 1 else "/usr/bin/google-chrome"
res = []
def check(n, c, d=""):
    res.append(bool(c)); print(("PASS " if c else "FAIL ") + n + (f" [{d}]" if d else ""))
S = "window.__ppippi.store.get()"
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=CHROME, args=["--no-sandbox"], headless=True)
    ctx = b.new_context(viewport={"width": 390, "height": 844}, geolocation={"latitude": -6.2088, "longitude": 106.8456}, permissions=["geolocation"], locale="ko-KR", timezone_id="Asia/Seoul")
    ctx.route(lambda u: any(h in u for h in ("unpkg.com", "openstreetmap.org", "gstatic.com")), lambda r: r.abort())
    # iOS Safari 흉내: 허용돼 있어도 항상 'prompt'
    ctx.add_init_script("if (navigator.permissions) navigator.permissions.query = async () => ({ state: 'prompt' });")
    p = ctx.new_page()
    p.goto(BASE + "?member=1&demo=1"); p.wait_for_selector("#agree"); p.check("#agree")
    p.click("text=게스트로 시작하기"); p.wait_for_selector("#pf-name"); p.fill("#pf-name", "위치"); p.click("[data-gd=m]"); p.click("form button[type=submit]"); p.wait_for_selector("#tabbar", state="visible")
    p.click("#tabbar a[data-tab=nearby]")
    check("첫 접속: 안내 화면(수동 허용 필요)", p.evaluate(f"{S}.locStatus") in ("idle", "asking", "ok"))
    p.wait_for_selector(".gate:not([hidden]) [data-act=locate]", timeout=4000); p.click("[data-act=locate]")
    p.wait_for_function(f"{S}.locStatus === 'ok'", timeout=6000)
    check("허용 후 위치 확인 성공 + 기억(locOk)", p.evaluate("JSON.parse(localStorage.getItem('ppippi.prefs')||'{}').locOk") is True)
    for i in range(3):  # 재접속(= 탭 폐기 후 다시 열기)을 여러 번 반복
        p.reload(); p.wait_for_selector("#tabbar", state="visible", timeout=8000)
        p.wait_for_function(f"{S}.locStatus === 'ok'", timeout=6000)
        check(f"재접속 {i+1}: 안내 없이 자동으로 위치 확인", p.evaluate(f"{S}.locStatus") == "ok" and not p.is_visible(".gate"))
    # 거부되면 기억 해제
    p.evaluate("window.__ppippi.actions.useManualLocation('seoul')")
    check("직접 지역 선택 시 자동 GPS 기억 해제", p.evaluate("JSON.parse(localStorage.getItem('ppippi.prefs')||'{}').locOk") is False)
    b.close()
print(f"\n{sum(res)}/{len(res)} passed"); sys.exit(0 if all(res) else 1)
