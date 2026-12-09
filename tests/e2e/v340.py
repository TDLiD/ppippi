"""v3.4.0 E2E: 목적 필터 · 위치 거부 안내 · 만남 카드/대화방 숨기기 · 신고 컨텍스트 · 차단 연쇄 정리 · 지도 클러스터(Leaflet 필요: cd /tmp/lf && npm i leaflet@1.9.4)"""
import os, sys
from playwright.sync_api import sync_playwright
BASE = os.environ.get("PPIPPI_URL", "http://localhost:5173/")
CHROME = "/usr/bin/google-chrome"
D = "/tmp/lf/node_modules/leaflet/dist/"
res = []
def check(n, c, d=""):
    res.append(bool(c)); print(("PASS " if c else "FAIL ") + n + (f" [{d}]" if d else ""))
S = "window.__ppippi.store.get()"
def route(r):
    u = r.request.url
    if "leaflet.css" in u: r.fulfill(path=D + "leaflet.css", content_type="text/css")
    elif "leaflet.js" in u: r.fulfill(path=D + "leaflet.js", content_type="application/javascript")
    elif any(h in u for h in ("openstreetmap", "gstatic", "unpkg")): r.abort()
    else: r.continue_()
def start(p, name):
    p.goto(BASE + "?member=1&demo=1"); p.wait_for_selector("#agree"); p.check("#agree")
    p.click("text=게스트로 시작하기"); p.wait_for_selector("#pf-name"); p.fill("#pf-name", name); p.click("[data-gd=m]"); p.click("form button[type=submit]"); p.wait_for_selector("#tabbar", state="visible")
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=CHROME, args=["--no-sandbox"], headless=True)
    # ── 1) 위치 거부 안내 ──
    c0 = b.new_context(viewport={"width": 390, "height": 844}, locale="ko-KR", timezone_id="Asia/Seoul")
    c0.route("**/*", route)
    p = c0.new_page(); errs0 = []; p.on("pageerror", lambda e: errs0.append(str(e)))
    start(p, "거부")
    p.evaluate("window.__ppippi.store.set({ locStatus: 'denied' })")
    p.click("#tabbar a[data-tab=nearby]")
    p.evaluate("window.__ppippi.store.set({ locStatus: 'denied', locError: 'x' })")
    p.wait_for_selector(".gate:not([hidden]) .gate-steps", timeout=4000)
    check("거부 안내: 이유 + 설정 방법 단계", p.is_visible(".gate-steps") and "위치" in p.inner_text(".gate"))
    check("거부 안내: 다시 시도/국가별/도시 선택 모두 제공", p.is_visible("[data-act=locate]") and p.is_visible("[data-act=gate-country]") and p.locator("[data-preset]").count() > 0)
    p.click("[data-act=gate-country]"); p.wait_for_function(f"{S}.scope === 'country'", timeout=4000)
    check("국가별 접속자로 바로 이동(위치 불필요)", p.evaluate(f"{S}.scope") == "country")
    check("거부 화면 페이지 오류 없음", not errs0, str(errs0))
    c0.close()
    # ── 2) 메인 시나리오 ──
    ctx = b.new_context(viewport={"width": 1280, "height": 860}, geolocation={"latitude": -6.2088, "longitude": 106.8456}, permissions=["geolocation"], locale="ko-KR", timezone_id="Asia/Seoul")
    ctx.route("**/*", route)
    p = ctx.new_page(); errs = []; p.on("pageerror", lambda e: (errs.append(str(e)), print("PAGEERR", e)))
    start(p, "만남")
    p.wait_for_function(f"{S}.nearby.length > 0", timeout=8000)
    # 목적 필터
    p.evaluate("""() => { const st = window.__ppippi.store; st.set({ nearby: st.get().nearby.map((u, i) => i < 2 ? { ...u, s: 'langex', sx: Date.now() + 3600000 } : u) }); }""")
    p.evaluate("window.__ppippi.actions.setFilter({ purpose: 'langex' })")
    check("목적 필터 상태 저장", p.evaluate(f"{S}.filters.purpose") == "langex")
    p.click("#tabbar a[data-tab=nearby]"); p.wait_for_selector("select[data-flt=purpose]")
    check("목적 필터 선택 상자 표시", p.is_visible("select[data-flt=purpose]"))
    p.evaluate("window.__ppippi.actions.setFilter({ purpose: '' })")
    # 채팅 만들기
    p.wait_for_selector(".person", timeout=8000)
    first_uid = p.evaluate(f"{S}.nearby[0].uid")
    p.click(".person [data-act=wave]"); p.wait_for_function(f"{S}.chats.length > 0", timeout=10000)
    cid = p.evaluate(f"{S}.chats[0].id"); peer = p.evaluate(f"{S}.chats[0].w")
    p.evaluate(f"location.hash = '#/chat/{cid}'"); p.wait_for_selector(".composer"); p.wait_for_selector(".msgs .msg", timeout=8000)
    # 만남 카드
    p.click("[data-act=meet]"); p.wait_for_selector("dialog[open] [data-f=place]")
    p.fill("[data-f=place]", "Kemang 스타벅스"); p.fill("[data-f=note]", "1층 창가"); p.check("[data-f=loc]")
    p.click("[data-act=meet-send]"); p.wait_for_selector(".bubble.meet-card", timeout=5000)
    txt = p.inner_text(".bubble.meet-card")
    check("만남 카드 표시(장소·메모)", "Kemang" in txt and "1층 창가" in txt, txt.replace("\n", " | "))
    href = p.get_attribute(".meet-link", "href")
    import re
    m = re.search(r"q=(-?\d+\.\d+),(-?\d+\.\d+)", href or "")
    check("지도 링크 + 위치는 소수 3자리로 뭉갬", bool(m) and all(len(g.split(".")[1]) <= 3 for g in m.groups()), href)
    p.click("[data-act=meet]"); p.wait_for_selector("dialog[open] [data-f=place]")
    p.click("[data-act=meet-send]")  # 장소 비움 → 거부
    p.wait_for_timeout(400)
    check("장소 없으면 전송 안 됨", p.locator(".bubble.meet-card").count() == 1)
    p.keyboard.press("Escape")
    # 신고 컨텍스트
    p.evaluate(f"window.__ppippi.actions.report('{peer}', 'spam', 'chat')"); p.wait_for_timeout(300)
    rep = p.evaluate("window.__ppippi.backend.reportsLog")
    check("신고에 컨텍스트 기록(대상·사유·경로·프로필 요약)", len(rep) == 1 and rep[0]["why"] == "spam" and rep[0]["ctx"]["src"] == "chat" and rep[0]["ctx"].get("n"), str(rep))
    for _ in range(3): p.evaluate(f"window.__ppippi.actions.report('{peer}', 'other', 'chat')")
    p.wait_for_timeout(300)
    check("짧은 시간 연속 신고 제한(10분 3건)", len(p.evaluate("window.__ppippi.backend.reportsLog")) == 3)
    # 대화방 숨기기 → 새 메시지가 오면 복귀
    p.evaluate(f"window.__ppippi.actions.leaveChat('{cid}')"); p.wait_for_timeout(300)
    check("대화방 숨기기: 목록에서 사라짐", p.evaluate(f"{S}.chats.length") == 0)
    p.evaluate(f"window.__ppippi.backend.sendMessage('{cid}', '{peer}', '다시 안녕')"); p.wait_for_timeout(300)
    check("새 메시지가 오면 다시 나타남", p.evaluate(f"{S}.chats.length") == 1)
    # 차단 연쇄
    p.evaluate(f"""async () => {{ const b = window.__ppippi.backend; await b.sendFriendRequest('{peer}', 'me', {{n: 'a', e: '🙂'}}); await b.acceptFriendRequest({{uid: 'me', n: 'a', e: '🙂'}}, {{uid: '{peer}', n: 'p', e: '🙂'}}); }}""")
    p.wait_for_function(f"{S}.friends.some(f => f.uid === '{peer}')", timeout=3000)
    p.evaluate(f"window.__ppippi.actions.block('{peer}')"); p.wait_for_timeout(400)
    st = p.evaluate(f"({{ friends: {S}.friends.length, chats: {S}.chats.length, blocked: {S}.blocked.includes('{peer}'), out: Object.keys({S}.outgoingReq).length }})")
    check("차단: 친구 삭제 + 채팅 숨김 + 차단 목록 + 요청 정리", st["friends"] == 0 and st["chats"] == 0 and st["blocked"] and st["out"] == 0, str(st))
    # 지도 클러스터
    p.click("#tabbar a[data-tab=map]"); p.wait_for_selector(".leaflet-container", timeout=8000)
    p.wait_for_timeout(800)
    # 사용자 합성: 멀리 떨어진 2명 + 같은 지점 5명
    p.evaluate("""() => { const st = window.__ppippi.store; const me = st.get().me; const mk = (i, dla, dlo) => ({ uid: 'syn' + i, n: 'U' + i, e: 'm0' + ((i % 9) + 1), gd: 'm', lat: me.lat + dla, lng: me.lng + dlo, dist: 100 * (i + 1), t: Date.now() });
      st.set({ radius: 5000, nearby: [mk(0, 0.02, 0.02), mk(1, -0.02, -0.02), mk(2, 0, 0), mk(3, 0, 0), mk(4, 0, 0), mk(5, 0, 0), mk(6, 0, 0)] }); }""")
    p.wait_for_timeout(1200)
    n_pins = p.locator(".map-pin").count(); n_cl = p.locator(".map-cluster").count()
    check("지도: 흩어진 사용자는 개별 핀", n_pins >= 2, f"pins={n_pins}")
    check("겹친 5명은 숫자 버블 하나로 묶임", n_cl >= 1 and "5" in p.inner_text(".map-cluster"), p.inner_text(".map-cluster") if n_cl else "")
    before = p.locator(".map-pin").count()
    p.locator(".map-cluster").first.click(); p.wait_for_timeout(1500)
    after = p.locator(".map-pin").count(); lst = p.locator(".map-cluster-list .cl-row").count()
    check("버블 클릭: 확대되어 개별 핀으로 풀리거나 사용자 목록 팝업", after > before or lst >= 2, f"pins {before}->{after}, list={lst}")
    check("페이지 오류 없음", not errs, str(errs))
    b.close()
print(f"\n{sum(res)}/{len(res)} passed"); sys.exit(0 if all(res) else 1)
