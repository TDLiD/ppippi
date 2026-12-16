"""v3.2 E2E (데모 백엔드): 회원가입(검증·중복확인)/로그인(아이디·이메일)/비밀번호 찾기/로그아웃·재로그인, 동의 저장, 기기별 반응형(phone/tablet/desktop)."""
import os, sys
from playwright.sync_api import sync_playwright
BASE = os.environ.get("PPIPPI_URL", "http://localhost:5173/")
CHROME = sys.argv[1] if len(sys.argv) > 1 else "/usr/bin/google-chrome"
res = []
def check(n, c, d=""):
    res.append(bool(c)); print(("PASS " if c else "FAIL ") + n + (f" [{d}]" if d else ""))
def new_page(b, w, h, **kw):
    ctx = b.new_context(viewport={"width": w, "height": h}, geolocation={"latitude": -6.2088, "longitude": 106.8456}, permissions=["geolocation"], locale="ko-KR", timezone_id="Asia/Seoul", **kw)
    ctx.route(lambda u: any(x in u for x in ("unpkg.com", "openstreetmap.org", "gstatic.com")), lambda r: r.abort())
    p = ctx.new_page(); p.errs = []; p.on("pageerror", lambda e: p.errs.append(str(e)))
    return ctx, p
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=CHROME, args=["--no-sandbox"], headless=True)
    ctx, p = new_page(b, 1280, 800)
    p.goto(BASE + "?member=1&demo=1"); p.wait_for_selector("#agree")
    check("시작 화면: Google·게스트·로그인·회원가입 4개 버튼", all(p.locator(s).count() for s in ("text=Google로 계속하기", "text=게스트로 시작하기", "#go-login", "#go-signup")))
    check("동의 전: Google/게스트/회원가입 비활성, 로그인은 가능", p.is_disabled("text=게스트로 시작하기") and p.is_disabled("#go-signup") and p.is_enabled("#go-login"))
    p.check("#agree"); check("동의 후 활성화", p.is_enabled("text=게스트로 시작하기") and p.is_enabled("#go-signup"))
    # 회원가입 폼 검증
    p.click("#go-signup"); p.wait_for_selector("#su-email")
    check("가입: 동의 체크가 유지됨", p.is_checked("#su-agree"))
    check("가입: 초기 제출 버튼 비활성", p.is_disabled("#su-submit"))
    p.fill("#su-email", "alex@example.com"); p.fill("#su-id", "Alex_Kim")
    p.fill("#su-pw", "abcdefg"); # 7자·숫자 없음
    ok = lambda k: p.get_attribute(f"li[data-rule={k}]", "data-ok")
    check("비밀번호 규칙 실시간 표시(약한 값)", ok("len") == "false" and ok("letter") == "true" and ok("mix") == "false")
    p.fill("#su-pw", "abcdefghi1"); check("비밀번호 규칙 모두 충족", all(ok(k) == "true" for k in ("len", "letter", "mix")))
    p.fill("#su-pw2", "abcdefghi2"); check("비밀번호 확인 불일치 안내", "일치하지" in p.inner_text(".field:has(#su-pw2)"))
    check("불일치면 가입 버튼 비활성", p.is_disabled("#su-submit"))
    p.fill("#su-pw2", "abcdefghi1"); check("모두 충족 시 가입 버튼 활성", p.is_enabled("#su-submit"))
    p.click("#su-check"); p.wait_for_function("document.querySelector('.field:has(#su-id) .form-msg').textContent.includes('사용할 수')", timeout=4000)
    check("아이디 중복확인: 사용 가능", True)
    p.fill("#su-id", "a!"); p.click("#su-check"); p.wait_for_timeout(200)
    check("아이디 형식 오류 안내", "형식" in p.inner_text(".field:has(#su-id)"))
    p.fill("#su-id", "Alex_Kim")
    p.click("#su-submit"); p.wait_for_selector("#sd-go", timeout=6000); p.click("#sd-go"); p.wait_for_selector("#pf-name", timeout=6000)
    check("가입 성공 → 프로필 만들기(닉네임만 필수)", True)
    p.fill("#pf-name", "알렉스"); p.click("[data-gd=m]"); p.click("form button[type=submit]"); p.wait_for_selector("#tabbar", state="visible")
    prof = p.evaluate("window.__ppippi.store.get().profile")
    check("프로필에 동의(ag)·만18세(a18)·아이디(u) 저장", prof.get("a18") is True and isinstance(prof.get("ag"), int) and prof.get("u") == "alex_kim", str({k: prof.get(k) for k in ("ag", "a18", "u")}))
    # 로그아웃
    p.evaluate("window.__ppippi.actions.signOut()"); p.wait_for_selector("#agree", timeout=6000)
    # 중복 아이디
    p.check("#agree"); p.click("#go-signup"); p.wait_for_selector("#su-email")
    p.fill("#su-email", "other@example.com"); p.fill("#su-id", "alex_kim"); p.fill("#su-pw", "abcdefghi1"); p.fill("#su-pw2", "abcdefghi1")
    p.click("#su-check"); p.wait_for_function("document.querySelector('.field:has(#su-id) .form-msg').textContent.includes('이미')", timeout=4000)
    check("중복 아이디 거절", True)
    p.click("text=← 처음으로"); p.wait_for_selector("#go-login")
    # 로그인: 아이디 / 이메일 / 오류
    p.click("#go-login"); p.wait_for_selector("#lg-id")
    p.fill("#lg-id", "alex_kim"); p.fill("#lg-pw", "Wrong1!x"); p.click("#lg-submit"); p.wait_for_selector(".form-msg:not([hidden])", timeout=4000)
    check("잘못된 비밀번호: 일반화된 오류(계정 존재 비노출)", "올바르지" in p.inner_text(".form-msg"))
    p.fill("#lg-id", "nobody"); p.fill("#lg-pw", "abcdefghi1"); p.click("#lg-submit"); p.wait_for_timeout(500)
    check("없는 아이디도 같은 오류 문구", "올바르지" in p.inner_text(".form-msg"))
    p.fill("#lg-id", "ALEX_KIM"); p.fill("#lg-pw", "abcdefghi1"); p.click("#lg-submit"); p.wait_for_selector("#tabbar", state="visible", timeout=6000)
    check("아이디(대소문자 무관)+비밀번호로 로그인, 기존 프로필 복원", p.evaluate("window.__ppippi.store.get().profile?.n") == "알렉스")
    p.evaluate("window.__ppippi.actions.signOut()"); p.wait_for_selector("#go-login", timeout=6000)
    p.click("#go-login"); p.fill("#lg-id", "alex@example.com"); p.fill("#lg-pw", "abcdefghi1"); p.click("#lg-submit"); p.wait_for_selector("#tabbar", state="visible", timeout=6000)
    check("이메일+비밀번호로도 로그인", True)
    p.evaluate("window.__ppippi.actions.signOut()"); p.wait_for_selector("#go-login", timeout=6000)
    # 비밀번호 찾기
    p.click("#go-login"); p.click("#go-reset"); p.wait_for_selector("#rs-id")
    p.fill("#rs-id", "bad"); p.fill("#rs-id", "no-at-but-id"); p.click("#rs-submit"); p.wait_for_selector(".form-msg:not([hidden])", timeout=4000)
    check("비밀번호 찾기: 아이디로도 요청 가능, 동일 안내(존재 비노출)", "재설정 메일" in p.inner_text(".form-msg"))
    p.fill("#rs-id", "x@y"); p.click("#rs-submit"); p.wait_for_timeout(300)
    check("비밀번호 찾기: 잘못된 이메일 형식 안내", "올바른 이메일" in p.inner_text(".form-msg"))
    check("페이지 오류 없음(데스크톱)", not p.errs, "; ".join(p.errs[:2]))
    ctx.close()
    # ── 기기별 반응형 ──
    cases = [("phone 세로", 390, 844, "phone"), ("phone 가로(폭 844 → 레일)", 844, 390, "tablet"), ("tablet 세로", 820, 1180, "tablet"), ("tablet 가로", 1180, 820, "desktop"), ("desktop", 1440, 900, "desktop")]
    for name, w, h, layout in cases:
        ctx, p = new_page(b, w, h)
        p.goto(BASE + "?member=1&demo=1"); p.wait_for_selector("#agree"); p.check("#agree"); p.click("text=게스트로 시작하기")
        p.wait_for_selector("#pf-name"); p.fill("#pf-name", "T"); p.click("[data-gd=m]"); p.click("form button[type=submit]"); p.wait_for_selector("#tabbar", state="visible")
        got = p.evaluate("document.documentElement.dataset.layout")
        tb = p.eval_on_selector("#tabbar", "e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }")
        ver = p.eval_on_selector("#app-quote", "e => { const r = e.getBoundingClientRect(); return r.right <= innerWidth && r.left >= 0 && r.width > 0; }")
        overflow = p.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        if layout == "phone": layout_ok = tb["w"] >= w - 2 and tb["y"] > h / 2
        elif layout == "tablet": layout_ok = 70 < tb["w"] < 100 and tb["h"] > h / 2
        else: layout_ok = 200 < tb["w"] < 260 and tb["h"] > h / 2
        check(f"{name} ({w}×{h}): data-layout={layout}", got == layout, got)
        check(f"{name}: 내비 배치(하단 탭/레일/사이드바)", layout_ok, str(tb))
        check(f"{name}: 버전 표시가 화면 안에 보임", ver)
        check(f"{name}: 가로 스크롤 없음", overflow)
        p.click("#tabbar a[data-tab=nearby]"); p.wait_for_timeout(600)
        check(f"{name}: 페이지 오류 없음", not p.errs, "; ".join(p.errs[:2]))
        ctx.close()
    # 터치 기기 감지
    ctx, p = new_page(b, 390, 844, has_touch=True, is_mobile=True)
    p.goto(BASE + "?member=1&demo=1"); p.wait_for_selector("#agree")
    check("터치 기기 감지(data-input=touch)", p.evaluate("document.documentElement.dataset.input") == "touch")
    ctx.close()
    b.close()
print(f"{sum(res)}/{len(res)} passed"); sys.exit(0 if all(res) else 1)
