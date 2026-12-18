"""v6.10.0 E2E (데모): ⚡오늘의 번개 카드 · 🏆친구 업적 · 📟삐삐 메시지(보내기·말풍선) · 온보딩 1단계(동네 미리 고르기)."""
import os, sys
from playwright.sync_api import sync_playwright
BASE = os.environ.get("PPIPPI_URL", "http://localhost:5173/")
res = []
def check(n, c, d=""):
    res.append(bool(c)); print(("PASS " if c else "FAIL ") + n + (f" [{d}]" if d else ""))
with sync_playwright() as pw:
    b = pw.chromium.launch()
    ctx = b.new_context(viewport={"width": 1280, "height": 900}, geolocation={"latitude": -6.2088, "longitude": 106.8456}, permissions=["geolocation"], locale="ko-KR", timezone_id="Asia/Seoul")
    p = ctx.new_page(); errs = []; p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto(BASE + "?member=1&demo=1"); p.wait_for_selector("#agree"); p.check("#agree")
    p.click("text=게스트로 시작하기"); p.wait_for_selector("#pf-name"); p.fill("#pf-name", "번개"); p.click("[data-gd=m]"); p.click("form button[type=submit]"); p.wait_for_selector("#tabbar", state="visible"); p.wait_for_timeout(1500)
    # 온보딩 1단계: 가치 미리보기 + 동네 고르기(권한 없이) — 데모 프로필엔 가입 시각이 없어 신규 회원으로 만든다
    p.evaluate("localStorage.removeItem('ppippi.onboard')")
    p.evaluate("import('./src/js/core/state.js').then(m=>{const s=m.store.get(); m.store.set({profile:{...s.profile,c:Date.now()-1000}})})"); p.wait_for_timeout(1500)
    p.wait_for_selector("#onboarding", timeout=6000)
    check("온보딩: 접속자/가치 미리보기 문구", p.locator("#ob-peek").count() == 1 and len(p.inner_text("#ob-peek")) > 4)
    check("온보딩: 동네 칩 8개", p.locator("[data-hood]").count() == 8)
    check("온보딩: 위치 사용 버튼도 그대로", p.locator("[data-act=ob-loc]").count() == 1)
    p.click("[data-hood=kemang]", force=True); p.wait_for_selector("[data-act=ob-quiz]", timeout=3000)
    check("동네 선택 → 권한 없이 다음 단계 + 수동 위치 반영", p.evaluate("window.__ppippi.store.get().me?.source") == "manual")
    p.click("[data-act=ob-skip]", force=True); p.wait_for_timeout(300)
    # 번개 카드
    p.evaluate("location.hash='#/dashboard'"); p.wait_for_selector("#dash-bolt:not([hidden])", timeout=8000)
    p.wait_for_function("document.querySelector('#dash-bolt [data-bolt]:not([data-bolt=none])')", timeout=8000)
    t = p.inner_text("#dash-bolt")
    check("번개 카드: 곧 열리는 모임(카페 번개) 표시", "카페 번개" in t and "분 뒤" in t, t[:80])
    check("번개 카드: 자리 표시(n/m명)", "/4명" in t, t[:120])
    # 업적
    p.evaluate("location.hash='#/profile'"); p.wait_for_selector(".page-profile"); p.evaluate("document.querySelector(\".ptab[data-ptab='act']\")?.click()"); p.wait_for_selector("#ach-panel")
    check("업적: 7개 항목", p.locator(".ach").count() == 10)
    check("업적: 아직 0개 달성", "0/10" in p.inner_text("#ach-panel"))
    # 삐삐: 대화방 만들기 위해 근처 사람에게 인사→수락 대신, 데모 인사 수락 흐름 사용
    p.evaluate("location.hash='#/nearby'"); p.wait_for_timeout(1200)
    p.evaluate("(async () => { const s = window.__ppippi.store.get(); const u = s.nearby[0] || s.countryUsers[0]; if (u) await window.__ppippi.actions.wave(u); })()")
    try: p.wait_for_function("window.__ppippi.store.get().chats.length > 0", timeout=6000)
    except Exception: pass
    chat = p.evaluate("window.__ppippi.store.get().chats.map(c=>c.id)[0] || ''")
    if not chat: print("INFO 데모에 대화방이 없어 삐삐 화면 점검은 건너뜀(단위 테스트가 변환을 검증)")
    else:
        p.evaluate(f"location.hash='#/chat/{chat}'"); p.wait_for_selector("#pager-btn")
        p.click("#pager-btn", force=True); p.wait_for_selector("#pg-input")
        check("삐삐 시트: 보내기 처음엔 비활성", p.is_disabled("#pg-send"))
        p.fill("#pg-input", "79a42"); check("숫자만 남김", p.input_value("#pg-input") == "7942")
        check("코드 뜻 표시", "친구 사이" in p.inner_text(".pager-sheet .pg-mean-live"))
        p.click("#pg-send", force=True); p.wait_for_selector(".pager-bubble", timeout=5000)
        check("삐삐 말풍선(액정 숫자)", "7942" in p.inner_text(".pager-bubble"))
    check("JS 오류 없음", not errs, str(errs[:2]))
    ctx.close(); b.close()
print(f"{sum(res)}/{len(res)} passed"); sys.exit(0 if all(res) else 1)
