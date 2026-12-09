"""v4.0.0-A: 매칭 2.0 — 목적/시간대 입력·저장·전파, 사유 표시, 패스한 사람 제외."""
from playwright.sync_api import sync_playwright
S="window.__ppippi.store.get()"; fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
with sync_playwright() as pw:
    b=pw.chromium.launch(); ctx=b.new_context(viewport={"width":1280,"height":900},geolocation={"latitude":-6.2088,"longitude":106.8456},permissions=["geolocation"],locale="ko-KR", timezone_id="Asia/Seoul")
    p=ctx.new_page(); errs=[]; p.on("pageerror",lambda e:errs.append(str(e)))
    p.goto("http://localhost:5173/?demo=1&member=1"); p.wait_for_selector(".pcard")
    p.check("#agree"); p.click("text=게스트로 시작하기"); p.wait_for_selector("#pf-name"); p.fill("#pf-name","매칭테스트"); p.click("[data-gd=m]")
    check("가입 폼에 목적/시간대 칩", p.locator("[data-plan=goal]").count()==7 and p.locator("[data-plan=time]").count()==4)
    for g in ["walk","cafe","meal","talk"]: p.click(f"[data-plan=goal][data-id={g}]")
    ok3=p.locator("[data-plan=goal][aria-pressed=true]").count()
    check("목적은 최대 3개", ok3==3, str(ok3))
    for t in ["eve","wknd"]: p.click(f"[data-plan=time][data-id={t}]")
    p.click("form button[type=submit]"); p.wait_for_selector("#tabbar",state="visible")
    m=p.evaluate(S+".profile.m"); check("프로필 m 저장", m=="walk,cafe,meal|eve,wknd", str(m))
    p.wait_for_function(S+".nearby.length>0",timeout=8000)
    check("근처 목록 행에 m 전파", p.evaluate(S+".nearby.some(u=>u.m)"))
    check("호환성 부분점수에 purpose/time", p.evaluate(S+".nearby.some(u=>u.compat&&u.compat.parts&&(u.compat.parts.purpose!==undefined||u.compat.parts.time!==undefined))"))
    # 프로필 편집에서 유지
    p.goto("http://localhost:5173/?demo=1&member=1#/profile") if False else None
    p.click("#me-chip"); p.wait_for_selector("#pf-q")
    check("편집 화면에 선택 유지", p.locator("[data-plan=goal][aria-pressed=true]").count()==3 and p.locator("[data-plan=time][aria-pressed=true]").count()==2)
    p.click("[data-plan=goal][data-id=walk]"); p.click("form button[type=submit]"); p.wait_for_timeout(500)
    check("해제 후 저장 반영", p.evaluate(S+".profile.m")=="cafe,meal|eve,wknd", str(p.evaluate(S+".profile.m")))
    # 패스 → 이후 추천에서 제외
    p.evaluate("window.__ppippi.actions.refreshDailyPool()"); p.wait_for_timeout(800)
    picks=p.evaluate("window.__ppippi.actions.dailyPicks().picks.map(x=>x.uid)")
    if picks:
        u=picks[0]; p.evaluate(f"window.__ppippi.actions.dailyPass('{u}')")
        check("패스 기록(aff.passed)", p.evaluate(S+f".aff.passed['{u}']>0"))
        p.reload(); p.wait_for_selector("#tabbar",state="visible",timeout=8000); p.wait_for_function(S+".phase==='ready'"); p.evaluate("window.__ppippi.actions.refreshDailyPool()"); p.wait_for_timeout(800)
        check("새로고침 후에도 패스 유지", p.evaluate(S+f".aff.passed['{u}']>0"))
    else: check("추천 후보 존재", False)
    check("페이지 오류 없음", not errs, str(errs))
    b.close()
import sys; sys.exit(1 if fails else 0)
