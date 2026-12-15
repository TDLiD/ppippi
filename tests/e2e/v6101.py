"""v6.10.1 E2E: 메인 화면 3단 시안 — PC: 제목 아래 [삐삐 카드 | 지구본 | 로그인 카드] 한 줄 + 기능 카드 5장 한 줄, 태블릿 2단, 모바일 1열, 가로 넘침 없음."""
import os, sys
from playwright.sync_api import sync_playwright
BASE = os.environ.get("PPIPPI_URL", "http://localhost:5173/")
res = []
def check(n, c, d=""):
    res.append(bool(c)); print(("PASS " if c else "FAIL ") + n + (f" [{d}]" if d else ""))
BOX = "(s)=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,r:r.right,b:r.bottom}}"
with sync_playwright() as pw:
    b = pw.chromium.launch()
    def open_(w, h):
        c = b.new_context(viewport={"width": w, "height": h}, locale="ko-KR", timezone_id="Asia/Seoul"); p = c.new_page(); errs = []; p.on("pageerror", lambda e: errs.append(str(e)))
        p.goto(BASE + "?demo=1#/welcome"); p.wait_for_selector(".globe-fig canvas", timeout=10000); p.wait_for_timeout(800); return c, p, errs
    # PC 1440 / 1180(경계)
    for W, H in [(1440, 900), (1180, 760)]:
        c, p, errs = open_(W, H)
        pg, gl, pn, hr, fb = [p.evaluate(BOX, s) for s in ('.pg-card', '.globe-fig', '.panel', '.hero', '.fbar')]
        same_row = abs((pg['y'] + pg['h'] / 2) - (gl['y'] + gl['h'] / 2)) < 140 and abs((pn['y'] + pn['h'] / 2) - (gl['y'] + gl['h'] / 2)) < 160
        check(f'PC {W}: 삐삐 카드 < 지구본 < 로그인 카드(좌→우, 같은 줄)', pg['r'] <= gl['x'] + 2 and gl['r'] <= pn['x'] + 2 and same_row, f"{pg['x']:.0f}/{gl['x']:.0f}/{pn['x']:.0f}")
        check(f'PC {W}: 제목은 세 열 위, 기능 카드는 아래', hr['b'] <= min(pg['y'], gl['y'], pn['y']) + 4 and fb['y'] >= max(pg['b'], gl['b'], pn['b']) - 4)
        lis = p.evaluate("[...document.querySelectorAll('.fbar li')].map(e=>{const r=e.getBoundingClientRect();return [r.x,r.y]})")
        check(f'PC {W}: 기능 카드 5장이 한 줄', len(lis) == 5 and max(y for _, y in lis) - min(y for _, y in lis) < 4)
        check(f'PC {W}: 소개 3칸·카드 궤도·거리 카드 숨김', all(not p.evaluate(f"(()=>{{const e=document.querySelector('{s}');return !!e&&getComputedStyle(e).display!=='none'}})()") for s in ('.features', '.promo', '.pstreet')))
        check(f'PC {W}: 지구본 정사각·가로 넘침 없음', abs(gl['w'] - gl['h']) < 3 and not p.evaluate("document.documentElement.scrollWidth>innerWidth+1"))
        check(f'PC {W}: 오류 없음', not errs, str(errs[:1])); c.close()
    # 태블릿 768: 삐삐 카드와 로그인 카드가 같은 줄(2단), 지구본은 그 위
    c, p, errs = open_(768, 1024)
    pg, pn, gl = [p.evaluate(BOX, s) for s in ('.pg-card', '.panel', '.globe-fig')]
    check('태블릿 768: 지구본 위, 아래에 [삐삐 카드 | 로그인 카드] 2단', gl['b'] <= pg['y'] + 4 and pg['r'] <= pn['x'] + 2 and abs(pg['y'] - pn['y']) < 8, f"{pg['x']:.0f},{pn['x']:.0f}")
    check('태블릿 768: 가로 넘침 없음', not p.evaluate("document.documentElement.scrollWidth>innerWidth+1")); c.close()
    # 모바일 390 세로 / 844x390 가로
    for W, H, nm in [(390, 844, '모바일 세로'), (844, 390, '모바일 가로'), (360, 740, '작은 폰')]:
        c, p, errs = open_(W, H)
        check(f'{nm}: 가로 넘침 없음', not p.evaluate("document.documentElement.scrollWidth>innerWidth+1"))
        cards = p.evaluate("[...document.querySelectorAll('.fbar li')].map(e=>{const r=e.getBoundingClientRect();return [r.x,r.right]})")
        check(f'{nm}: 기능 카드 5장이 화면 안에', len(cards) == 5 and all(x >= -1 and r <= W + 1 for x, r in cards))
        check(f'{nm}: 삐삐 카드가 화면 안에', (lambda q: q['x'] >= -1 and q['r'] <= W + 1)(p.evaluate(BOX, '.pg-card')))
        check(f'{nm}: 오류 없음', not errs, str(errs[:1])); c.close()
    # 로그인 상태(왼쪽 메뉴 232px): 1440 은 3단, 1366 은 본문이 좁아 2단(지구본 위·아래 2단)으로 — 어느 쪽도 눌리거나 넘치지 않는다
    for W, H, three in [(1440, 900, True), (1366, 900, False), (1194, 834, False)]:
        c = b.new_context(viewport={"width": W, "height": H}, locale="ko-KR", timezone_id="Asia/Seoul"); p = c.new_page(); errs = []; p.on("pageerror", lambda e: errs.append(str(e)))
        p.goto(BASE + "?demo=1&member=1"); p.wait_for_selector("#agree"); p.check("#agree"); p.click("text=게스트로 시작하기"); p.wait_for_selector("#pf-name"); p.fill("#pf-name", "소다"); p.click("[data-gd=m]"); p.click("form button[type=submit]"); p.wait_for_selector("#tabbar", state="visible"); p.wait_for_timeout(800)
        p.click("a.brand", force=True); p.wait_for_selector(".page.welcome.has-nav", timeout=8000); p.wait_for_selector(".globe-fig canvas", timeout=10000); p.wait_for_timeout(800)
        pg, gl, pn = [p.evaluate(BOX, x) for x in ('.pg-card', '.globe-fig', '.panel')]
        if three: check(f'로그인 {W}: 3단(삐삐 | 지구본 | 카드) 한 줄', pg['r'] <= gl['x'] + 2 and gl['r'] <= pn['x'] + 2 and gl['w'] >= 300, f"globe {gl['w']:.0f}")
        else: check(f'로그인 {W}: 본문이 좁아 2단(지구본 위, 아래 [삐삐 | 카드])', gl['b'] <= pg['y'] + 4 and pg['r'] <= pn['x'] + 2 and gl['w'] >= 300, f"globe {gl['w']:.0f}")
        check(f'로그인 {W}: 가로 넘침·오류 없음', not p.evaluate("document.documentElement.scrollWidth>innerWidth+1") and not errs, str(errs[:1])); c.close()
    b.close()
print(f"{sum(res)}/{len(res)} passed"); sys.exit(0 if all(res) else 1)
