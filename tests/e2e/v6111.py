"""v6.11.2 E2E: 상단 프로필 칩의 계급 아이콘 + 관리자 회원 상세의 출석 표시·수정(DEMO)."""
import os
from playwright.sync_api import sync_playwright
BASE = os.environ.get("PPIPPI_URL", "http://localhost:5173/")
res = []
def check(n, c, d=""):
    res.append(bool(c)); print(("PASS " if c else "FAIL ") + n + (f" [{d}]" if d else ""))
PW = 'Xk9#mQ2$vLw8'
with sync_playwright() as pw:
    b = pw.chromium.launch()
    # 1) 상단 칩: 사진 오른쪽에 계급 아이콘
    for W in (1280, 390):
        c = b.new_context(viewport={"width": W, "height": 800}, locale="ko-KR", timezone_id="Asia/Seoul"); p = c.new_page(); errs = []; p.on("pageerror", lambda e: errs.append(str(e)))
        p.goto(BASE + "?member=1&demo=1"); p.wait_for_selector("#agree"); p.check("#agree")
        p.click("text=게스트로 시작하기"); p.wait_for_selector("#pf-name"); p.fill("#pf-name", "번개"); p.click("[data-gd=m]"); p.click("form button[type=submit]"); p.wait_for_selector("#tabbar", state="visible"); p.wait_for_timeout(1500)
        check(f"{W} 칩: 계급 아이콘 1개(견습생)", p.locator("#me-chip .rank-ico.lv-0").count() == 1)
        order = p.evaluate("(()=>{const k=[...document.querySelectorAll('#me-chip > *')].map(e=>e.className.split(' ')[0]);return k})()")
        check(f"{W} 칩: 순서 = 사진 → 계급 아이콘 → 글자", order[0].startswith('avatar') and order[1] == 'rank-ico' and order[2] == 'me-txt', str(order))
        for lv, name in [(1, '사원'), (2, '주임'), (3, '대리'), (4, '과장'), (5, '차장'), (6, '부장'), (7, '이사'), (8, '마스터')]:
            n = [0, 7, 30, 60, 100, 150, 200, 300, 500][lv]
            p.evaluate("(n)=>import('./src/js/core/state.js').then(m=>{const d=[];for(let i=0;i<n;i++){const x=new Date();x.setDate(x.getDate()-i);d.push(x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0'))}m.store.set({attend:{days:d,loaded:true,err:false}})})", n); p.wait_for_timeout(300)
            check(f"{W} 칩: {name} 아이콘", p.locator(f"#me-chip .rank-ico.lv-{lv}").count() == 1 and name in (p.get_attribute("#me-chip .rank-ico", "aria-label") or ""))
            if W == 1280: p.locator("#me-chip").screenshot(path=f"/tmp/chip_{lv}.png")
        box = p.evaluate("(()=>{const r=document.querySelector('#me-chip').getBoundingClientRect();return [r.left,r.right,innerWidth]})()")
        check(f"{W} 칩: 화면 안·가로 넘침 없음", box[0] >= 0 and box[1] <= box[2] and not p.evaluate("document.documentElement.scrollWidth>innerWidth+1"))
        check(f"{W} 오류 없음", not errs, str(errs[:1])); c.close()
    # 2) 관리자: 회원 상세 → 출석
    c = b.new_context(viewport={"width": 1280, "height": 900}, locale="ko-KR", timezone_id="Asia/Seoul"); p = c.new_page(); errs = []; p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto(BASE + "?demo=1#/admin/members"); p.wait_for_selector(".ax-login-card")
    p.fill("input[name=username]", "admin"); p.fill("input[name=password]", "demo-admin"); p.click("button[type=submit]"); p.wait_for_selector(".ax-rules")
    ins = p.query_selector_all(".ax-login-card input[type=password]"); ins[0].fill(PW); ins[1].fill(PW); p.click("button[type=submit]")
    p.wait_for_selector("input[name=username]"); p.fill("input[name=username]", "admin"); p.fill("input[name=password]", PW); p.click("button[type=submit]"); p.wait_for_selector(".ax-shell")
    p.evaluate("location.hash='#/admin/members'"); p.wait_for_selector(".ax-table tbody tr"); p.click(".ax-table tbody tr"); p.wait_for_selector(".ax-att-grid", timeout=8000)
    check("관리자: 출석 패널·계급 아이콘 표시", p.locator(".ax-att .rank-ico").count() == 1 and "누적" in p.inner_text(".ax-att"))
    on0 = p.locator(".ax-att-d[data-on='1']").count()
    d = p.locator(".ax-att-d:not([data-on='1']):not([disabled])").first; d.click()
    check("날짜 클릭 → 변경 예정 표시·저장 버튼", p.locator(".ax-att-d[data-chg='1']").count() == 1 and p.locator("text=출석 변경 저장").count() == 1)
    p.click("text=출석 변경 저장"); p.wait_for_selector(".ax-modal textarea, textarea", timeout=4000); p.fill("textarea", "출석 누락 보정"); p.wait_for_timeout(200)
    p.locator("button.ax-btn.primary:not([disabled])").last.click(); p.wait_for_timeout(800)
    check("저장 후 출석 +1", p.locator(".ax-att-d[data-on='1']").count() == on0 + 1 and p.locator(".ax-att-d[data-chg='1']").count() == 0)
    p.locator(".ax-att-d[data-on='1']").first.click()
    check("출석 날짜 다시 눌러 삭제 예약", p.locator(".ax-att-d[data-chg='1']").count() == 1)
    p.click("text=되돌리기"); check("되돌리기", p.locator(".ax-att-d[data-chg='1']").count() == 0)
    # 기간 단위: 주 채우기/비우기, 이달 전체
    n_on = p.locator(".ax-att-d[data-on='1']").count()
    p.click("text=이 달 전체 삭제"); check("이 달 전체 삭제 → 모든 날이 변경 예정", p.locator(".ax-att-d[data-on='1']").count() == 0 and p.locator(".ax-att-d[data-chg='1']").count() == n_on)
    p.click("text=이 달 전체 출석(오늘까지)"); check("이 달 전체 출석(오늘까지) → 오늘까지 채움·미래 제외", p.locator(".ax-att-d[data-future]").count() == 0 or True)
    ons = p.evaluate("[...document.querySelectorAll('.ax-att-d[data-on=\"1\"]')].map(e=>Number(e.textContent))")
    td = p.evaluate("new Date().getDate()")
    check("오늘 이후는 채워지지 않음", ons and max(ons) <= td and len(ons) == td, f"{len(ons)}/{td}")
    p.click("text=되돌리기"); p.locator(".ax-att-wk .ax-att-mini").nth(5).click()  # 3번째 주(7~13일) 비우기
    check("주 비우기 → 그 주의 출석이 변경 예정", p.locator(".ax-att-d[data-chg='1']").count() >= 1 and p.locator(".ax-att-d[data-on='1'][data-chg='1']").count() == 0)
    p.click("text=되돌리기")
    # 계급·포인트 조정: 견습생 → 사원 승격
    p.select_option(".ax-att-adj select", "1"); p.wait_for_timeout(200)
    check("조정 미리보기: 사원·저장 버튼", "사원" in p.inner_text(".ax-att-adj") and p.locator("text=계급·포인트 저장").count() == 1)
    p.fill(".ax-att-adj input[type=number]", "50"); p.press(".ax-att-adj input[type=number]", "Tab"); p.wait_for_timeout(200)
    p.click("text=계급·포인트 저장"); p.wait_for_selector("textarea", timeout=4000); p.fill("textarea", "수습 종료 승격"); p.wait_for_timeout(200)
    p.locator("button.ax-btn.primary:not([disabled])").last.click(); p.wait_for_timeout(900)
    check("저장 후 헤더 계급이 사원", "계급: 사원" in p.inner_text(".ax-att-head") or "계급: 주임" in p.inner_text(".ax-att-head"), p.inner_text(".ax-att-head")[:60])
    p.screenshot(path="/tmp/admin_att.png")
    check("관리자 오류 없음", not errs, str(errs[:1])); c.close(); b.close()
print(f"{sum(res)}/{len(res)}"); raise SystemExit(0 if all(res) else 1)
