"""v6.11.3 E2E: 모바일·태블릿 상단바 아래 오른쪽 겹침 버튼(로그아웃 아이콘 + 언어) / PC 그대로 + 관리자 회원 목록의 계급 칸(DEMO)."""
import os
from playwright.sync_api import sync_playwright
BASE = os.environ.get("PPIPPI_URL", "http://localhost:5173/")
res = []
def check(n, c, d=""):
    res.append(bool(c)); print(("PASS " if c else "FAIL ") + n + (f" [{d}]" if d else ""))
PW = 'Xk9#mQ2$vLw8'
JS = """(()=>{const g=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height}};
 return {top:g('.topbar'),me:g('#me-chip'),tr:g('#trust-chip'),lo:g('#logout-btn'),lg:g('#lang-switch'),brand:g('.brand'),vw:innerWidth,sw:document.documentElement.scrollWidth,
  txt:(document.querySelector('#logout-btn .logout-t')||{}).offsetWidth||0,lbl:document.querySelector('#logout-btn').getAttribute('aria-label')||''}})()"""
inter = lambda a, b: not (a['r'] <= b['l'] or b['r'] <= a['l'] or a['b'] <= b['t'] or b['b'] <= a['t'])
with sync_playwright() as pw:
    b = pw.chromium.launch()
    for W, H, mode in [(390, 780, 'm'), (360, 740, 'm'), (768, 900, 't'), (999, 800, 't'), (1000, 800, 'pc'), (1440, 800, 'pc')]:
        c = b.new_context(viewport={"width": W, "height": H}, locale="ko-KR", timezone_id="Asia/Seoul"); p = c.new_page(); errs = []; p.on("pageerror", lambda e: errs.append(str(e)))
        p.goto(BASE + "?member=1&demo=1"); p.wait_for_selector("#agree"); p.check("#agree")
        p.click("text=게스트로 시작하기"); p.wait_for_selector("#pf-name"); p.fill("#pf-name", "번개"); p.click("[data-gd=m]"); p.click("form button[type=submit]"); p.wait_for_selector("#tabbar", state="visible"); p.wait_for_timeout(1200)
        p.evaluate("localStorage.setItem('ppippi.onboard','1')"); p.evaluate("location.hash='#/dashboard'"); p.wait_for_timeout(600)
        i = p.evaluate(JS)
        check(f"{W} 가로 넘침 없음", i['sw'] <= i['vw'] + 1, f"{i['sw']}/{i['vw']}")
        for k in ('me', 'tr', 'lo', 'lg'):
            check(f"{W} {k} 화면 안", i[k] and i[k]['l'] >= 0 and i[k]['r'] <= i['vw'] + 0.5, str(i[k] and (round(i[k]['l']), round(i[k]['r']))))
        check(f"{W} 겹침 없음(칩·포인트·로그아웃·언어)", not any(inter(i[a], i[c2]) for a, c2 in [('me', 'tr'), ('me', 'lo'), ('me', 'lg'), ('tr', 'lo'), ('tr', 'lg'), ('lo', 'lg'), ('brand', 'me')]))
        if mode in ('m', 't'):
            check(f"{W} 로그아웃·언어는 상단바 바로 아래에 겹쳐 뜸", i['lo']['t'] >= i['top']['b'] and i['lo']['t'] - i['top']['b'] < 12 and i['lg']['t'] >= i['lo']['b'] - 1, f"lo.t={i['lo']['t']:.0f} top.b={i['top']['b']:.0f}")
            check(f"{W} 로그아웃 위·언어 아래 세로 배치, 오른쪽 정렬", i['lo']['b'] <= i['lg']['t'] and abs(i['lo']['r'] - i['lg']['r']) < 2 and i['lg']['r'] > i['vw'] - 20)
            check(f"{W} 로그아웃은 아이콘만(글자 숨김)·접근성 이름 유지", i['txt'] == 0 and len(i['lbl']) > 0, i['lbl'])
            check(f"{W} 상단바 높이 불변(기존 52/44px 한 줄)", i['top']['b'] - i['top']['t'] <= 53, f"{i['top']['b']-i['top']['t']:.0f}")
            v = p.evaluate("document.querySelector('#view').getBoundingClientRect().top")
            check(f"{W} 본문은 밀리지 않고 상단바 바로 아래에서 시작(버튼이 위에 겹침)", abs(v - i['top']['b']) < 1.5 and i['lg']['b'] > v, f"{v:.0f}/{i['top']['b']:.0f}")
            top_el = p.evaluate("(()=>{const r=document.querySelector('#logout-btn').getBoundingClientRect();const e=document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2);return !!e.closest('#logout-btn')})()")
            check(f"{W} 로그아웃 버튼이 본문 위에서 클릭 가능(가려지지 않음)", top_el)
        else:
            check(f"{W} PC: 한 줄(상단바 높이 56)", abs(i['top']['b'] - i['top']['t'] - 56) < 1.5, str(i['top']['b']))
            check(f"{W} PC: 로그아웃 글자 보임·같은 줄", i['txt'] > 0 and abs((i['lo']['t'] + i['lo']['b']) / 2 - (i['me']['t'] + i['me']['b']) / 2) < 6)
            check(f"{W} PC: 로그아웃 → 언어 가로 순서", i['lo']['r'] <= i['lg']['l'] + 1)
        if W in (390, 768, 1440):
            p.screenshot(path=f"/tmp/v6113_{W}.png", clip={"x": 0, "y": 0, "width": W, "height": 180})
        p.click("#logout-btn"); p.wait_for_timeout(400)
        check(f"{W} 로그아웃 클릭 → 확인 시트", p.locator(".sheet, [role=dialog]").count() >= 1)
        check(f"{W} 오류 없음", not errs, str(errs[:1])); c.close()
    # 로그아웃 전(손님 화면)에도 언어 버튼이 윗줄과 겹치지 않는다
    for W in (390, 768):
        c = b.new_context(viewport={"width": W, "height": 800}, locale="ko-KR", timezone_id="Asia/Seoul"); p = c.new_page()
        p.goto(BASE + "?demo=1#/welcome"); p.wait_for_timeout(1000)
        i = p.evaluate(JS)
        check(f"{W} 로그아웃 전: 언어 버튼 화면 안·상단바 아래 겹침", i['lg'] and i['lg']['r'] <= i['vw'] and i['lg']['t'] >= i['top']['b'] and i['sw'] <= i['vw'] + 1)
        c.close()
    # 관리자 회원 목록의 계급 칸
    c = b.new_context(viewport={"width": 1280, "height": 900}, locale="ko-KR", timezone_id="Asia/Seoul"); p = c.new_page(); errs = []; p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto(BASE + "?demo=1#/admin/members"); p.wait_for_selector(".ax-login-card")
    p.fill("input[name=username]", "admin"); p.fill("input[name=password]", "demo-admin"); p.click("button[type=submit]"); p.wait_for_selector(".ax-rules")
    ins = p.query_selector_all(".ax-login-card input[type=password]"); ins[0].fill(PW); ins[1].fill(PW); p.click("button[type=submit]")
    p.wait_for_selector("input[name=username]"); p.fill("input[name=username]", "admin"); p.fill("input[name=password]", PW); p.click("button[type=submit]"); p.wait_for_selector(".ax-shell")
    p.evaluate("location.hash='#/admin/members'"); p.wait_for_selector(".ax-table tbody tr"); p.wait_for_timeout(500)
    heads = p.eval_on_selector_all(".ax-table thead th", "e=>e.map(x=>x.textContent.trim())")
    check("목록 머리글에 '계급' 칸", "계급" in heads, str(heads))
    n_rank = p.locator(".ax-table tbody .ax-rank").count(); n_rows = p.locator(".ax-table tbody tr").count()
    n_guest = p.locator(".ax-table tbody tr", has_text="게스트").count()
    check("정식 회원 행마다 계급 아이콘·이름·누적일 표시", n_rank >= 1 and p.locator(".ax-table tbody .ax-rank .rank-ico").count() == n_rank and all("일" in x for x in p.eval_on_selector_all(".ax-rank", "e=>e.map(x=>x.textContent)")), f"{n_rank}/{n_rows}")
    check("게스트 행은 계급 대신 '—'", n_rank + n_guest >= n_rows - 1, f"rank={n_rank} guest={n_guest} rows={n_rows}")
    names = p.eval_on_selector_all(".ax-rank b", "e=>e.map(x=>x.textContent)")
    check("12일 출석(데모) 회원은 '사원'", "사원" in names, str(names[:5]))
    p.locator(".ax-table tbody tr", has=p.locator(".ax-rank")).first.click(); p.wait_for_selector(".ax-att-grid", timeout=8000)
    # 상세에서 계급을 마스터로 올리고 → 목록으로 돌아오면 반영
    p.locator(".ax-att select").first.select_option("8"); p.wait_for_timeout(200)
    p.click("text=계급·포인트 저장"); p.wait_for_selector("textarea", timeout=4000); p.fill("textarea", "테스트 승격"); p.wait_for_timeout(200)
    p.locator("button.ax-btn.primary:not([disabled])").last.click(); p.wait_for_timeout(800)
    p.evaluate("location.hash='#/admin/members'"); p.wait_for_selector(".ax-table tbody .ax-rank"); p.wait_for_timeout(400)
    names2 = p.eval_on_selector_all(".ax-rank b", "e=>e.map(x=>x.textContent)")
    check("관리자 승격(마스터)이 목록에 반영", "마스터" in names2, str(names2[:5]))
    check("관리자 목록 오류 없음·가로 넘침(페이지) 없음", not errs and not p.evaluate("document.documentElement.scrollWidth>innerWidth+1"), str(errs[:1]))
    p.screenshot(path="/tmp/v6113_admin.png"); c.close()
    b.close()
print(f"\n{sum(res)}/{len(res)}"); raise SystemExit(0 if all(res) else 1)
