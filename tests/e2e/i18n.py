"""언어 전환 E2E: EN/ID/KO 선택 시 화면 전체 UI 문구가 해당 언어로 표시되는지(한글 잔존 검사). 데모 가상 이웃의 이름/소개는 제외."""
import os, re, sys
from playwright.sync_api import sync_playwright
BASE = os.environ.get("PPIPPI_URL", "http://localhost:5173/")
CHROME = sys.argv[1] if len(sys.argv) > 1 else "/usr/bin/google-chrome"
HAN = re.compile(r"[가-힣]")
res = []
def check(n, c, d=""):
    res.append(bool(c)); print(("PASS " if c else "FAIL ") + n + (f" [{d}]" if d else ""))
JS = """() => { const out=[]; const w=document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
 while (w.nextNode()) { const n=w.currentNode; const el=n.parentElement; if(!el||['SCRIPT','STYLE','NOSCRIPT'].includes(el.tagName)) continue;
  if (el.closest('[data-demo], .lang-switch')) continue; if (/^(한국어)$/.test(n.textContent.trim()) || el.classList.contains('bio') || el.classList.contains('person-name') || el.classList.contains('strip-name')) continue; if (/[가-힣]/.test(n.textContent)) out.push((el.className||el.tagName)+': '+n.textContent.trim().slice(0,40)); }
 for (const el of document.querySelectorAll('[placeholder],[aria-label],[title]')) for (const a of ['placeholder','aria-label','title']) { const v=el.getAttribute(a); if (v && /[가-힣]/.test(v)) out.push(a+': '+v); }
 return out; }"""
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=CHROME, args=["--no-sandbox"], headless=True)
    for lang, label, probe in (("en", "EN", "Friends"), ("id", "ID", "Teman"), ("ko", "KO", "친구")):
        ctx = b.new_context(viewport={"width": 390, "height": 844}, geolocation={"latitude": -6.2088, "longitude": 106.8456}, permissions=["geolocation"], locale="ko-KR")
        ctx.route(lambda u: any(h in u for h in ("unpkg.com", "openstreetmap.org", "gstatic.com")), lambda r: r.abort())
        p = ctx.new_page(); errs = []
        p.on("pageerror", lambda e: errs.append(str(e)))
        p.goto(BASE + "?demo=1"); p.wait_for_selector("#agree")
        p.click(f".lang-switch button[data-lang={lang}]"); p.wait_for_selector("#agree")
        bad = p.evaluate(JS) if lang != "ko" else []
        check(f"{label}: 로그인 전 화면 한글 없음", not bad, "; ".join(bad[:5]))
        p.check("#agree"); p.click(".btn-primary >> nth=-1") if False else None
        p.click("button:has-text('" + {"en": "Start as guest", "id": "", "ko": "게스트로 시작하기"}[lang] + "')") if lang != "id" else p.click(f"text={p.evaluate('document.querySelectorAll(\".btn\")[1]?.textContent') or ''}")
        p.wait_for_selector("#pf-name"); p.fill("#pf-name", "Tester"); p.click("[data-gd=m]")
        bad = p.evaluate(JS) if lang != "ko" else []
        check(f"{label}: 프로필 만들기 화면 한글 없음", not bad, "; ".join(bad[:5]))
        p.click("form button[type=submit]"); p.wait_for_selector("#tabbar", state="visible")
        for tab in ("map", "friends", "nearby", "inbox", "profile"):
            p.click(f"#tabbar a[data-tab={tab}]"); p.wait_for_timeout(900)
            bad = p.evaluate(JS) if lang != "ko" else []
            check(f"{label}: {tab} 탭 한글 없음", not bad, "; ".join(bad[:6]))
        tab_text = p.inner_text("#tabbar")
        check(f"{label}: 탭바 언어", probe in tab_text, tab_text.replace("\n", "/"))
        check(f"{label}: 페이지 오류 없음", not errs, "; ".join(errs[:2]))
        ctx.close()
    b.close()
print(f"{sum(res)}/{len(res)} passed"); sys.exit(0 if all(res) else 1)
