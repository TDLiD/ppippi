"""v3.24.0: 상단 '내 정보' 칩 + 시작 화면 재정렬 + 회전 홍보 갤러리."""
from playwright.sync_api import sync_playwright
S="window.__ppippi.store.get()"; fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
with sync_playwright() as pw:
    b=pw.chromium.launch(); ctx=b.new_context(viewport={"width":1440,"height":900},geolocation={"latitude":-6.2088,"longitude":106.8456},permissions=["geolocation"],locale="ko-KR", timezone_id="Asia/Seoul")
    p=ctx.new_page(); errs=[]; p.on("pageerror",lambda e:errs.append(str(e)))
    p.goto("http://localhost:5173/?demo=1"); p.wait_for_selector(".pcard")
    check("로그인 전에는 내 정보 칩 없음", p.is_hidden("#me-chip"))
    check("홍보 카드 8장(사진 2 + 일러스트 6)", p.locator(".pcard").count()==8 and p.locator(".pcard img").count()==2 and p.locator(".pcard-art svg").count()==6)
    # 궤도: 시간이 지나면 카드 위치가 바뀌고, 마우스를 올리면 멈춘다
    pos=lambda:p.evaluate("[...document.querySelectorAll('.pcard')].map(c=>c.style.transform).join('|')")
    a=pos(); p.wait_for_timeout(700); b2=pos(); check("카드가 궤도를 따라 움직임", a!=b2)
    box=p.locator(".ring-stage").bounding_box(); p.mouse.move(box['x']+box['width']/2, box['y']+box['height']/2); p.wait_for_timeout(250); c=pos(); p.wait_for_timeout(500); d=pos()
    check("마우스를 올리면 멈춤", c==d)
    p.mouse.move(5,5); p.wait_for_timeout(300)
    front=p.evaluate("(()=>{let m=null;for(const c of document.querySelectorAll('.pcard')){const z=+c.style.zIndex; if(!m||z>m.z) m={z, op:+c.style.opacity}} return m})()")
    check("정면 카드가 가장 선명", front['op']>0.9, str(front))
    # 화면 안에 들어오는지(스크롤 없이 한 화면)
    m=p.evaluate("(()=>{const v=document.querySelector('.view');return {sh:v.scrollHeight,ch:v.clientHeight}})()"); check("PC 한 화면(스크롤 없음)", m['sh']<=m['ch']+1, str(m))
    geo=p.evaluate("(()=>{const r=s=>document.querySelector(s).getBoundingClientRect();const g=r('.globe-fig'),pa=r('.panel'),pr=r('.promo'),h=r('.hero');return {gRight:g.right,pLeft:pa.left,hRight:h.right,gLeft:g.left,promoTop:pr.top,gBottom:g.bottom}})()")
    check("열 순서: 소개 | 지구본 | 로그인, 겹침 없음", geo['hRight']<=geo['gLeft']+4 and geo['gRight']<=geo['pLeft']+4, str(geo))
    check("갤러리는 지구본 아래", geo['promoTop']>=geo['gBottom']-4, str(geo))
    # 게스트 시작 → 상단 칩
    p.check("#agree"); p.click("text=게스트로 시작하기"); p.wait_for_selector("#pf-name"); p.fill("#pf-name","칩테스트"); p.click("[data-gd=m]"); p.click("form button[type=submit]"); p.wait_for_selector("#tabbar",state="visible")
    p.wait_for_selector("#me-chip:not([hidden])")
    txt=p.inner_text("#me-chip"); check("칩에 이름과 '게스트' 표시", "칩테스트" in txt and "게스트" in txt, txt)
    check("칩에 프로필 이미지 표시", p.locator("#me-chip .avatar").count()==1)
    check("칩 data-kind=guest", p.get_attribute("#me-chip","data-kind")=="guest")
    p.click("#me-chip"); p.wait_for_function("location.hash==='#/profile'"); p.wait_for_selector("#pf-q")
    check("칩 클릭 → 내 정보 화면", True)
    # 이름 변경 → 칩 즉시 갱신
    p.fill("#pf-name","새이름"); p.click("form button[type=submit]"); p.wait_for_function("document.querySelector('#me-chip strong').textContent==='새이름'",timeout=4000)
    check("프로필 저장하면 칩 이름 즉시 갱신", True)
    # 모바일 폭에서도 넘치지 않음
    p.set_viewport_size({"width":360,"height":700}); p.wait_for_timeout(300)
    check("360px: 상단바 가로 넘침 없음", p.evaluate("document.documentElement.scrollWidth<=innerWidth+1") and p.evaluate("(()=>{const t=document.querySelector('.topbar').getBoundingClientRect();const c=document.querySelector('#me-chip').getBoundingClientRect();return c.right<=t.right+1})()"))
    # 로그아웃 → 칩 사라짐
    p.evaluate("window.__ppippi.actions.signOut()"); p.wait_for_selector("#agree"); check("로그아웃하면 칩 사라짐", p.is_hidden("#me-chip"))
    check("페이지 오류 없음", not errs, str(errs))
    b.close()
print("ALL PASS" if not fails else f"FAILED {fails}")
raise SystemExit(1 if fails else 0)
