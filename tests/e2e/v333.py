"""v3.3.3 E2E: iOS 키보드가 열려 visualViewport 가 줄고(offsetTop>0) 페이지가 밀려 올라가도 채팅 화면(헤더·메시지·입력창)이 보이는 영역 안에 유지된다."""
import os, sys
from playwright.sync_api import sync_playwright
BASE = os.environ.get("PPIPPI_URL", "http://localhost:5173/")
CHROME = sys.argv[1] if len(sys.argv) > 1 else "/usr/bin/google-chrome"
res = []
def check(n, c, d=""):
    res.append(bool(c)); print(("PASS " if c else "FAIL ") + n + (f" [{d}]" if d else ""))
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=CHROME, args=["--no-sandbox"], headless=True)
    ctx = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, geolocation={"latitude": -6.2088, "longitude": 106.8456}, permissions=["geolocation"], locale="ko-KR", timezone_id="Asia/Seoul")
    ctx.route(lambda u: any(h in u for h in ("unpkg.com", "openstreetmap.org", "gstatic.com")), lambda r: r.abort())
    p = ctx.new_page(); errs = []
    p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto(BASE + "?member=1&demo=1"); p.wait_for_selector("#agree"); p.check("#agree")
    p.click("text=게스트로 시작하기"); p.wait_for_selector("#pf-name"); p.fill("#pf-name", "키보드"); p.click("[data-gd=m]"); p.click("form button[type=submit]"); p.wait_for_selector("#tabbar", state="visible")
    p.click("#tabbar a[data-tab=nearby]"); p.wait_for_selector(".person", timeout=10000)
    p.click(".person [data-act=wave]"); p.wait_for_function("window.__ppippi.store.get().chats.length > 0", timeout=10000)
    cid = p.evaluate("window.__ppippi.store.get().chats[0].id")
    p.evaluate(f"location.hash = '#/chat/{cid}'"); p.wait_for_selector(".composer"); p.wait_for_selector(".msgs .msg", timeout=8000)
    check("터치 기기: 앱 프레임 fixed", p.evaluate("getComputedStyle(document.querySelector('.app')).position") == "fixed")
    # iOS 흉내: 키보드 ≈ 336px → 보이는 높이 508, 레이아웃 뷰포트가 300px 밀려 올라감(offsetTop=300)
    p.evaluate("""() => { const vv = window.visualViewport; let h = 508, t = 300;
      Object.defineProperty(vv, 'height', { get: () => h, configurable: true });
      Object.defineProperty(vv, 'offsetTop', { get: () => t, configurable: true });
      window.__setVV = (hh, tt) => { h = hh; t = tt; vv.dispatchEvent(new Event('resize')); vv.dispatchEvent(new Event('scroll')); };
      window.__setVV(508, 300); }""")
    p.wait_for_timeout(300)
    r = p.evaluate("""() => { const q = (s) => document.querySelector(s).getBoundingClientRect(); const a = q('.app'), c = q('.composer'), hd = q('.chat-head'), m = q('.msgs'); return { aTop: a.top, aBot: a.bottom, cBot: c.bottom, hTop: hd.top, mH: m.height, kb: document.documentElement.classList.contains('kb-open') }; }""")
    check("앱 프레임이 밀린 뷰포트 위치(300)를 따라감", abs(r["aTop"] - 300) <= 1, str(r))
    check("앱 하단 = 보이는 영역 하단(808)", abs(r["aBot"] - 808) <= 1, str(r))
    check("입력창이 보이는 영역 하단에 위치", abs(r["cBot"] - 808) <= 1, str(r))
    check("채팅 헤더가 입력창 위에 있음(입력창이 상단으로 튀지 않음)", r["hTop"] < r["cBot"] - 150, str(r))
    check("메시지 영역 높이 확보(>150px)", r["mH"] > 150, str(r["mH"]))
    check("kb-open 클래스", r["kb"])
    # 키보드 닫힘
    p.evaluate("window.__setVV(844, 0)"); p.wait_for_timeout(300)
    r2 = p.evaluate("""() => { const a = document.querySelector('.app').getBoundingClientRect(); return { t: a.top, b: a.bottom, kb: document.documentElement.classList.contains('kb-open') }; }""")
    check("키보드 닫힘: 전체 화면 복귀", abs(r2["t"]) <= 1 and abs(r2["b"] - 844) <= 1 and not r2["kb"], str(r2))
    # 입력창 포커스 시 페이지 스크롤은 0 으로 유지
    p.focus(".composer .input"); p.wait_for_timeout(800)
    check("포커스 후 문서 스크롤 0", p.evaluate("window.scrollY") == 0)
    check("페이지 오류 없음", not errs, str(errs))
    b.close()
print(f"\n{sum(res)}/{len(res)} passed"); sys.exit(0 if all(res) else 1)
