"""v4.0.0: 로고 교체(핀 제거) + 이메일 중복 확인."""
from playwright.sync_api import sync_playwright
fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
with sync_playwright() as pw:
    b=pw.chromium.launch(); p=b.new_context(viewport={"width":1280,"height":800},locale="ko-KR", timezone_id="Asia/Seoul").new_page(); errs=[]; p.on("pageerror",lambda e:errs.append(str(e)))
    p.goto("http://localhost:5173/?demo=1"); p.wait_for_selector("#agree")
    check("📍 핀 제거, 로고 이미지 표시", "📍" not in p.inner_text(".brand") and p.evaluate("(()=>{const i=document.querySelector('.brand img.brand-mark');return !!i&&i.complete&&i.naturalWidth>0})()"))
    check("v4.1.0: 가로형 로고(logo2)에 브랜드명 포함", "logo2" in p.get_attribute(".brand img.brand-mark","src") and p.get_attribute(".brand img.brand-mark","alt")=="ppippi")
    b1=p.locator(".brand").bounding_box(); check("로고 높이 40~48px", 40<=p.evaluate("document.querySelector('.brand img').offsetHeight")<=48, str(b1))
    p.check("#agree"); p.click("#go-signup"); p.wait_for_selector("#su-email")
    p.fill("#su-email","bad"); p.click("#su-email-check"); p.wait_for_timeout(300)
    check("잘못된 이메일 안내", "올바른" in p.inner_text(".page"))
    p.fill("#su-email","new@test.com"); p.click("#su-email-check"); p.wait_for_function("document.body.innerText.includes('사용할 수 있는 이메일')",timeout=3000)
    check("새 이메일은 사용 가능", True)
    # 기존 계정 만들기
    p.fill("#su-id","dupuser1"); p.fill("#su-pw","Abcd1234!x"); p.fill("#su-pw2","Abcd1234!x"); p.check("#su-agree"); p.click("#su-submit"); p.wait_for_selector("#sd-go",timeout=6000); p.click("#sd-go"); p.wait_for_selector("#pf-name",timeout=6000)
    p.evaluate("window.__ppippi.actions.signOut()"); p.wait_for_selector("#agree",timeout=6000)
    p.check("#agree"); p.click("#go-signup"); p.wait_for_selector("#su-email")
    p.fill("#su-email","New@Test.com"); p.click("#su-email-check"); p.wait_for_function("document.body.innerText.includes('이미 가입된 이메일')",timeout=3000)
    check("이미 가입된 이메일(대소문자 무관) → 중복 안내", True)
    p.fill("#su-id","other1"); p.fill("#su-pw","Abcd1234!x"); p.fill("#su-pw2","Abcd1234!x"); p.check("#su-agree"); p.click("#su-submit"); p.wait_for_timeout(700)
    check("중복 이메일로는 가입 진행 안 됨", p.locator("#pf-name").count()==0)
    check("페이지 오류 없음", not errs, str(errs)); b.close()
import sys; sys.exit(1 if fails else 0)
