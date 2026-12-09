# v5.2.2 — 모바일 시작 화면: 백엔드(Firebase)가 느려도 18세 체크·게스트 시작이 즉시 반응하고 준비되면 이어서 진행.
# 느린 백엔드는 이 테스트가 직접 띄우는 지연 서버(데모 백엔드 파일만 DELAY 초 지연)로 재현한다. 실제 Firebase 는 샌드박스에서 접근 불가(미검증).
import http.server, socketserver, threading, time, os, sys
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); DELAY = 5; PORT = 5199
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def do_GET(self):
        if 'services/backend/demo.js' in self.path: time.sleep(DELAY)
        super().do_GET()
    def log_message(self, *a): pass
class S(socketserver.ThreadingMixIn, http.server.HTTPServer): daemon_threads = True; allow_reuse_address = True
srv = S(('127.0.0.1', PORT), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
ok = True
def chk(n, c, d=''):
    global ok; print(('PASS ' if c else 'FAIL ') + n + (f' [{d}]' if d else '')); ok = ok and bool(c)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, locale='ko-KR', timezone_id='Asia/Seoul')
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    t0 = time.time(); pg.goto(f'http://127.0.0.1:{PORT}/index.html?demo=24', wait_until='commit')
    pg.wait_for_selector('#agree', state='attached', timeout=30000); t1 = time.time() - t0
    chk('시작 화면이 백엔드 로딩(5s)을 기다리지 않고 표시', t1 < 3, f'{t1:.1f}s')
    chk('패널이 잠겨(inert) 있지 않음', not pg.evaluate("document.querySelector('.auth-panel').hasAttribute('inert')"))
    pg.tap('#agree')
    chk('연결 전에도 18세 체크가 즉시 반영', pg.evaluate("document.querySelector('#agree').checked"))
    g = lambda: pg.evaluate("(()=>{const b=[...document.querySelectorAll('.auth-panel .btn-block')];return {google:b[0].disabled,guest:b[1].disabled}})()")
    s = g(); chk('체크 직후 게스트 버튼 활성(연결 대기 중에도)', s['guest'] is False, str(s))
    chk('Google 버튼은 연결 전 비활성(팝업 제약)', s['google'] is True)
    chk('연결 안내 문구 표시', pg.is_visible('.conn-note'))
    pg.tap('.auth-panel .btn-soft.btn-block')  # 게스트 시작을 연결 전에 탭 → 대기열
    pg.wait_for_timeout(300)
    chk('연결 전 게스트 탭: 중복 탭 방지(버튼 잠김)', pg.evaluate("document.querySelectorAll('.auth-panel .btn-block')[1].disabled"))
    try: pg.wait_for_selector('text=프로필 만들기', timeout=30000); chk('연결되면 자동으로 게스트 진행(프로필 만들기)', True, f'{time.time()-t0:.1f}s')
    except Exception: chk('연결되면 자동으로 게스트 진행(프로필 만들기)', False)
    chk('페이지 오류 없음', not errs, str(errs[:1]))
    # 3D 지연: 첫 화면 직후엔 없고, 유휴 시 생성
    pg2 = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, locale='ko-KR', timezone_id='Asia/Seoul').new_page(); pg2.goto(f'http://127.0.0.1:{PORT}/index.html?demo=24', wait_until='commit'); pg2.wait_for_selector('#agree', state='attached')
    pg2.wait_for_timeout(2500)
    chk('지구본 캔버스가 유휴 시 생성됨', pg2.evaluate("!!document.querySelector('.globe-fig canvas')"))
    b.close()
srv.shutdown(); sys.exit(0 if ok else 1)
