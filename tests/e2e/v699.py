"""v6.12.9 E2E (데모 백엔드): 내 정보 > 계정 패널 — 로그인 ID·가입 이메일(마스킹/보기 전환)·비밀번호 변경(오류·성공·재로그인), 게스트는 이메일 없음 안내."""
import os, sys
from playwright.sync_api import sync_playwright
BASE = os.environ.get("PPIPPI_URL", "http://localhost:5173/")
res = []
def check(n, c, d=""):
    res.append(bool(c)); print(("PASS " if c else "FAIL ") + n + (f" [{d}]" if d else ""))
with sync_playwright() as pw:
    b = pw.chromium.launch()
    ctx = b.new_context(viewport={"width": 1280, "height": 900}, geolocation={"latitude": -6.2088, "longitude": 106.8456}, permissions=["geolocation"], locale="ko-KR", timezone_id="Asia/Seoul")
    p = ctx.new_page(); errs = []; p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto(BASE + "?member=1&demo=1"); p.wait_for_selector("#agree"); p.check("#agree")
    # 게스트: 이메일 없음 안내, 비밀번호 변경 없음
    p.click("text=게스트로 시작하기"); p.wait_for_selector("#pf-name"); p.fill("#pf-name", "게스트"); p.click("[data-gd=m]"); p.click("form button[type=submit]"); p.wait_for_selector("#tabbar", state="visible")
    p.evaluate("location.hash='#/profile'"); p.wait_for_selector(".acct-rows")
    check("게스트: 가입 이메일 없음 안내", "이메일이 없어요" in p.inner_text(".acct-rows"))
    check("게스트: 비밀번호 변경 버튼 없음", p.locator("#pw-open").count() == 0)
    p.evaluate("window.__ppippi.actions.signOut()"); p.wait_for_selector("#go-signup", timeout=6000)
    # 이메일 계정 가입
    p.check("#agree"); p.click("#go-signup"); p.wait_for_selector("#su-email")
    p.fill("#su-email", "alex@example.com"); p.fill("#su-id", "alex_kim"); p.fill("#su-pw", "abcdefghi1"); p.fill("#su-pw2", "abcdefghi1")
    p.click("#su-submit"); p.wait_for_selector("#sd-go", timeout=6000); p.click("#sd-go"); p.wait_for_selector("#pf-name", timeout=6000); p.fill("#pf-name", "알렉스"); p.click("[data-gd=m]"); p.click("form button[type=submit]"); p.wait_for_selector("#tabbar", state="visible")
    p.evaluate("location.hash='#/profile'"); p.wait_for_selector("#pw-open")
    t = p.inner_text(".acct-rows")
    check("로그인 ID 표시", "alex_kim" in t)
    check("이메일은 기본 마스킹", "al" in t and "alex@example.com" not in t and "@example.com" in t, t)
    p.click("#acct-email-toggle", force=True); check("보기: 전체 이메일", "alex@example.com" in p.inner_text(".acct-email"))
    p.click("#acct-email-toggle", force=True); check("숨기기: 다시 마스킹", "alex@example.com" not in p.inner_text(".acct-email"))
    # 비밀번호 변경
    check("변경 폼은 처음엔 접힘", p.is_hidden("#pw-form"))
    p.click("#pw-open", force=True); check("눌러서 펼침", p.is_visible("#pw-form"))
    check("입력 전 제출 비활성", p.is_disabled("#pw-submit"))
    p.fill("#pw-cur", "Wrong1!x"); p.fill("#pw-new", "abc"); check("약한 새 비밀번호: 부족 항목 안내", "10자" in p.inner_text("#pw-hint"))
    p.fill("#pw-new", "Newpass!12345"); p.fill("#pw-new2", "Newpass!22222"); check("확인 불일치 안내·비활성", "달라요" in p.inner_text("#pw-msg") and p.is_disabled("#pw-submit"))
    p.fill("#pw-new2", "Newpass!12345"); check("모두 충족 시 활성", p.is_enabled("#pw-submit"))
    p.click("#pw-submit", force=True); p.wait_for_function("document.querySelector('#pw-msg').textContent.includes('올바르지')", timeout=4000)
    check("현재 비밀번호 틀림: 오류 문구", "현재 비밀번호가 올바르지" in p.inner_text("#pw-msg"))
    p.fill("#pw-cur", "abcdefghi1"); p.click("#pw-submit", force=True); p.wait_for_function("document.querySelector('#pw-form').hidden", timeout=4000)
    check("성공: 폼 닫힘 + 완료 토스트", "바꿨어요" in p.inner_text(".toasts, body"))
    # 새 비밀번호로 재로그인, 옛 비밀번호는 거부
    p.evaluate("window.__ppippi.actions.signOut()"); p.wait_for_selector("#go-login", timeout=6000)
    p.click("#go-login"); p.fill("#lg-id", "alex_kim"); p.fill("#lg-pw", "abcdefghi1"); p.click("#lg-submit"); p.wait_for_selector(".form-msg:not([hidden])", timeout=4000)
    check("옛 비밀번호로는 로그인 불가", "올바르지" in p.inner_text(".form-msg"))
    p.fill("#lg-pw", "Newpass!12345"); p.click("#lg-submit"); p.wait_for_selector("#tabbar", state="visible", timeout=6000)
    check("새 비밀번호로 로그인", p.evaluate("window.__ppippi.store.get().profile?.n") == "알렉스")
    check("JS 오류 없음", not errs, str(errs[:2]))
    ctx.close(); b.close()
print(f"{sum(res)}/{len(res)} passed"); sys.exit(0 if all(res) else 1)
