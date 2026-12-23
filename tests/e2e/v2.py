"""v2 E2E (데모 백엔드 + 실제 Leaflet). 상대방 쪽 동작은 backend._test 훅으로만 주입한다(데모에는 실제 다른 사용자가 없음).
사용:  python -m http.server 5173 &  →  PPIPPI_LEAFLET=/경로/leaflet/dist/ python tests/e2e/v2.py
(Leaflet 은 CDN 대신 로컬 파일로 라우팅. 없으면 지도 관련 검사는 건너뜀)
"""
import os, sys, time
from playwright.sync_api import sync_playwright

BASE = os.environ.get("PPIPPI_URL", "http://localhost:5173/")
LF = os.environ.get("PPIPPI_LEAFLET", "/tmp/lf/package/dist/")
CHROME = "/usr/bin/google-chrome"
results = []

def check(name, cond, detail=""):
    results.append(bool(cond))
    print(("PASS " if cond else "FAIL ") + name + (f"  [{detail}]" if detail else ""))

def run():
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME, args=["--no-sandbox"], headless=True)
        ctx = b.new_context(viewport={"width": 390, "height": 844}, geolocation={"latitude": -6.2088, "longitude": 106.8456}, permissions=["geolocation"], locale="ko-KR", timezone_id="Asia/Seoul")
        have_lf = os.path.exists(LF + "leaflet.js")
        def handler(route):
            u = route.request.url
            if have_lf and "leaflet@1.9.4/dist/leaflet.js" in u: route.fulfill(path=LF + "leaflet.js", content_type="application/javascript", headers={"access-control-allow-origin": "*"})
            elif have_lf and "leaflet@1.9.4/dist/leaflet.css" in u: route.fulfill(path=LF + "leaflet.css", content_type="text/css", headers={"access-control-allow-origin": "*"})
            else: route.abort()
        ctx.route(lambda u: any(h in u for h in ("unpkg.com", "openstreetmap.org", "gstatic.com")), handler)
        ctx.add_init_script("""localStorage.setItem('ppippi.demo.signedIn','true');
          localStorage.setItem('ppippi.demo.profile', JSON.stringify({n:'Alex',gd:'m',e:'🦊',b:'',i:''}));""")
        p = ctx.new_page(); errs = []
        p.on("pageerror", lambda e: errs.append(f"pageerror: {e}"))
        p.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and errs.append(f"console: {m.text}"))
        p.goto(BASE + "?member=1&demo=10#/friends")
        p.wait_for_selector("#share-card", timeout=8000)
        check("버전 v6.20.4 (version.js)", p.evaluate("import('./src/js/config/version.js').then(m => m.VERSION)") == "6.20.4")
        check("탭 6개(v6.20.4: 모임 탭 추가)", p.locator("#tabbar a").count() == 6)
        p.wait_for_function("window.__ppippi.store.get().me && window.__ppippi.store.get().me.source==='gps'", timeout=8000)

        # 친구 없이 공유 시도 → 거부(상태 off 유지)
        p.click("[data-share='1h']")
        time.sleep(0.4)
        check("친구가 없으면 공유가 시작되지 않음", p.evaluate("window.__ppippi.store.get().share.m") == "off")

        # 사용자명 설정
        p.fill("#username-input", "alex_kim")
        p.click("#username-save")
        p.wait_for_function("window.__ppippi.store.get().profile.u === 'alex_kim'", timeout=3000)
        check("사용자명 저장", True)
        p.fill("#username-input", "A!")
        p.click("#username-save")
        time.sleep(0.3)
        check("잘못된 사용자명은 거부", p.evaluate("window.__ppippi.store.get().profile.u") == "alex_kim")

        # 검색(존재하지 않음)
        p.fill("#search-input", "nobody_here")
        p.click("#search-go")
        p.wait_for_selector("#search-msg")
        check("없는 사용자 검색 안내", True)

        # 상대가 요청 → 수락 (상대 쪽 동작은 훅)
        p.evaluate("window.__ppippi.backend._test.incomingRequest('u-bob','Bob','🐻')")
        p.wait_for_selector("[data-req='u-bob']")
        check("받은 친구 요청 표시 + 메시지 탭 배지", p.is_visible("#badge-inbox"))
        p.click("[data-req='u-bob'] [data-act=accept]")
        p.wait_for_selector("[data-friend='u-bob']")
        check("수락하면 친구 목록에 나타남", True)
        check("수락 후 요청 카드 사라짐", p.locator("[data-req='u-bob']").count() == 0)

        # 즐겨찾기
        p.click("[data-friend='u-bob'] [data-act=fav]")
        p.wait_for_function("window.__ppippi.store.get().friends[0].f === true")
        check("즐겨찾기 토글", True)

        # 보낸 요청 (훅으로 상대가 수락)
        p.evaluate("window.__ppippi.backend.claimUsername('u-cara','cara_c')")
        p.fill("#search-input", "cara_c")
        p.click("#search-go")
        p.wait_for_selector("#send-request")
        p.click("#send-request")
        p.wait_for_function("Object.keys(window.__ppippi.store.get().outgoingReq).length === 1")
        check("보낸 요청이 대기 목록에 표시", p.locator("[data-out='u-cara']").count() == 1)
        p.evaluate("window.__ppippi.backend._test.acceptOutgoing('u-cara')")
        p.wait_for_selector("[data-friend='u-cara']")
        check("상대가 수락하면 보낸 요청 기록이 정리됨", p.evaluate("Object.keys(window.__ppippi.store.get().outgoingReq).length") == 0)

        # 위치 공유 시작: 15분
        p.click("[data-share='15m']")
        p.wait_for_function("window.__ppippi.store.get().share.m === 'on'")
        time.sleep(0.5)
        x = p.evaluate("window.__ppippi.store.get().share.x")
        check("15분 공유: 만료 시각이 약 15분 뒤", abs((x - time.time() * 1000) - 900000) < 5000, str(round((x - time.time() * 1000) / 1000)) + "s")
        last = p.evaluate("window.__ppippi.backend._test.lastShare")
        check("공유가 친구 2명 모두에게 전송됨", last and sorted(last["viewerUids"]) == ["u-bob", "u-cara"], str(last and last["viewerUids"]))
        check("전송 좌표는 실제 GPS 값", last and abs(last["pos"]["lat"] + 6.2088) < 1e-6)
        check("공유 상태가 서버 상태 저장소에 저장됨", p.evaluate("window.__ppippi.backend.getShareState().then(s=>s&&s.m)") == "on")

        # 일시정지/재개
        p.click("#share-card [data-act=pause]")
        p.wait_for_function("window.__ppippi.store.get().share.m === 'paused'")
        before = p.evaluate("window.__ppippi.backend._test.lastShare.t")
        p.evaluate("window.__ppippi.store.set({me:{...window.__ppippi.store.get().me, lat:-6.19, lng:106.85}})")
        time.sleep(0.6)
        after = p.evaluate("window.__ppippi.backend._test.lastShare.t")
        check("일시정지 중에는 위치를 전송하지 않음", before == after)
        p.click("#share-card [data-act=resume]")
        p.wait_for_function("window.__ppippi.store.get().share.m === 'on'")
        time.sleep(0.4)
        check("재개하면 다시 전송", p.evaluate("Math.abs(window.__ppippi.backend._test.lastShare.pos.lat + 6.19) < 1e-6"))

        # 공유 중지
        c0 = p.evaluate("window.__ppippi.backend._test.cleared")
        p.click("#share-card [data-act=stop]")
        p.wait_for_function("window.__ppippi.store.get().share.m === 'off'")
        time.sleep(0.3)
        check("중지 시 서버 공유 노드 삭제 호출", p.evaluate("window.__ppippi.backend._test.cleared") > c0)

        # 고스트
        p.click("[data-share='1h']")
        p.wait_for_function("window.__ppippi.store.get().share.m === 'on'")
        p.click("#share-card [data-act=ghost]")
        p.wait_for_function("window.__ppippi.store.get().share.m === 'ghost'")
        st = p.evaluate("(()=>{const s=window.__ppippi.store.get();return [s.visible, window.__ppippi.backend._test.lastShare]})()")
        check("고스트: 공유 삭제 + 근처 탐색에서도 숨김", st[0] is False and st[1] is None)
        check("고스트 중에는 공유 시작 버튼이 없음", p.locator("[data-share]").count() == 0)
        p.click("#share-card [data-act=unghost]")
        p.wait_for_function("window.__ppippi.store.get().share.m === 'off'")
        check("고스트 해제", p.evaluate("window.__ppippi.store.get().visible") is True)

        # 신선도 표시: 친구가 보낸 위치를 주입
        now = int(time.time() * 1000)
        p.evaluate(f"window.__ppippi.backend._test.setFriendShare('u-bob', {{la:-6.21, lo:106.85, t:{now-30000}, x:-1}})")
        p.evaluate(f"window.__ppippi.backend._test.setFriendShare('u-cara', {{la:-6.22, lo:106.86, t:{now-3600000}, x:-1}})")
        p.wait_for_selector("[data-friend='u-bob'] .fresh-live")
        p.wait_for_selector("[data-friend='u-cara'] .fresh-last")
        check("신선도: 30초 전=실시간, 1시간 전=마지막 위치", True)
        p.evaluate(f"window.__ppippi.backend._test.setFriendShare('u-cara', {{la:-6.22, lo:106.86, t:{now-1000}, x:{now-1}}})")
        p.wait_for_selector("[data-friend='u-cara'] .fresh-unavailable")
        check("만료된 공유는 위치 없음으로 표시", True)
        p.evaluate(f"window.__ppippi.backend._test.setFriendShare('u-cara', null)")

        # 언어 변경
        p.goto(BASE + "?member=1&demo=10#/profile")
        p.wait_for_selector(".page-profile"); p.evaluate("document.querySelector(\".ptab[data-ptab='set']\")?.click()")  # v6.20.4 폰: 공개·설정 탭
        p.wait_for_selector("#lang-select")
        p.select_option("#lang-select", "en")
        p.wait_for_selector("#tabbar a[data-tab=inbox] span:has-text('Messages')", timeout=5000)
        check("언어 전환(en): 탭 라벨 번역", p.inner_text("#t-inbox") == "Messages")
        p.select_option("#lang-select", "ja")
        p.wait_for_selector("#t-inbox:has-text('メッセージ')", timeout=5000)
        check("언어 전환(ja)", True)
        p.select_option("#lang-select", "ko")
        p.wait_for_selector("#t-inbox:has-text('메시지')", timeout=5000)

        # 테마
        p.select_option("#theme-select", "dark")
        check("다크 모드 강제", p.evaluate("document.documentElement.dataset.theme") == "dark")
        p.select_option("#theme-select", "auto")

        # 지도: 친구 마커 (같은 페이지 안에서 해시 이동 → 데모 메모리 상태 유지)
        if have_lf:
            # 언어 전환 때 페이지를 다시 불러와 데모 메모리가 초기화됐으므로 친구를 다시 만든다
            p.evaluate("window.__ppippi.backend._test.incomingRequest('u-bob','Bob','🐻')")
            p.wait_for_function("window.__ppippi.store.get().friendRequests.length === 1")
            p.evaluate("window.__ppippi.actions.acceptFriend({from:'u-bob', n:'Bob', e:'🐻'})")
            p.wait_for_function("window.__ppippi.store.get().friends.length === 1")
            p.evaluate(f"window.__ppippi.backend._test.setFriendShare('u-bob', {{la:-6.21, lo:106.85, t:{int(time.time()*1000)-30000}, x:-1}})")
            p.evaluate("location.hash = '#/map'")
            p.wait_for_selector(".leaflet-container", timeout=10000)
            time.sleep(1.2)
            check("지도 로딩(실제 Leaflet)", p.locator(".leaflet-container canvas").count() >= 1)
            badge = p.inner_text(".map-badge")
            check("지도 배지에 친구 1명 표시", "1" in badge and "친구" in badge, badge)
            p.evaluate("window.__ppippi.backend._test.setFriendShare('u-bob', null)")
            time.sleep(0.6)
            check("공유가 끊기면 지도 배지에서 친구 사라짐", "친구" not in p.inner_text(".map-badge"), p.inner_text(".map-badge"))
        p.goto(BASE + "?member=1&demo=10#/friends")
        p.wait_for_selector("#share-card")
        check("친구 화면에 'null' 같은 잘못된 텍스트가 없음", "null" not in p.inner_text("#friends-page").split())
        check("콘솔/페이지 오류 없음", not errs, "; ".join(errs[:3]))
        b.close()
    ok = sum(results)
    print(f"\n{ok}/{len(results)} passed")
    sys.exit(0 if ok == len(results) else 1)

if __name__ == "__main__":
    run()
