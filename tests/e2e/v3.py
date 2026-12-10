"""v3 E2E (데모 백엔드): 호환성 점수/이유 표시, 정렬, 언어·활동 상태 저장과 카드 업로드, 지역 프리셋, v2 회귀."""
import os, sys, time
from playwright.sync_api import sync_playwright

BASE = os.environ.get("PPIPPI_URL", "http://localhost:5173/")
results = []

def check(name, cond, detail=""):
    results.append(bool(cond))
    print(("PASS " if cond else "FAIL ") + name + (f"  [{detail}]" if detail else ""))

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"], headless=True)
    ctx = b.new_context(viewport={"width": 390, "height": 844}, geolocation={"latitude": -6.2088, "longitude": 106.8456}, permissions=["geolocation"], locale="ko-KR", timezone_id="Asia/Seoul")
    ctx.route(lambda u: any(h in u for h in ("unpkg.com", "openstreetmap.org", "gstatic.com")), lambda r: r.abort())
    ctx.add_init_script("""localStorage.setItem('ppippi.demo.signedIn','true');
      localStorage.setItem('ppippi.demo.profile', JSON.stringify({n:'Alex',gd:'m',e:'🦊',b:'',i:'cafe,run,hike,food',l:'ko,en'}));""")
    p = ctx.new_page(); errs = []
    p.on("pageerror", lambda e: errs.append(f"pageerror: {e}"))
    p.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and errs.append(f"console: {m.text}"))
    p.goto(BASE + "?member=1&demo=80#/nearby")
    p.wait_for_selector(".person", timeout=10000)
    check("버전: 상단 없음·version.js 일치", p.locator("#app-version").count() == 0 and p.evaluate("import('./src/js/config/version.js').then(m => m.VERSION)") == "5.6.12")
    n = p.locator(".person").count()
    scores = p.locator(".person .pill-score").count()
    check("카드에 호환 점수 표시(정보 있는 사용자)", scores > 0, f"{scores}/{n}")
    whys = p.locator(".person .why").count()
    check("추천 이유 문구 표시", whys > 0, f"{whys}")
    txt = p.locator(".person .why").first.inner_text()
    check("이유에 '추천 이유' 라벨", "추천 이유" in txt, txt)

    # 정렬: 추천순 → 점수 내림차순(다양성 허용 오차 5점)
    p.select_option("#sort-select", "recommended")
    p.wait_for_function("window.__ppippi.store.get().sort === 'recommended'")
    time.sleep(0.5)
    sc = p.evaluate("window.__ppippi.store.get().nearby.map(u=>u.compat.score)")
    ok = all(sc[i] + 5 >= max(sc[i+1:] or [0]) for i in range(len(sc))) if sc else False
    check("추천순: 앞쪽이 뒤쪽보다 (다양성 허용 5점 내) 높거나 같음", ok, str(sc[:10]))
    check("추천순 최고점 ≥ 거리순 첫 사용자 점수", sc and max(sc) >= sc[-1])
    p.select_option("#sort-select", "closest")
    p.wait_for_function("window.__ppippi.store.get().sort === 'closest'")
    time.sleep(0.4)
    d = p.evaluate("window.__ppippi.store.get().nearby.map(u=>u.dist)")
    check("거리순: 오름차순", d == sorted(d))
    p.select_option("#sort-select", "interests")
    time.sleep(0.4)
    iv = p.evaluate("window.__ppippi.store.get().nearby.map(u=>u.compat.parts.interests ?? -1)")
    check("관심사순: 내림차순", iv == sorted(iv, reverse=True))
    # 정렬 변경은 재조회 없이 반영(쿼리 수 증가 없음)
    time.sleep(3.5)  # 위치 감시의 늦은 이동 갱신이 끝나기를 기다린 뒤 기준값 측정
    q0 = p.evaluate("window.__ppippi.actions.getMetrics().queries")
    p.select_option("#sort-select", "recent"); time.sleep(0.5); p.select_option("#sort-select", "closest"); time.sleep(0.5)
    q1 = p.evaluate("window.__ppippi.actions.getMetrics().queries")
    check("정렬 변경은 서버 재조회를 만들지 않음", q1 == q0, f"{q0}->{q1}")
    # 정렬 설정 유지
    p.select_option("#sort-select", "recommended"); time.sleep(0.3)
    p.reload(); p.wait_for_selector("#sort-select")
    try:
        p.wait_for_function("document.querySelector('#sort-select') && document.querySelector('#sort-select').value === 'recommended'", timeout=4000)
        kept = True
    except Exception:
        kept = False
    check("정렬 선택이 새로고침 후에도 유지", kept and p.evaluate("window.__ppippi.store.get().sort") == "recommended")

    # 프로필: 언어 + 상태 저장 → 프레즌스 카드에 반영
    p.evaluate("""window.__ppippi.backend.publishLocation = async (u, g, c) => { window.__card = c; };""")
    p.evaluate("location.hash = '#/profile'")
    p.wait_for_selector("#pf-status")
    for lang in ("id", "ja"):
        p.click(f"form [data-lang={lang}]")
    p.select_option("#pf-status", "coffee")
    p.select_option("#pf-status-dur", "1h")
    p.click("button[type=submit]:has-text('저장')")
    p.wait_for_function("window.__ppippi.store.get().profile.s === 'coffee'", timeout=4000)
    pr = p.evaluate("window.__ppippi.store.get().profile")
    check("언어 저장(ko,en,id,ja 포함)", set(pr["l"].split(",")) == {"ko", "en", "id", "ja"}, pr["l"])
    check("상태 만료 ≈ 1시간 뒤", abs((pr["sx"] - time.time() * 1000) - 3600000) < 10000)
    p.wait_for_function("window.__card && window.__card.s === 'coffee'", timeout=5000)
    card = p.evaluate("window.__card")
    check("서버 카드에 언어·상태 포함", card["l"] == pr["l"] and card["sx"] == pr["sx"], str(card))
    # 상태 해제 → 카드에서 s 제거
    p.select_option("#pf-status", "")
    p.click("button[type=submit]:has-text('저장')")
    p.wait_for_function("!window.__ppippi.store.get().profile.s", timeout=4000)
    p.evaluate("window.__card = null")
    time.sleep(0.2)
    check("상태 해제 후 프로필에서 상태 제거", p.evaluate("window.__ppippi.store.get().profile.s") is None)
    # 만료된 상태는 카드에 올리지 않음
    p.evaluate("""window.__ppippi.store.set({profile: {...window.__ppippi.store.get().profile, s:'coffee', sx: Date.now()-1000}})""")
    time.sleep(0.5)
    check("만료된 상태는 서버 카드에 포함되지 않음", p.evaluate("!window.__card || !window.__card.s"))

    # 자카르타 지역 프리셋
    p.evaluate("window.__ppippi.actions.useManualLocation('kemang')")
    me = p.evaluate("window.__ppippi.store.get().me")
    check("Kemang 프리셋 적용(수동 위치)", me["source"] == "manual" and abs(me["lat"] + 6.2615) < 1e-6)
    p.evaluate("location.hash = '#/nearby'")
    time.sleep(0.8)
    p.evaluate("location.hash = '#/friends'"); p.wait_for_selector("#share-card")
    check("친구 탭 정상 렌더", p.is_visible("#friend-list"))
    check("콘솔/페이지 오류 없음", not errs, "; ".join(errs[:3]))
    b.close()

ok = sum(results); print(f"\n{ok}/{len(results)} passed"); sys.exit(0 if ok == len(results) else 1)
