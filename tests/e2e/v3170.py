"""v3.17.0: 오늘의 추천 + 서로 좋아요(매치)."""
from playwright.sync_api import sync_playwright
S="window.__ppippi.store.get()"; fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
with sync_playwright() as pw:
    b=pw.chromium.launch(); ctx=b.new_context(viewport={"width":1280,"height":900},geolocation={"latitude":-6.2088,"longitude":106.8456},permissions=["geolocation"],locale="ko-KR", timezone_id="Asia/Seoul")
    p=ctx.new_page(); errs=[]; p.on("pageerror",lambda e:errs.append(str(e)))
    p.goto("http://localhost:5173/?demo=1&member=1"); p.wait_for_selector("#agree"); p.check("#agree")
    p.click("text=게스트로 시작하기"); p.wait_for_selector("#pf-name"); p.fill("#pf-name","추천"); p.click("[data-gd=m]"); p.click("form button[type=submit]"); p.wait_for_selector("#tabbar",state="visible")
    p.click("#tabbar a[data-tab=nearby]"); p.wait_for_selector("#daily-panel:not([hidden])",timeout=10000)
    try: p.wait_for_function("document.querySelectorAll('.daily-card').length>=5",timeout=8000)
    except Exception: pass
    n=p.locator(".daily-card").count()
    check("오늘의 추천 5명", n==5, str(n))
    uids=p.eval_on_selector_all(".daily-card","els=>els.map(e=>e.dataset.uid)")
    check("추천에 나/중복 없음", len(set(uids))==5 and p.evaluate(f"!{uids}.includes({S}.user.uid)"))
    # 새로고침 후에도 같은 사람 (하루 고정)
    p.reload(); p.wait_for_selector("#tabbar",state="visible"); p.click("#tabbar a[data-tab=nearby]"); p.wait_for_selector(".daily-card",timeout=10000)
    uids2=p.eval_on_selector_all(".daily-card","els=>els.map(e=>e.dataset.uid)")
    check("새로고침 후 같은 추천(하루 고정)", uids==uids2, f"{uids} {uids2}")
    # 패스
    p.click(f".daily-card[data-uid='{uids[0]}'] [data-act=pass]"); p.wait_for_selector(f".daily-card[data-uid='{uids[0]}'][data-act=pass]")
    check("패스 → 처리됨 표시, 버튼 사라짐", p.locator(f".daily-card[data-uid='{uids[0]}'] [data-act=like]").count()==0)
    # 좋아요(상대가 먼저 인사하지 않은 경우) → 인사 전송
    p.click(f".daily-card[data-uid='{uids[1]}'] [data-act=like]"); p.wait_for_selector(f".daily-card[data-uid='{uids[1]}'][data-act=like]",timeout=4000)
    check("좋아요 → 인사 보냄(sentWaves 기록)", p.evaluate(f"!!{S}.sentWaves['{uids[1]}']"))
    # 서로 좋아요: 상대가 먼저 인사해 둔 경우
    p.evaluate(f"window.__ppippi.backend._test.incomingWave('{uids[2]}','먼저','f01')")
    p.wait_for_function(f"{S}.waves.some(w=>w.from==='{uids[2]}')",timeout=3000)
    p.click(f".daily-card[data-uid='{uids[2]}'] [data-act=like]")
    p.wait_for_selector("dialog.sheet[open]",timeout=4000)
    check("서로 좋아요 → 매치 팝업", "서로 좋아요" in p.inner_text("dialog.sheet[open]"))
    check("받은 인사가 소진됨", p.evaluate(f"!{S}.waves.some(w=>w.from==='{uids[2]}')"))
    p.click("dialog.sheet[open] >> text=대화하기"); p.wait_for_function("location.hash.startsWith('#/chat/')",timeout=3000)
    check("대화방으로 이동", True)
    p.click("#tabbar a[data-tab=nearby]"); p.wait_for_selector(".daily-card")
    check("매치 카드는 '서로 좋아요' 표시", p.get_attribute(f".daily-card[data-uid='{uids[2]}']","data-act")=="match")
    check("페이지 오류 없음", not errs, str(errs))
    b.close()
print("ALL PASS" if not fails else f"FAILED {fails}")
raise SystemExit(1 if fails else 0)
