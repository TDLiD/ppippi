"""v3.23.0: 프로필 질문 카드."""
from playwright.sync_api import sync_playwright
S="window.__ppippi.store.get()"; fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
with sync_playwright() as pw:
    b=pw.chromium.launch(); ctx=b.new_context(viewport={"width":1280,"height":900},geolocation={"latitude":-6.2088,"longitude":106.8456},permissions=["geolocation"],locale="ko-KR", timezone_id="Asia/Seoul")
    p=ctx.new_page(); errs=[]; p.on("pageerror",lambda e:errs.append(str(e)))
    p.goto("http://localhost:5173/?demo=1&member=1"); p.wait_for_selector("#agree"); p.check("#agree")
    p.click("text=게스트로 시작하기"); p.wait_for_selector("#pf-name"); p.fill("#pf-name","질문"); p.click("[data-gd=m]")
    check("가입 폼: 질문 고르기 전엔 답 입력칸 숨김", p.is_hidden("#pf-qa"))
    p.select_option("#pf-q","q3"); check("질문 고르면 입력칸 표시", p.is_visible("#pf-qa"))
    p.fill("#pf-qa","된장찌개 | 냉면"); p.click("form button[type=submit]"); p.wait_for_selector("#tabbar",state="visible")
    check("프로필에 저장(구분자 정리)", p.evaluate(f"{S}.profile.q")=="q3|된장찌개 냉면", p.evaluate(f"{S}.profile.q"))
    p.click("#tabbar a[data-tab=nearby]"); p.wait_for_selector(".person-card, .person",timeout=8000); p.wait_for_timeout(500)
    n=p.locator(".qline:visible").count()
    check("주변 사람 카드에 질문 한 줄 표시", n>=1, str(n))
    txt=p.locator(".qline:visible").first.inner_text()
    check("질문 문구 + 답", "—" in txt and "💬" in txt, txt)
    # 프로필 수정 → 질문 해제
    p.click("#tabbar a[data-tab=profile]"); p.wait_for_selector("#pf-q"); check("수정 폼에 기존 값 복원", p.input_value("#pf-q")=="q3" and "된장찌개" in p.input_value("#pf-qa"))
    p.select_option("#pf-q",""); p.click("form button[type=submit]"); p.wait_for_function(f"!{S}.profile.q",timeout=4000)
    check("선택 해제하면 저장값 삭제", True)
    check("페이지 오류 없음", not errs, str(errs))
    b.close()
print("ALL PASS" if not fails else f"FAILED {fails}")
raise SystemExit(1 if fails else 0)
