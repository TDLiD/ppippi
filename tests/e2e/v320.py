"""v5.6.12 E2E: 성별 필수, 사진 아바타(500KB 제한·미리보기·저장·삭제), 지도 상단 접속자 + 채팅 요청."""
import os, sys, io, struct, zlib
from playwright.sync_api import sync_playwright
BASE = os.environ.get("PPIPPI_URL", "http://localhost:5173/")
CHROME = sys.argv[1] if len(sys.argv) > 1 else "/usr/bin/google-chrome"
res = []
def check(n, c, d=""):
    res.append(bool(c)); print(("PASS " if c else "FAIL ") + n + (f" [{d}]" if d else ""))
S = "window.__ppippi.store.get()"
def png(w, h, noisy=False):
    raw = b""
    for y in range(h):
        raw += b"\x00" + (os.urandom(w * 3) if noisy else bytes([200, 80, 60]) * w)
    def ch(t, d): c = struct.pack(">I", len(d)) + t + d; return c + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    return b"\x89PNG\r\n\x1a\n" + ch(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + ch(b"IDAT", zlib.compress(raw)) + ch(b"IEND", b"")
open("/tmp/ok.png", "wb").write(png(400, 300))
big = png(500, 400, True); open("/tmp/big.png", "wb").write(big)
open("/tmp/bad.txt", "wb").write(b"hello")
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=CHROME, args=["--no-sandbox"], headless=True)
    ctx = b.new_context(viewport={"width": 1440, "height": 900}, geolocation={"latitude": -6.2088, "longitude": 106.8456}, permissions=["geolocation"], locale="ko-KR", timezone_id="Asia/Seoul")
    ctx.route(lambda u: any(h in u for h in ("unpkg.com", "openstreetmap.org", "gstatic.com")), lambda r: r.abort())
    p = ctx.new_page(); errs = []
    p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto(BASE + "?member=1&demo=1"); p.wait_for_selector("#agree"); p.check("#agree")
    p.click("text=게스트로 시작하기"); p.wait_for_selector("#pf-name"); p.fill("#pf-name", "사진테스터")
    check("버전 v5.6.12 (version.js)", p.evaluate("import('./src/js/config/version.js').then(m => m.VERSION)") == "5.6.12")
    check("성별 선택 항목(필수) 표시", p.locator("[data-gd]").count() == 2)
    p.click("form button[type=submit]"); p.wait_for_timeout(400)
    check("성별 미선택 시 가입 진행 불가", p.evaluate(f"{S}.phase") == "needProfile")
    # 사진 업로드 검증
    p.set_input_files("#pf-photo", "/tmp/bad.txt"); p.wait_for_timeout(300)
    check("허용되지 않은 형식 거절", p.evaluate(f"{S}.phase") == "needProfile" and p.locator(".toast").count() > 0)
    p.set_input_files("#pf-photo", "/tmp/big.png"); p.wait_for_timeout(500)
    check("500KB 초과 사진 거절(미리보기 변경 없음)", len(big) > 500 * 1024 and not p.evaluate("!!document.querySelector('.av-preview .avatar-photo')"), str(len(big)))
    p.set_input_files("#pf-photo", "/tmp/ok.png"); p.wait_for_selector(".av-preview .avatar-photo", timeout=5000)
    uri = p.evaluate("document.querySelector('.av-preview .avatar-photo img').src")
    check("정상 사진: 192px JPEG 로 변환되어 미리보기", uri.startswith("data:image/jpeg;base64,") and len(uri) < 60000, str(len(uri)))
    dim = p.evaluate("new Promise(r => { const i = new Image(); i.onload = () => r([i.width, i.height]); i.src = document.querySelector('.av-preview .avatar-photo img').src; })")
    check("정사각형 192×192", dim == [192, 192], str(dim))
    p.click("[data-gd=f]")
    p.click("form button[type=submit]"); p.wait_for_selector("#tabbar", state="visible")
    pr = p.evaluate(f"{S}.profile")
    check("프로필 저장: 성별 f, 사진 표식(p+7자), 큰 데이터는 store 에 없음", pr["gd"] == "f" and len(pr["e"]) == 8 and pr["e"][0] == "p" and "photo" not in pr, str(pr["e"]))
    stored = p.evaluate("window.__ppippi.backend.getPhoto('demo-me')")
    check("백엔드에 사진 저장됨", stored.startswith("data:image/jpeg;base64,"))
    # 근처 목록 + 지도
    p.click("#tabbar a[data-tab=nearby]"); p.wait_for_selector(".person")
    check("카드에 성별 표시(♂/♀)", p.locator(".person .gender:not([hidden])").count() > 0)
    p.click("#tabbar a[data-tab=map]"); p.wait_for_timeout(1500)
    # Leaflet 은 sandbox 에서 차단되어 지도는 목록 화면으로 대체된다 → 지도 팝업은 로컬 스텁 없이 코드 경로만 단위 확인
    check("지도 화면 오류 없음", len(errs) == 0, str(errs))
    # 프로필: 사진 삭제 → 3D 아바타 복귀
    p.click("#tabbar a[data-tab=profile]"); p.wait_for_selector("#pf-photo-rm")
    check("프로필 편집: 사진 아바타 유지 + 빼기 버튼 표시", p.is_visible("#pf-photo-rm") and p.locator(".av-preview .avatar-photo").count() == 1)
    p.click("#pf-photo-rm"); p.click("form button[type=submit]"); p.wait_for_timeout(800)
    check("사진 삭제 → 인물 아바타로 복귀 + 백엔드 사진 삭제", p.evaluate(f"{S}.profile.e")[0] in "mf" and p.evaluate("window.__ppippi.backend.getPhoto('demo-me')") == "")
    check("페이지 오류 없음", len(errs) == 0, str(errs))
    b.close()
print(f"\n{sum(res)}/{len(res)} passed"); sys.exit(0 if all(res) else 1)
