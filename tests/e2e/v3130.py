"""v3.17.0: 지도 좌측 하단 접속자 패널(반경 내 / 국가별) — 프로필 정보 전부 표시. Leaflet 필요: cd /tmp/lf && npm i leaflet@1.9.4"""
import sys
from playwright.sync_api import sync_playwright
D="/tmp/lf/node_modules/leaflet/dist/"; S="window.__ppippi.store.get()"; fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    ctx=b.new_context(viewport={"width":1366,"height":820},geolocation={"latitude":-6.2088,"longitude":106.8456},permissions=["geolocation"],locale="ko-KR", timezone_id="Asia/Seoul")
    def route(r):
        u=r.request.url
        if "leaflet.css" in u: r.fulfill(path=D+"leaflet.css",content_type="text/css")
        elif "leaflet.js" in u: r.fulfill(path=D+"leaflet.js",content_type="application/javascript")
        elif any(h in u for h in("openstreetmap","gstatic","unpkg")): r.abort()
        else: r.continue_()
    ctx.route("**/*",route)
    p=ctx.new_page(); errs=[]; p.on("pageerror",lambda e:errs.append(str(e)))
    p.goto("http://localhost:5173/?demo=1&member=1"); p.wait_for_selector("#agree"); p.check("#agree")
    p.click("text=게스트로 시작하기"); p.wait_for_selector("#pf-name"); p.fill("#pf-name","지도"); p.click("[data-gd=m]"); p.click("form button[type=submit]"); p.wait_for_selector("#tabbar",state="visible")
    p.wait_for_function(f"{S}.nearby.length>0",timeout=8000)
    p.click("#tabbar a[data-tab=map]"); p.wait_for_selector(".leaflet-container",timeout=8000); p.wait_for_selector(".map-who .who-open",timeout=5000)
    p.wait_for_timeout(500)
    check("접속자 버튼이 좌측 하단", p.evaluate("()=>{const r=document.querySelector('.who-open').getBoundingClientRect();const m=document.querySelector('.page-map').getBoundingClientRect();return r.left-m.left<40&&m.bottom-r.bottom<40}"))
    check("패널은 처음엔 닫힘", p.locator("#who-panel").is_hidden())
    p.click(".who-open"); p.wait_for_selector("#who-panel:not([hidden])")
    nr=p.locator(".who-row").count(); ns=p.evaluate(f"{S}.nearby.filter(x=>typeof x.dist==='number').length")
    check("반경 내 탭: 반경 안 사람 수만큼 행", nr==ns and nr>0, f"{nr} vs {ns}")
    r=p.evaluate("""()=>{const row=document.querySelector('.who-row');return {img:!!row.querySelector('.avatar img, .avatar'),name:row.querySelector('.who-name').textContent.length>0,gender:!!row.querySelector('.gender:not([hidden])'),gdText:/남성|여성/.test(row.querySelector('.who-gd')?.textContent||''),cty:!!row.querySelector('.pill-cty')||true,dist:/m|km/.test(row.querySelector('.who-pills').textContent),ago:!!row.querySelector('.who-ago').textContent,bio:!!row.querySelector('.who-bio'),tags:row.querySelectorAll('.tag').length}}""")
    check("행에 사진·닉네임·성별(기호+글자)·거리·최근접속·소개글 표시", r['img'] and r['name'] and r['gender'] and r['gdText'] and r['dist'] and r['ago'] and r['bio'], str(r))
    check("관심사 태그 표시", r['tags']>0, str(r))
    # 거리순
    ds=p.evaluate("""()=>[...document.querySelectorAll('.who-row')].map(r=>r.querySelector('.who-pills').textContent)""")
    check("지도에서 보기 버튼", p.locator(".who-row [data-act=who-locate]").count()>0)
    p.locator(".who-row [data-act=who-locate]").first.click(); p.wait_for_selector(".map-popup",timeout=4000)
    check("‘지도에서 보기’ → 지도 팝업", p.locator(".map-popup").count()>0)
    # 국가별
    p.click("[data-whotab=cty]"); p.wait_for_selector(".who-group",timeout=6000)
    groups=p.locator(".who-group").count(); rows=p.locator(".who-row").count()
    check("국가별 탭: 국가 그룹 헤더(국기+국가명+인원)", groups>=2 and rows>=groups, f"{groups} groups {rows} rows")
    h0=p.locator(".who-group").first.inner_text()
    check("그룹 헤더 형식", '·' in h0 and '명' in h0, h0)
    r=p.evaluate("""()=>{const row=document.querySelector('.who-row[data-cc]');return {cty:!!row.querySelector('.pill-cty'),noloc:/비공개/.test(row.querySelector('.who-pills').textContent),gender:!!row.querySelector('.gender:not([hidden])'),bio:!!row.querySelector('.who-bio'),ago:!!row.querySelector('.who-ago').textContent,chat:!!row.querySelector('[data-act=who-chat]')}}""")
    check("국가 행: 국가·위치 비공개·성별·소개글·최근접속·채팅요청", all(r.values()), str(r))
    # 국가 선택
    cc=p.evaluate("()=>document.querySelector('.who-row[data-cc]').dataset.cc")
    p.select_option("#who-country",cc); p.wait_for_timeout(200)
    ok=p.evaluate("(cc)=>[...document.querySelectorAll('.who-row')].every(r=>r.dataset.cc===cc)",cc)
    check("국가 선택 시 그 나라 접속자만", ok and p.locator(".who-group").count()==1)
    # 채팅 요청
    p.locator(".who-row [data-act=who-chat]").first.click(); p.wait_for_timeout(500)
    check("국가 목록에서 채팅 요청(인사) 가능", p.evaluate(f"Object.keys({S}.sentWaves).length")>0)
    p.screenshot(path="/tmp/who.png")
    p.click(".who-close"); check("닫기 → 버튼 복귀", p.locator("#who-panel").is_hidden() and p.locator(".who-open").is_visible())
    p.set_viewport_size({"width":390,"height":780}); p.wait_for_timeout(300)
    p.click(".who-open"); p.wait_for_timeout(300)
    m=p.evaluate("()=>{const r=document.querySelector('#who-panel').getBoundingClientRect();return [r.left,r.right,innerWidth,r.bottom,innerHeight]}")
    check("모바일 폭에서도 화면 안", m[0]>=0 and m[1]<=m[2], str(m))
    p.screenshot(path="/tmp/who-m.png")
    check("오류 없음", not errs, str(errs[:2])); b.close()
print('FAILED',fails) if fails else print('ALL PASS'); sys.exit(1 if fails else 0)
