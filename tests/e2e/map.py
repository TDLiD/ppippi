"""지도 E2E(Leaflet 필요): 위치 위 라벨(프로필 이미지·닉네임·성별) 기본 표시, 클릭 시 채팅 요청. 사용 전: cd /tmp/lf && npm i leaflet@1.9.4"""
import sys
from playwright.sync_api import sync_playwright
D="/tmp/lf/node_modules/leaflet/dist/"
S="window.__ppippi.store.get()"
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    ctx=b.new_context(viewport={"width":1440,"height":900},geolocation={"latitude":-6.2088,"longitude":106.8456},permissions=["geolocation"],locale="ko-KR", timezone_id="Asia/Seoul")
    def route(r):
        u=r.request.url
        if "leaflet.css" in u: r.fulfill(path=D+"leaflet.css",content_type="text/css")
        elif "leaflet.js" in u: r.fulfill(path=D+"leaflet.js",content_type="application/javascript")
        elif any(h in u for h in("openstreetmap","gstatic","unpkg")): r.abort()
        else: r.continue_()
    ctx.route("**/*",route)
    p=ctx.new_page();errs=[];p.on("pageerror",lambda e:errs.append(str(e)))
    p.goto("http://localhost:5173/?demo=1&member=1");p.wait_for_selector("#agree");p.check("#agree")
    p.click("text=게스트로 시작하기");p.wait_for_selector("#pf-name");p.fill("#pf-name","지도");p.click("[data-gd=m]");p.click("form button[type=submit]");p.wait_for_selector("#tabbar",state="visible")
    p.wait_for_function(f"{S}.nearby.length>0",timeout=8000)
    p.click("#tabbar a[data-tab=map]");p.wait_for_selector(".leaflet-container",timeout=8000);p.wait_for_selector(".map-pin .pin-chip",timeout=5000)
    print("pins",p.locator(".map-pin").count(),"with gender",p.locator(".map-pin .gender:not([hidden])").count(),"names",p.locator(".pin-name").all_inner_texts())
    p.locator(".map-pin .pin-chip").first.click();p.wait_for_selector(".map-popup",timeout=4000)
    print("popup gender",p.locator(".map-popup .gender:not([hidden])").count(),"btn",p.inner_text("[data-act=map-chat]"))
    p.screenshot(path="/tmp/map.png")
    p.click("[data-act=map-chat]");p.wait_for_function(f"{S}.chats.length>0",timeout=10000)
    print("chat created from map popup; errs",errs)
    b.close()
