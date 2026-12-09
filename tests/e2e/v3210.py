"""v3.21.0: 안부 확인."""
from playwright.sync_api import sync_playwright
S="window.__ppippi.store.get()"; T="window.__ppippi.backend._test"; fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
with sync_playwright() as pw:
    b=pw.chromium.launch(); ctx=b.new_context(viewport={"width":1280,"height":900},geolocation={"latitude":-6.2088,"longitude":106.8456},permissions=["geolocation"],locale="ko-KR", timezone_id="Asia/Seoul")
    p=ctx.new_page(); errs=[]; p.on("pageerror",lambda e:errs.append(str(e)))
    p.goto("http://localhost:5173/?demo=1&member=1"); p.wait_for_selector("#agree"); p.check("#agree")
    p.click("text=게스트로 시작하기"); p.wait_for_selector("#pf-name"); p.fill("#pf-name","안부"); p.click("[data-gd=m]"); p.click("form button[type=submit]"); p.wait_for_selector("#tabbar",state="visible")
    day=86400000
    p.evaluate(f"{T}.addFriend('demo-f1','영희','f03'); {T}.addFriend('demo-f2','철수','m03'); {T}.addFriend('demo-f3','민수','m04')")
    p.evaluate(f"{T}.setCheckin('demo-f1',Date.now()-3600000); {T}.setCheckin('demo-f2',Date.now()-5*{day})")
    p.evaluate("location.hash='#/safety'"); p.wait_for_selector("#ck-list .ck-row[data-uid=demo-f3]")
    st=lambda u:p.get_attribute(f"#ck-list .ck-row[data-uid={u}]","data-st")
    check("오늘 안부 → today", st('demo-f1')=='today')
    check("5일 전 → quiet + 경고 문구", st('demo-f2')=='quiet' and '5일째' in p.inner_text("#ck-list .ck-row[data-uid=demo-f2]"))
    check("기록 없음 → none", st('demo-f3')=='none')
    check("내 안부 아직 없음", "아직 없어요" in p.inner_text("#ck-mine"))
    # 안전 연락처 없이 눌러도 기록은 됨
    p.click("#ck-btn"); p.wait_for_function(f"{S}.myCheckin>0")
    check("안전 연락처 없이도 기록", "오늘" in p.inner_text("#ck-mine") and p.evaluate(f"{T}.sentAlerts.length")==0)
    p.evaluate("window.__ppippi.actions.safetySetTrusted(['demo-f1','demo-f3'])")
    p.click("#ck-btn"); p.wait_for_function(f"{T}.sentAlerts.filter(a=>a.k==='fine').length===2",timeout=4000)
    check("안전 연락처 2명에게 fine 알림", True)
    p.evaluate(f"{T}.incomingAlert({{from:'demo-f1',n:'영희',e:'f03',k:'fine'}})"); p.wait_for_selector(".alert-card.fine")
    check("받은 안부 카드", "잘 지내요" in p.inner_text(".alert-card.fine"))
    check("페이지 오류 없음", not errs, str(errs))
    b.close()
print("ALL PASS" if not fails else f"FAILED {fails}")
raise SystemExit(1 if fails else 0)
