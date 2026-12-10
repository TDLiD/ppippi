"""라우트×화면 성능·반응형 측정(데모 모드, 로컬 서버). 사용: python3 tests/perf/measure.py [out.json]
 - 첫 방문(캐시 비움)과 재방문(서비스워커/HTTP 캐시 있음) 모두 측정, 모바일은 CPU 4배 느림 + 4G 지연을 흉내낸다
 - 측정: 뷰가 그려지기까지(ms), JS/CSS 요청 수·바이트, 긴 작업 합(TBT 근사), 가로 넘침, 터치 영역 24px 미만 버튼 수"""
import sys, json, time
from playwright.sync_api import sync_playwright
import os
BASE = os.environ.get('PPIPPI_BASE', 'http://localhost:5173/')
VIEWS = {'small': (360, 740, 4), 'phone': (390, 844, 4), 'tablet': (820, 1180, 2), 'desktop': (1366, 768, 1), 'wide': (1920, 1080, 1)}
ROUTES = os.environ['PPIPPI_ROUTES'].split(',') if os.environ.get('PPIPPI_ROUTES') else ['welcome', 'dashboard', 'nearby', 'map', 'inbox', 'friends', 'safety', 'events', 'reputation', 'profile', 'privacy', 'terms', 'location-terms']
INIT = """(() => { window.__lt = 0; window.__lcp = 0; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt += Math.max(0, e.duration - 50); }).observe({ type: 'longtask', buffered: true }); } catch (e) {} })();"""
JS_STAT = """() => { const r = performance.getEntriesByType('resource'); const f = (re) => r.filter((x) => re.test(x.name.split('?')[0])); const js = f(/\\.js$/), css = f(/\\.css$/);
  const sum = (a) => a.reduce((s, x) => s + (x.encodedBodySize || x.decodedBodySize || 0), 0);
  const v = document.querySelector('#view'); const doc = document.documentElement;
  const small = [...document.querySelectorAll('button,a[href],[role=button],input,select')].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && (b.height < 32 || b.width < 32) && getComputedStyle(e).visibility !== 'hidden'; }).length;
  return { js: js.length, jsKB: Math.round(sum(js) / 1024), css: css.length, cssKB: Math.round(sum(css) / 1024), reqs: r.length, tbt: Math.round(window.__lt || 0), scrollW: doc.scrollWidth, clientW: doc.clientWidth, viewKids: v ? v.children.length : -1, small }; }"""
def onboard(b):
    ctx = b.new_context(locale='ko-KR', timezone_id='Asia/Seoul', viewport={'width': 1366, 'height': 900}, permissions=['geolocation'], geolocation={'latitude': -6.2088, 'longitude': 106.8456}); p = ctx.new_page()
    p.route('**/*', lambda r: r.abort() if not r.request.url.startswith(BASE) else r.continue_())
    p.goto(BASE + '?member=1&demo=3'); p.wait_for_selector('#agree'); p.check('#agree'); p.click('text=게스트로 시작하기'); p.wait_for_selector('#pf-name'); p.fill('#pf-name', 'T'); p.click('[data-gd=m]'); p.fill('#pf-bio', 'a'); p.click(".chip:has-text('카페')"); p.click("button[type=submit]:has-text('시작하기')"); p.wait_for_selector('.page-dash .dash-hero')
    st = ctx.storage_state(); ctx.close(); return st
def measure(b, st, vw, route, cold):
    w, h, cpu = VIEWS[vw]; ctx = b.new_context(locale='ko-KR', timezone_id='Asia/Seoul', viewport={'width': w, 'height': h}, storage_state=st, permissions=['geolocation'], geolocation={'latitude': -6.2088, 'longitude': 106.8456}, has_touch=vw in ('phone', 'tablet'), is_mobile=vw == 'phone'); p = ctx.new_page()
    p.route('**/*', lambda r: r.abort() if not r.request.url.startswith(BASE) else r.continue_()); p.add_init_script(INIT)
    cdp = ctx.new_cdp_session(p); cdp.send('Emulation.setCPUThrottlingRate', {'rate': cpu})
    if vw in ('phone', 'tablet'): cdp.send('Network.enable'); cdp.send('Network.emulateNetworkConditions', {'offline': False, 'latency': 150, 'downloadThroughput': 1.6e6 / 8, 'uploadThroughput': 750e3 / 8})
    if not cold:  # 재방문: 한 번 열어 캐시·서비스워커를 채운 뒤 다시 측정
        p.goto(BASE + '?member=1&demo=3#/' + route); p.wait_for_timeout(2500)
    t0 = time.time(); p.goto(BASE + '?member=1&demo=3#/' + route, wait_until='commit') if cold else p.reload(wait_until='commit')
    try: p.wait_for_function("() => { const v = document.querySelector('#view'); return v && v.children.length > 0 && ![...v.querySelectorAll('.spinner,.skeleton,.loading,[aria-busy=true]')].some((e) => e.getBoundingClientRect().height > 0) && v.innerText.trim().length > 20; }", timeout=20000)
    except Exception: pass
    ms = int((time.time() - t0) * 1000); p.wait_for_timeout(600); s = p.evaluate(JS_STAT); s['ms'] = ms; s['fcp'] = int(p.evaluate("() => (performance.getEntriesByName('first-contentful-paint')[0] || {}).startTime || 0")); ctx.close(); return s
if __name__ == '__main__':
    out = {}; only = sys.argv[2].split(',') if len(sys.argv) > 2 else list(VIEWS)
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); st = onboard(b)
        for vw in only:
            for r in ROUTES:
                for cold in (True, False):
                    try: out[f'{vw}/{r}/{"cold" if cold else "warm"}'] = measure(b, st, vw, r, cold)
                    except Exception as e: out[f'{vw}/{r}/{"cold" if cold else "warm"}'] = {'err': str(e)[:120]}
        b.close()
    json.dump(out, open(sys.argv[1] if len(sys.argv) > 1 else '/tmp/perf.json', 'w'), indent=1)
    for k, v in out.items(): print(k, v)
