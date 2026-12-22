"""E2E 스모크 테스트 (데모 백엔드 기준).
사용:  python -m http.server 5173 &   →   python tests/e2e/smoke.py [chrome 경로]
필요:  pip install playwright  (시스템에 설치된 Chrome/Chromium 사용)
"""
import os
import sys
import time

from playwright.sync_api import sync_playwright

BASE = os.environ.get("PPIPPI_URL", "http://localhost:5173/")
CHROME = sys.argv[1] if len(sys.argv) > 1 else "/usr/bin/google-chrome"
OUT = os.path.join(os.path.dirname(__file__), "out")
os.makedirs(OUT, exist_ok=True)

results = []


def check(name, cond, detail=""):
    results.append((name, bool(cond), detail))
    print(("PASS " if cond else "FAIL ") + name + (f"  [{detail}]" if detail else ""))


def run():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROME, args=["--no-sandbox"], headless=True)
        ctx = browser.new_context(
            viewport={"width": 390, "height": 844},
            geolocation={"latitude": -6.2088, "longitude": 106.8456},
            permissions=["geolocation"],
            locale="ko-KR", timezone_id="Asia/Seoul",
        )
        # 외부 CDN/타일은 차단 → 지도 실패 시 우아한 대체 화면 검증
        ctx.route(lambda u: any(h in u for h in ("unpkg.com", "openstreetmap.org", "gstatic.com", "vendor/leaflet")), lambda r: r.abort())
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        page.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and errors.append(f"console: {m.text}"))

        # 1) 최초 로드: 버전 표시
        page.goto(BASE + "?member=1&demo=60&debug")
        page.wait_for_selector("#app-quote")
        check("상단에는 요일 글귀(버전 없음), version.js v6.20.3", page.locator("#app-version").count() == 0 and len(page.inner_text("#app-quote").strip()) > 5 and page.evaluate("import('./src/js/config/version.js').then(m => m.VERSION)") == "6.20.3")
        check("DEMO 배지 표시", page.is_visible("#mode-pill"))
        page.wait_for_selector("#agree")
        check("로그인 전: 동의 전에는 버튼 비활성", page.is_disabled("text=게스트로 시작하기"))
        page.screenshot(path=f"{OUT}/1-welcome.png")

        # 2) 게스트 로그인 + 프로필 생성
        page.check("#agree")
        page.click("text=게스트로 시작하기")
        page.wait_for_selector("#pf-name")
        page.fill("#pf-name", "테스터"); page.click("[data-gd=m]")
        page.fill("#pf-bio", "<b>XSS</b> 테스트 소개글")
        page.click(".chip:has-text('카페')")
        page.click(".chip:has-text('러닝')")
        page.click("button[type=submit]:has-text('시작하기')")
        page.wait_for_selector("#tabbar", state="visible")
        check("로그인 후 첫 화면은 대시보드 탭", "dashboard" in page.evaluate("location.hash"), page.evaluate("location.hash"))
        page.evaluate("location.hash = '#/nearby'")

        # 3) 근처 목록
        page.wait_for_selector(".person", timeout=8000)
        n = page.locator(".person").count()
        check("근처 사용자 카드가 렌더됨", n > 0, f"{n}명")
        check("하단 탭이 보임", page.is_visible("#tabbar"))
        check("로그인 후에도 상단 글귀 유지", len(page.inner_text("#app-quote").strip()) > 5)
        page.screenshot(path=f"{OUT}/2-nearby.png")

        # 반경 변경
        page.click(".seg[data-radius='1000']")
        page.wait_for_function("document.querySelector(\".seg[data-radius='1000']\").getAttribute('aria-checked')==='true'")
        time.sleep(1.2)
        n1 = page.locator(".person").count()
        page.click(".seg[data-radius='20000']")
        time.sleep(1.5)
        n20 = page.locator(".person").count()
        check("반경 1km ≤ 20km 결과 수", n1 <= n20, f"1km={n1}, 20km={n20}")

        # 4) 인사 → 상대 수락 → 채팅
        first = page.locator(".person").first
        first.locator("button.btn-primary").click()
        page.wait_for_selector(".toast")
        check("인사 후 버튼이 '인사함'으로 바뀜", "인사함" in first.locator("button.btn-primary").inner_text())
        page.wait_for_function("window.__ppippi.store.get().chats.length > 0", timeout=6000)
        check("상대가 수락하면 채팅방이 생김", True)
        page.wait_for_function("document.querySelector('.person .btn-primary')?.textContent.includes('채팅')", timeout=3000)
        check("카드 버튼이 '채팅'으로 바뀜", True)

        page.click("#tabbar a[data-tab=inbox]")
        page.click("button[data-tab=chats]")
        page.wait_for_selector("a.row.link")
        page.click("a.row.link")
        page.wait_for_selector(".composer input")
        check("채팅 화면에서는 하단 탭이 숨겨짐", not page.is_visible("#tabbar"))
        page.wait_for_selector(".msg.theirs", timeout=4000)
        page.fill(".composer input", "안녕하세요! <img src=x onerror=alert(1)>")
        page.press(".composer input", "Enter")
        page.wait_for_selector(".msg.mine")
        check("내 메시지가 표시됨", page.locator(".msg.mine").count() == 1)
        check("메시지 HTML 이 이스케이프됨(XSS 방지)", page.locator(".msg.mine img").count() == 0)
        page.wait_for_function("document.querySelectorAll('.msg.theirs').length >= 2", timeout=6000)
        check("상대 답장 수신", True)
        page.screenshot(path=f"{OUT}/3-chat.png")

        # 5) 지도: CDN 차단 → 대체 화면
        page.goto(BASE + "?member=1&demo=60#/map")
        page.wait_for_selector("#agree, .person, .map-hint", timeout=8000)
        page.wait_for_selector("#tabbar a[data-tab=map]", state="visible", timeout=8000)
        page.wait_for_selector(".map-hint-error", timeout=8000)
        check("지도 로딩 실패 시 목록 이동 안내(우아한 대체)", page.is_visible(".map-hint-error a[href='#/nearby']"))
        page.screenshot(path=f"{OUT}/4-map-fallback.png")

        # 6) 프로필/설정
        page.click("#tabbar a[data-tab=profile]")
        page.wait_for_selector(".page-profile"); page.evaluate("document.querySelector(\".ptab[data-ptab='set']\")?.click()")  # v6.20.3: 폰에서는 공개 스위치가 '공개·설정' 탭에 있다
        page.wait_for_selector("#vis")
        page.locator("#vis").uncheck()
        check("숨김 모드 전환", page.evaluate("window.__ppippi.store.get().visible === false"))
        check("프로필 화면에 버전 정보", "v6.20.3" in page.inner_text(".about"))
        page.screenshot(path=f"{OUT}/5-profile.png")

        # 7) 부하: 사용자 1500명 → 화면/메모리 상한 유지
        ctx2 = browser.new_context(
            viewport={"width": 390, "height": 844},
            geolocation={"latitude": -6.2088, "longitude": 106.8456},
            permissions=["geolocation"], locale="ko-KR", timezone_id="Asia/Seoul",
        )
        ctx2.route(lambda u: any(h in u for h in ("unpkg.com", "openstreetmap.org", "gstatic.com", "vendor/leaflet")), lambda r: r.abort())
        page2 = ctx2.new_page()
        page2.on("pageerror", lambda e: errors.append(f"pageerror(stress): {e}"))
        page2.goto(BASE + "?member=1&demo=1500&debug")
        page2.wait_for_selector("#agree")
        page2.check("#agree")
        page2.click("text=게스트로 시작하기")
        page2.wait_for_selector("#pf-name")
        page2.fill("#pf-name", "부하"); page2.click("[data-gd=m]")
        page2.click("button[type=submit]:has-text('시작하기')")
        page2.wait_for_selector("#tabbar", state="visible")
        page2.evaluate("location.hash = '#/nearby'")
        page2.wait_for_selector(".person", timeout=10000)
        page2.click(".seg[data-radius='20000']")
        time.sleep(2.0)
        cnt = page2.locator(".person").count()
        dom = page2.evaluate("document.getElementsByTagName('*').length")
        heap = page2.evaluate("performance.memory ? Math.round(performance.memory.usedJSHeapSize/1048576*10)/10 : -1")
        qms = page2.evaluate("(()=>{const m=window.__ppippi; return 0})()")
        check("1500명 환경에서도 화면 카드 ≤ 60", 0 < cnt <= 60, f"cards={cnt}")
        check("DOM 노드 수 합리적 (< 2600)", dom < 2600, f"dom={dom}")
        print(f"INFO heap={heap}MB dom={dom} cards={cnt}")
        print("INFO debug overlay:", page2.inner_text(".debug"))
        page2.screenshot(path=f"{OUT}/6-stress.png")

        check("콘솔/페이지 오류 없음", not errors, "; ".join(errors[:3]))
        browser.close()

    failed = [r for r in results if not r[1]]
    print(f"\n{len(results) - len(failed)}/{len(results)} passed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    run()
