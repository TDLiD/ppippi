# v5.6.10 — 캐시 기반 즉시 부팅(데모 백엔드를 5초 지연시켜 느린 Firebase 를 재현): 재방문 시 스피너 대신 앱 화면이 바로 뜨고,
# 아직 없는 동작 호출은 대기열로 처리되며, 로그아웃하면 캐시가 지워지고 다음 방문엔 시작 화면이 뜬다. lite 모드(저사양) 정적 표시도 확인.
import http.server, socketserver, threading, time, os, sys
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); DELAY = [0]; PORT = 5198
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def do_GET(self):
        if 'services/backend/demo.js' in self.path and DELAY[0]: time.sleep(DELAY[0])
        super().do_GET()
    def end_headers(self): self.send_header('Cache-Control', 'no-store'); super().end_headers()
    def log_message(self, *a): pass
class S(socketserver.ThreadingMixIn, http.server.HTTPServer): daemon_threads = True; allow_reuse_address = True
srv = S(('127.0.0.1', PORT), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{PORT}/index.html?demo=24'
ok = True
def chk(n, c, d=''):
    global ok; print(('PASS ' if c else 'FAIL ') + n + (f' [{d}]' if d else '')); ok = ok and bool(c)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, locale='ko-KR', timezone_id='Asia/Seoul'); pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    # 1) 첫 방문: 게스트로 가입(백엔드 즉시) → 프로필 만들기 → 앱 진입 → 캐시 저장
    pg.goto(URL); pg.wait_for_selector('#agree'); pg.tap('#agree'); pg.tap('.auth-panel .btn-soft.btn-block'); pg.wait_for_selector('text=프로필 만들기', timeout=20000)
    pg.fill('#pf-name', '테스터'); pg.click('[data-gd=m]'); pg.click(".chip:has-text('카페')"); pg.click(".chip:has-text('러닝')"); pg.click("button[type=submit]:has-text('시작하기')"); pg.wait_for_function("window.__ppippi.store.get().phase==='ready'", timeout=20000); pg.wait_for_timeout(800)
    has = pg.evaluate("localStorage.getItem('ppippi.bootCache')!==null && localStorage.getItem('ppippi.lastUid')!==null")
    phase = pg.evaluate("window.__ppippi.store.get().phase")
    chk('앱 진입 후 부팅 캐시·마지막 uid 저장', has and phase == 'ready', phase)
    # 2) 재방문 + 느린 백엔드(6s): 스피너가 아니라 앱 화면(탭바)이 즉시 표시되어야 한다
    DELAY[0] = 6
    pg2 = ctx.new_page(); errs2 = []; pg2.on('pageerror', lambda e: errs2.append(str(e) + ' @ ' + str(getattr(e,'stack','') )[:300]))
    t0 = time.time(); pg2.goto(URL, wait_until='commit'); pg2.wait_for_selector('.tabbar a', timeout=20000); t1 = time.time() - t0
    chk('재방문: 백엔드 로딩(6s)을 기다리지 않고 앱 화면 표시', t1 < 3.5, f'{t1:.1f}s')
    st = pg2.evaluate("(()=>{const s=window.__ppippi.store.get();return {phase:s.phase,opt:s.optimistic,name:s.profile?.n}})()")
    chk('캐시 프로필로 먼저 표시(optimistic)', st['phase'] == 'ready' and st['opt'] is True and st['name'] == '테스터', str(st))
    chk('로딩 스피너 없음', not pg2.query_selector('.welcome .spinner'))
    chk('준비 전에는 뼈대 화면(skeleton)', pg2.query_selector('.boot-skel') is not None)
    # 대기열: 백엔드 준비 전 동작 호출이 오류 없이 나중에 실행
    r = pg2.evaluate("(async()=>{try{const v=window.__ppippi.actions.publicSettings(); return typeof v?.then==='function'}catch(e){return 'ERR '+e.message}})()")
    chk('준비 전 동작 호출은 대기열(예외 없음)', r is True, str(r))
    pg2.wait_for_function("window.__ppippi.store.get().optimistic===false", timeout=30000)
    chk('백엔드 준비 후 실제 세션으로 교체', pg2.evaluate("window.__ppippi.store.get().phase")=='ready' and pg2.evaluate("!!window.__ppippi.store.get().user?.uid"))
    chk('페이지 오류 없음', not errs2, str(errs2[:1]))
    # 3) 로그아웃 → 캐시 삭제 → 다음 방문은 시작 화면
    pg2.evaluate("window.__ppippi.actions.signOut()"); pg2.wait_for_function("window.__ppippi.store.get().phase==='signedOut'", timeout=20000); pg2.wait_for_timeout(300)
    chk('로그아웃 시 부팅 캐시 삭제', pg2.evaluate("localStorage.getItem('ppippi.bootCache')===null && localStorage.getItem('ppippi.lastUid')===null"))
    DELAY[0] = 0; pg3 = ctx.new_page(); pg3.goto(URL); pg3.wait_for_selector('#agree', timeout=20000)
    chk('로그아웃 뒤 재방문은 시작 화면', True)
    # 4) lite 모드
    ctx2 = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    pl = ctx2.new_page(); pl.add_init_script("Object.defineProperty(navigator,'deviceMemory',{get:()=>2})"); pl.goto(URL); pl.wait_for_selector('#agree')
    chk('저사양(메모리 2GB) → lite 모드', pl.evaluate("document.documentElement.classList.contains('lite')"))
    chk('lite: 카드 링이 정적 가로 목록', pl.evaluate("getComputedStyle(document.querySelector('.ring')).display")=='flex')
    b.close()
srv.shutdown(); sys.exit(0 if ok else 1)
