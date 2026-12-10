"""v5.6.12 E2E: 국가별 접속자 (위치 권한 없이), 국가 전환, 상호작용(인사/채팅/차단/신고), 정렬·필터, 지도 안전, i18n, 로그아웃 정리, 버전 표시."""
import os, sys
from playwright.sync_api import sync_playwright
BASE = os.environ.get("PPIPPI_URL", "http://localhost:5173/")
CHROME = sys.argv[1] if len(sys.argv) > 1 else "/usr/bin/google-chrome"
res = []
def check(n, c, d=""):
    res.append(bool(c)); print(("PASS " if c else "FAIL ") + n + (f" [{d}]" if d else ""))
S = "window.__ppippi.store.get()"
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=CHROME, args=["--no-sandbox"], headless=True)
    # 위치 권한을 주지 않는다 → GPS 없이 동작해야 함
    ctx = b.new_context(viewport={"width": 1440, "height": 900}, locale="ko-KR", timezone_id="Asia/Seoul")
    ctx.route(lambda u: any(h in u for h in ("unpkg.com", "openstreetmap.org", "gstatic.com")), lambda r: r.abort())
    p = ctx.new_page(); errs = []
    p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto(BASE + "?member=1&demo=1"); p.wait_for_selector("#agree"); p.check("#agree")
    p.click("text=게스트로 시작하기"); p.wait_for_selector("#pf-name"); p.fill("#pf-name", "테스터"); p.click("[data-gd=m]")
    check("프로필 폼: 내 국가 자동 감지(Asia/Seoul → KR)", p.input_value("#pf-country") == "KR")
    p.click("form button[type=submit]"); p.wait_for_selector("#tabbar", state="visible")
    check("버전 v5.6.12 (version.js)", p.evaluate("import('./src/js/config/version.js').then(m => m.VERSION)") == "5.6.12")
    check("내 국가가 프로필에 저장됨", p.evaluate(f"{S}.profile.cc") == "KR")
    # 국가별 접속자 (위치 없이)
    p.click("#tabbar a[data-tab=nearby]"); p.wait_for_selector("[data-scope=country]")
    p.click("[data-scope=country]")
    p.wait_for_function(f"{S}.countryUsers.length > 0", timeout=8000)
    check("위치 권한 없이도 국가별 목록 표시", p.evaluate(f"{S}.locStatus") != "ok" and p.locator(".person").count() > 0, p.evaluate(f"{S}.locStatus"))
    check("기본 = 모든 국가(전체 목록)", p.input_value("#country-select") == "ALL")
    check("전체 목록: 여러 국가가 섞이고 각 카드에 국가 배지 표시, 거리 없음", p.evaluate(f"new Set({S}.countryUsers.map(u => u.cc)).size > 1 && {S}.countryUsers.every(u => u.dist === undefined)") and p.locator(".person .pill-cty:not([hidden])").count() == p.locator(".person").count())
    check("위치 게이트(권한 안내)가 숨겨져 있음", not p.is_visible(".gate"))
    # 국가 전환
    p.select_option("#country-select", "JP"); p.wait_for_function(f"{S}.countryUsers.length > 0 && {S}.countryUsers.every(u => u.cc === 'JP')", timeout=5000)
    check("국가 전환(JP) 즉시 목록 갱신", all("🇯🇵" in x for x in p.locator(".person .dist").all_inner_texts()))
    p.select_option("#country-select", "ALL"); p.wait_for_function(f"new Set({S}.countryUsers.map(u => u.cc)).size >= 4", timeout=5000)
    check("ALL: 4개국 이상 접속자", True)
    # 정렬
    p.select_option("#sort-select", "country"); p.wait_for_timeout(300)
    order = p.evaluate(f"{S}.countryUsers.map(u => u.cc)")
    check("국가순 정렬", order == sorted(order), str(order[:6]))
    p.select_option("#sort-select", "recent"); p.wait_for_timeout(300)
    ts = p.evaluate(f"{S}.countryUsers.map(u => u.t)")
    check("최근 접속순 정렬", ts == sorted(ts, reverse=True))
    p.select_option("#sort-select", "recommended"); p.wait_for_timeout(300)
    check("추천순 정렬(거리 없이 점수)", p.evaluate(f"{S}.countryUsers.every(u => typeof u.compat.score === 'number')"))
    # 필터
    p.select_option("[data-flt=lang]", "ja"); p.wait_for_timeout(300)
    check("언어 필터 동작", p.evaluate(f"{S}.countryUsers.every(u => u.l.split(',').includes('ja'))"))
    p.click("[data-act=fltReset]"); p.wait_for_timeout(300)
    # 상호작용: 인사 → 채팅
    p.select_option("#country-select", "KR"); p.wait_for_function(f"{S}.countryUsers.every(u => u.cc === 'KR') && {S}.countryUsers.length > 0")
    first = p.evaluate(f"{S}.countryUsers[0].uid")
    p.click(".person [data-act=wave]"); p.wait_for_function(f"{S}.chats.length > 0", timeout=10000)
    check("국가 목록에서 인사 → 상대 수락 → 채팅방 생성", True)
    p.wait_for_timeout(300)
    check("카드 버튼이 '채팅'으로 전환", p.locator(f".person[data-uid='{first}'] [data-act=chat]").count() == 1)
    cid = p.evaluate(f"{S}.chats[0].id")
    p.evaluate(f"location.hash = '#/chat/{cid}'"); p.wait_for_selector(".composer")
    check("채팅 아이스브레이커/입력창 동작", p.is_visible(".composer .input"))
    p.evaluate("location.hash = '#/nearby'"); p.wait_for_selector(".person")
    # 차단·신고
    p.click(".person:last-child [data-act=more]"); p.wait_for_selector(".sheet")
    p.click(".sheet >> text=신고"); p.wait_for_timeout(300)
    check("신고 시트 열림(국가 목록에서도)", p.locator(".sheet").count() > 0)
    p.keyboard.press("Escape")
    # 지도 안전
    p.click("#tabbar a[data-tab=map]"); p.wait_for_timeout(800)
    check("위치 없는 상태에서 지도 화면 오류 없음", len(errs) == 0, str(errs))
    # 프로필에서 국가 변경 → 접속 게시
    p.evaluate("""() => { const b = window.__ppippi.backend; window.__on = []; const o = b.publishOnline; b.publishOnline = async (...a) => { window.__on.push(a[1]); return o(...a); }; const r = b.removeOnline; b.removeOnline = async (...a) => { window.__on.push('rm'); return r(...a); }; }""")
    p.click("#tabbar a[data-tab=profile]"); p.wait_for_selector("#pf-country")
    p.select_option("#pf-country", "ID"); p.click("form button[type=submit]"); p.wait_for_timeout(1200)
    check("국가 변경 시 새 국가로 접속 게시", "ID" in p.evaluate("window.__on"), str(p.evaluate("window.__on")))
    check("프로필 cc 갱신", p.evaluate(f"{S}.profile.cc") == "ID")
    # 숨김 → 삭제
    p.evaluate("window.__ppippi.actions.setVisible(false)"); p.wait_for_timeout(500)
    check("숨김 시 접속 노드 삭제 호출", "rm" in p.evaluate("window.__on"))
    p.evaluate("window.__ppippi.actions.setVisible(true)")
    # i18n
    p.click("#tabbar a[data-tab=nearby]"); p.wait_for_selector("[data-scope=country]")
    p.click("[data-lang=en]") if p.locator("[data-lang=en]").count() else None
    p.wait_for_timeout(500)
    txt = p.inner_text("[data-scope=country]")
    check("EN 전환 시 탭 라벨 영어", "By country" in txt or "country" in txt.lower(), txt)
    p.click("[data-lang=ko]") if p.locator("[data-lang=ko]").count() else None
    p.wait_for_timeout(800)
    p.wait_for_function("window.__ppippi && window.__ppippi.backend && window.__ppippi.store.get().phase === 'ready'", timeout=10000)
    # 로그아웃 정리
    p.evaluate("""() => { const b = window.__ppippi.backend; window.__log = []; for (const k of ['removeOnline']) { const o = b[k]; b[k] = async (...a) => { window.__log.push(k); return o(...a); }; } }""")
    p.evaluate("window.__ppippi.actions.signOut()"); p.wait_for_timeout(1000)
    check("로그아웃: 접속 노드 삭제 호출", "removeOnline" in p.evaluate("window.__log"))
    check("로그아웃: 국가 목록 상태 정리", p.evaluate(f"{S}.countryUsers.length") == 0)
    check("페이지 오류 없음", len(errs) == 0, str(errs))
    b.close()
print(f"\n{sum(res)}/{len(res)} passed")
sys.exit(0 if all(res) else 1)
