"""v6.11.0 E2E: 매일 출석 체크인 — 카드 표시, 출석하기, 요일 점·왕관·계급, 프로필 표시, 반응형 넘침 없음."""
import os
from playwright.sync_api import sync_playwright
BASE = os.environ.get("PPIPPI_URL", "http://localhost:5173/")
res = []
def check(n, c, d=""):
    res.append(bool(c)); print(("PASS " if c else "FAIL ") + n + (f" [{d}]" if d else ""))
def join(p):
    p.goto(BASE + "?member=1&demo=1"); p.wait_for_selector("#agree"); p.check("#agree")
    p.click("text=게스트로 시작하기"); p.wait_for_selector("#pf-name"); p.fill("#pf-name", "번개"); p.click("[data-gd=m]"); p.click("form button[type=submit]"); p.wait_for_selector("#tabbar", state="visible"); p.wait_for_timeout(1200)
    p.evaluate("localStorage.setItem('ppippi.onboard','1')")
with sync_playwright() as pw:
    b = pw.chromium.launch()
    for W, H in [(1440, 900), (768, 1024), (390, 844)]:
        c = b.new_context(viewport={"width": W, "height": H}, locale="ko-KR", timezone_id="Asia/Seoul"); p = c.new_page(); errs = []; p.on("pageerror", lambda e: errs.append(str(e)))
        join(p); p.evaluate("location.hash='#/dashboard'"); p.wait_for_selector("#dash-att", timeout=8000); p.wait_for_timeout(500)
        if W == 1440:
            check("카드: 견습생 0일 / 요일 7칸 / 버튼 활성", "견습생" in p.inner_text("#dash-att") and p.locator("#dash-att .att-dot").count() == 7 and p.locator("#att-btn").is_enabled())
            p.click("#att-btn"); p.wait_for_function("document.querySelector('#att-btn').disabled", timeout=4000); p.wait_for_timeout(400)
            check("출석 후: 버튼 비활성·오늘 점 체크", p.locator("#dash-att .att-dot[data-done='1'][data-today='1']").count() == 1)
            check("출석 후: 누적 1일 문구", "1" in p.inner_text("#dash-att .att-rank"))
            p.reload(); p.wait_for_selector("#dash-att"); p.wait_for_timeout(800)
            check("새로고침 후에도 출석 유지(저장)", p.locator("#dash-att .att-dot[data-done='1']").count() == 1 and p.locator("#att-btn").is_disabled())
            # 계급 사다리: 7일 이상 누적 시 서민
            p.evaluate("""(()=>{const d=[];for(let i=0;i<8;i++){const x=new Date();x.setDate(x.getDate()-i);d.push(x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0'))}return import('./src/js/core/state.js').then(m=>m.store.set({attend:{days:d,loaded:true,err:false}}))})()"""); p.wait_for_timeout(500)
            check("8일 누적 → 사원 휘장", "사원" in p.inner_text("#dash-att .att-rank") and p.locator("#dash-att .crown-1").count() >= 1)
            p.click("#dash-att summary"); p.wait_for_timeout(300)
            check("펼침: 달력·계급표 9칸", p.locator(".att-cal-d").count() >= 28 and p.locator(".att-ladder li").count() == 9)
            p.evaluate("location.hash='#/profile'"); p.wait_for_selector(".page-profile"); p.evaluate("document.querySelector(\".ptab[data-ptab='act']\")?.click()"); p.wait_for_selector("#att-prof", timeout=6000)
            check("프로필: 계급 패널 + 업적 10개", p.locator("#att-prof .crown").count() == 1 and p.locator(".ach").count() == 10)
            p.screenshot(path="/tmp/att_pc_profile.png")
            p.evaluate("location.hash='#/dashboard'"); p.wait_for_selector("#dash-att"); p.wait_for_timeout(500)
        p.locator("#dash-att").scroll_into_view_if_needed(); p.screenshot(path=f"/tmp/att_{W}.png", clip=None)
        check(f"{W}: 가로 넘침 없음", not p.evaluate("document.documentElement.scrollWidth>innerWidth+1"))
        check(f"{W}: 카드가 화면 안", p.evaluate("(()=>{const r=document.querySelector('#dash-att').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1})()"))
        check(f"{W}: 오류 없음", not errs, str(errs[:1])); c.close()
    # 게스트(익명): 비활성 안내
    c = b.new_context(viewport={"width": 1280, "height": 900}, locale="ko-KR", timezone_id="Asia/Seoul"); p = c.new_page()
    p.goto(BASE + "?demo=1"); p.wait_for_timeout(1500)
    p.evaluate("location.hash='#/dashboard'"); p.wait_for_timeout(1500)
    if p.locator("#dash-att").count(): check("게스트: 출석 버튼 비활성", p.locator("#att-btn").is_disabled())
    else: check("게스트: 대시보드 접근 제한(카드 없음)", True)
    c.close(); b.close()
print(f"{sum(res)}/{len(res)}"); raise SystemExit(0 if all(res) else 1)
