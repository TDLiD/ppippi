"""v3.1 E2E (PC 1440×900, 데모 백엔드): PC 레이아웃(사이드바), 근처 필터, 채팅(아이스브레이커·낙관적 전송·재시도), 수동 위치 비게시, 로그아웃 정리, 서비스워커 오프라인."""
import os, sys
from playwright.sync_api import sync_playwright
BASE = os.environ.get("PPIPPI_URL", "http://localhost:5173/")
CHROME = sys.argv[1] if len(sys.argv) > 1 else "/usr/bin/google-chrome"
res = []
def check(n, c, d=""):
    res.append(bool(c)); print(("PASS " if c else "FAIL ") + n + (f" [{d}]" if d else ""))
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=CHROME, args=["--no-sandbox"], headless=True)
    ctx = b.new_context(viewport={"width": 1440, "height": 900}, geolocation={"latitude": -6.2088, "longitude": 106.8456}, permissions=["geolocation"], locale="ko-KR", timezone_id="Asia/Seoul")
    ctx.route(lambda u: any(h in u for h in ("unpkg.com", "openstreetmap.org", "gstatic.com")), lambda r: r.abort())
    p = ctx.new_page(); errs = []
    p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto(BASE + "?member=1&demo=1"); p.wait_for_selector("#agree"); p.check("#agree")
    p.click("text=게스트로 시작하기"); p.wait_for_selector("#pf-name"); p.fill("#pf-name", "테스터"); p.click("[data-gd=m]")
    p.click("form button[type=submit]"); p.wait_for_selector("#tabbar", state="visible")
    # PC 레이아웃
    tb = p.eval_on_selector("#tabbar", "e => { const r=e.getBoundingClientRect(); return {x:r.x,w:r.width,h:r.height}; }")
    check("PC: 탭바가 좌측 사이드바(세로)", tb["x"] < 5 and 200 < tb["w"] < 260 and tb["h"] > 500, str(tb))
    app_w = p.eval_on_selector(".app", "e => e.getBoundingClientRect().width")
    check("PC: 앱이 전체 폭 사용(모바일 컬럼 아님)", app_w >= 1400, str(app_w))
    # 필터
    p.click("#tabbar a[data-tab=nearby]"); p.wait_for_selector(".filterbar")
    p.evaluate("""() => { const s = window.__ppippi.store; }""")
    p.wait_for_function("window.__ppippi.store.get().nearby.length > 0", timeout=8000)
    n0 = p.evaluate("window.__ppippi.store.get().nearby.length")
    p.select_option("[data-flt=lang]", "ja")
    p.wait_for_timeout(300)
    n1 = p.evaluate("window.__ppippi.store.get().nearby.length")
    check("필터: 언어 필터가 목록을 줄이거나 같음", n1 <= n0, f"{n0}->{n1}")
    check("필터: 모든 결과가 선택 언어 포함", p.evaluate("window.__ppippi.store.get().nearby.every(u => String(u.l||'').split(',').includes('ja'))"))
    p.click("[data-act=fltReset]"); p.wait_for_timeout(300)
    check("필터: 초기화로 원복", p.evaluate("window.__ppippi.store.get().nearby.length") == n0)
    q0 = p.evaluate("window.__ppippi.actions && 1")
    # 수동 위치: 게시 호출 없음
    pub = []
    p.evaluate("""() => { const b = window.__ppippi.backend; window.__pub = 0; const o = b.publishLocation; b.publishLocation = async (...a) => { window.__pub++; return o(...a); }; }""")
    p.evaluate("window.__ppippi.actions.useManualLocation('seoul')"); p.wait_for_timeout(800)
    check("수동 위치 선택 시 내 위치 게시 안 함", p.evaluate("window.__pub") == 0, str(p.evaluate("window.__pub")))
    # 채팅
    p.evaluate("window.__ppippi.actions.locate()"); p.wait_for_timeout(800)
    p.click("#tabbar a[data-tab=nearby]"); p.wait_for_selector(".person")
    p.click(".person [data-act=wave]"); p.wait_for_function("window.__ppippi.store.get().chats.length > 0", timeout=10000)
    cid = p.evaluate("window.__ppippi.store.get().chats[0].id")
    p.evaluate(f"location.hash = '#/chat/{cid}'"); p.wait_for_selector(".composer")
    check("채팅: PC 에서 사이드바 유지", p.is_visible("#tabbar"))
    p.wait_for_selector(".msgs .msg", timeout=8000)
    check("채팅: 날짜 구분선(오늘)", p.is_visible(".date-sep") and "오늘" in p.inner_text(".date-sep"))
    # 실패 → 재시도
    p.evaluate("""() => { const b = window.__ppippi.backend; window.__orig = b.sendMessage; b.sendMessage = async () => { throw new Error('boom'); }; }""")
    p.fill(".composer .input", "안녕 실패테스트"); p.click(".composer button[type=submit]")
    p.wait_for_selector(".msg.failed", timeout=4000)
    check("채팅: 전송 실패 표시 + 재시도 버튼", p.is_visible(".msg.failed .state button"))
    p.evaluate("() => { window.__ppippi.backend.sendMessage = window.__orig; }")
    p.click(".msg.failed .state button"); p.wait_for_timeout(1500)
    check("채팅: 재시도 성공 후 실패 표시 사라짐", p.locator(".msg.failed").count() == 0 and p.locator(".msg.pending").count() == 0)
    check("채팅: 메시지가 1번만 표시", p.locator(".msg.mine .bubble", has_text="안녕 실패테스트").count() == 1)
    # 로그아웃 정리
    p.evaluate("""() => { const b = window.__ppippi.backend; window.__log = []; for (const k of ['clearShares','removeLocation']) { const o = b[k]; b[k] = async (...a) => { window.__log.push(k); return o(...a); }; } }""")
    p.evaluate("window.__ppippi.actions.signOut()"); p.wait_for_timeout(1000)
    log = p.evaluate("window.__log")
    check("로그아웃: 공유 철회 + 위치 삭제 호출", "clearShares" in log and "removeLocation" in log, str(log))
    check("로그아웃: 클라이언트 위치/목록 상태 정리", p.evaluate("(() => { const s = window.__ppippi.store.get(); return s.me === null && s.nearby.length === 0 && s.phase === 'signedOut'; })()"))
    # 서비스워커 오프라인
    p2 = ctx.new_page(); p2.goto(BASE + "?member=1"); p2.wait_for_function("navigator.serviceWorker.controller !== null || navigator.serviceWorker.ready.then(() => true)", timeout=8000)
    p2.reload(); p2.wait_for_function("!!navigator.serviceWorker.controller", timeout=8000)
    ctx.set_offline(True)
    p2.reload(); p2.wait_for_selector(".topbar", timeout=8000)
    check("PWA: 오프라인에서도 앱 셸 로드", p2.is_visible(".brand-mark"))
    ctx.set_offline(False)
    check("페이지 오류 없음", not errs, "; ".join(errs[:2]))
    b.close()
print(f"{sum(res)}/{len(res)} passed"); sys.exit(0 if all(res) else 1)
