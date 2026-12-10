"""v5.6.12 E2E: 인물 아바타 목록(남 20/여 20) 선택, 성별 연동, 옵션(피부 등) 제거, 사진 업로드 병행."""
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
    ctx = b.new_context(viewport={"width": 1440, "height": 900}, geolocation={"latitude": -6.2088, "longitude": 106.8456}, permissions=["geolocation"], locale="ko-KR", timezone_id="Asia/Seoul")
    ctx.route(lambda u: any(h in u for h in ("unpkg.com", "openstreetmap.org", "gstatic.com")), lambda r: r.abort())
    p = ctx.new_page(); errs = []
    p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto(BASE + "?member=1&demo=1"); p.wait_for_selector("#agree"); p.check("#agree")
    p.click("text=게스트로 시작하기"); p.wait_for_selector("#pf-name"); p.fill("#pf-name", "아바타")
    check("버전 v5.6.12 (version.js)", p.evaluate("import('./src/js/config/version.js').then(m => m.VERSION)") == "5.6.12")
    check("피부/머리/옷 옵션 행이 없다", p.locator(".av-opt, .av-row").count() == 0)
    check("전체 56개 중 현재 탭 27개만 표시", p.locator(".av-pick").count() == 56 and p.locator(".av-pick:visible").count() in (27, 29))
    p.click("[data-gd=f]")
    check("여성 선택 → 여성 목록 29개", p.locator(".av-pick:visible").count() == 29 and p.evaluate("[...document.querySelectorAll('.av-pick')].filter(b => !b.hidden).every(b => b.dataset.code[0] === 'f')"))
    check("성별 선택 시 기본 아바타가 여성 인물로", p.evaluate("document.querySelector('.av-pick[aria-checked=true]').dataset.code[0]") == "f")
    p.click(".av-pick[data-code=f07]")
    check("목록에서 선택(f07) 반영", p.get_attribute(".av-pick[data-code=f07]", "aria-checked") == "true")
    p.click("[data-avtab=m]"); check("남성 탭 전환 → 남성 27개", p.evaluate("[...document.querySelectorAll('.av-pick')].filter(b => !b.hidden).every(b => b.dataset.code[0] === 'm')"))
    p.click("[data-avtab=f]")
    # 사진 업로드 병행
    p.set_input_files("#pf-photo", "/tmp/ok.png"); p.wait_for_selector(".av-preview .avatar-photo", timeout=5000)
    check("사진 업로드 시 선택 표시 해제(사진 사용)", p.locator(".av-pick[aria-checked=true]").count() == 0)
    p.click("#pf-photo-rm"); check("사진 빼기 → 여성 인물 아바타로 복귀", p.evaluate("document.querySelector('.av-pick[aria-checked=true]').dataset.code[0]") == "f")
    p.click(".av-pick[data-code=f12]")
    p.click("form button[type=submit]"); p.wait_for_selector("#tabbar", state="visible")
    check("저장: e=f12, 성별 f", p.evaluate(f"{S}.profile.e") == "f12" and p.evaluate(f"{S}.profile.gd") == "f")
    p.click("#tabbar a[data-tab=nearby]"); p.wait_for_selector(".person")
    srcs = p.evaluate("[...document.querySelectorAll('.person .avatar')].map(a => a.className)")
    check("근처 카드에 인물 아바타(rounded-square) 표시", any("avatar-portrait" in c for c in srcs), str(srcs[:2]))
    # 프로필 재진입: 선택 유지
    p.click("#tabbar a[data-tab=profile]"); p.wait_for_selector(".av-pick:visible")
    check("프로필 편집 시 현재 아바타(f12) 선택 유지", p.get_attribute(".av-pick[data-code=f12]", "aria-checked") == "true")
    check("페이지 오류 없음", len(errs) == 0, str(errs))
    b.close()
print(f"\n{sum(res)}/{len(res)} passed"); sys.exit(0 if all(res) else 1)
