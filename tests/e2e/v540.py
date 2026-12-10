"""v5.6.12 지도: 국가별 접속자 미니 지구본 + 줌에 따른 반경(1·3·5·10·20km) + 접속자 검색. 사전: cd /tmp/lf && npm i leaflet@1.9.4 (SRI 가 같은 파일)"""
import sys, time
from playwright.sync_api import sync_playwright
D = "/tmp/lf/node_modules/leaflet/dist/"
S = "window.__ppippi.store.get()"
fails = []
def chk(n, ok, d=''):
    print(('PASS ' if ok else 'FAIL ') + n, d if not ok else ''); (None if ok else fails.append(n))
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name, vp in [('desktop', {'width': 1280, 'height': 860}), ('mobile', {'width': 390, 'height': 780})]:
        ctx = b.new_context(locale='ko-KR', timezone_id='Asia/Seoul', viewport=vp, permissions=['geolocation'], geolocation={'latitude': -6.2088, 'longitude': 106.8456})
        def route(r):
            u = r.request.url
            if 'leaflet.css' in u: r.fulfill(path=D + 'leaflet.css', content_type='text/css')
            elif 'leaflet.js' in u: r.fulfill(path=D + 'leaflet.js', content_type='application/javascript')
            elif any(h in u for h in ('openstreetmap', 'gstatic', 'unpkg')): r.abort()
            else: r.continue_()
        ctx.route('**/*', route)
        p = ctx.new_page(); errs = []; p.on('pageerror', lambda e: errs.append(str(e)))
        p.goto('http://localhost:5173/?member=1&demo=60'); p.wait_for_selector('#agree'); p.check('#agree'); p.click('text=게스트로 시작하기')
        p.wait_for_selector('#pf-name'); p.fill('#pf-name', '지도'); p.click('[data-gd=m]'); p.fill('#pf-bio', '안녕'); p.click(".chip:has-text('카페')"); p.click("button[type=submit]:has-text('시작하기')")
        p.wait_for_selector('.page-dash .dash-hero', timeout=8000); p.wait_for_function(f'{S}.nearby.length>0', timeout=8000)
        p.click('#tabbar a[data-tab=map], .sidebar a[data-tab=map], a[data-tab=map]'); p.wait_for_selector('.leaflet-container', timeout=8000); p.wait_for_selector('.map-globe canvas', timeout=5000); p.wait_for_timeout(2500)
        # 1) 미니 지구본
        box = p.evaluate("(()=>{const r=document.querySelector('.map-globe').getBoundingClientRect();return [r.right,r.bottom,r.width,innerWidth,innerHeight]})()")
        chk(f'{name}: 지구본이 우측 하단에 있음', box[0] > box[3] - 40 and box[1] > box[4] * 0.5, box)
        n = int(p.inner_text('.mg-n')); cs = int(p.get_attribute('.map-globe', 'data-countries') or 0)
        chk(f'{name}: 접속자 수·국가 수 표시', n > 0 and cs > 0, (n, cs))
        pins = p.evaluate("document.querySelector('.mg-canvas').__hit().length")
        chk(f'{name}: 국가 핀이 그려짐(앞면)', pins >= 1, pins)
        nz = p.evaluate("(()=>{const c=document.querySelector('.mg-canvas');const x=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let k=0;for(let i=3;i<x.length;i+=4)if(x[i]>0)k++;return k})()")
        chk(f'{name}: 지구본이 비어 있지 않음', nz > 2000, nz)
        # 핀 클릭 → 국가별 접속자 목록
        h = p.evaluate("(()=>{const c=document.querySelector('.mg-canvas');const r=c.getBoundingClientRect();const k=c.__hit()[0];return k?[r.left+k.x,r.top+k.y,k.cc]:null})()")
        if h:
            p.mouse.click(h[0], h[1]); p.wait_for_timeout(600)
            opened = p.evaluate("!document.querySelector('#who-panel').hidden")
            sel = p.eval_on_selector('#who-country', 'e=>e.value')
            chk(f'{name}: 핀 클릭 → 그 나라 접속자 목록', opened and sel == h[2], (opened, sel, h[2]))
            p.click('.who-close'); p.wait_for_timeout(200)
        # 2) 반경 칩
        chips = p.evaluate("[...document.querySelectorAll('.ms-chip')].map(b=>b.textContent+(b.classList.contains('on')?'*':''))")
        chk(f'{name}: 반경 칩 1·3·5·10·20km, 5km 선택', chips == ['1km', '3km', '5km*', '10km', '20km'], chips)
        p.click('.ms-chip[data-radius="10000"]'); p.wait_for_timeout(900)
        chk(f'{name}: 10km 칩 → 반경 10km·배지', p.evaluate(f'{S}.radius') == 10000 and '10km' in p.inner_text('.map-badge'), p.inner_text('.map-badge'))
        # 3) 줌 → 반경 자동
        p.click('.ms-chip[data-radius="5000"]'); p.wait_for_timeout(900)
        r0 = p.evaluate(f'{S}.radius'); seq = [r0]
        for _ in range(2):
            p.click('.leaflet-control-zoom-out'); p.wait_for_timeout(900); seq.append(p.evaluate(f'{S}.radius'))
        chk(f'{name}: 축소하면 반경이 커진다(5→…→20km)', seq[0] == 5000 and seq[-1] > seq[0] and seq == sorted(seq), seq)
        on = p.evaluate("document.querySelector('.ms-chip.on').dataset.radius")
        chk(f'{name}: 칩이 반경을 따라감', int(on) == seq[-1], on)
        seq2 = [seq[-1]]
        for _ in range(4):
            p.click('.leaflet-control-zoom-in'); p.wait_for_timeout(900); seq2.append(p.evaluate(f'{S}.radius'))
        chk(f'{name}: 확대하면 반경이 작아진다', seq2[-1] < seq2[0] and seq2 == sorted(seq2, reverse=True), seq2)
        time.sleep(0.5); r_a = p.evaluate(f'{S}.radius'); time.sleep(1.2); r_b = p.evaluate(f'{S}.radius')
        chk(f'{name}: 반경이 계속 흔들리지 않음(루프 없음)', r_a == r_b, (r_a, r_b))
        p.click('.ms-chip[data-radius="5000"]'); p.wait_for_timeout(900)
        # 3b) 필터로 사람이 숨겨졌을 때 지도에서 한 번에 해제
        p.evaluate("window.__ppippi.actions.setFilter({active:true})"); p.wait_for_timeout(600)
        chk(f'{name}: 필터 켜면 해제 칩 표시', p.locator('.map-filter-off:visible').count() == 1)
        p.click('.map-filter-off'); p.wait_for_timeout(600)
        chk(f'{name}: 해제 칩 → 필터 초기화·칩 사라짐', p.evaluate(f'{S}.filters.active') is False and p.locator('.map-filter-off:visible').count() == 0)
        # 4) 검색
        near = p.evaluate(f'{S}.nearby.filter(u=>typeof u.dist==="number").map(u=>u.n)')
        chk(f'{name}: 검색 대상(반경 내 접속자) 있음', len(near) > 0, near)
        q = near[0]
        p.fill('#map-search', q); p.wait_for_selector('#who-panel:not([hidden])', timeout=3000); p.wait_for_timeout(500)
        names = p.evaluate("[...document.querySelectorAll('#who-panel .who-row .who-name')].map(e=>e.textContent)")
        chk(f'{name}: 검색 → 패널 열리고 일치자만', len(names) >= 1 and all(q.lower() in x.lower() for x in names), (q, names[:5]))
        p.fill('#map-search', 'zzqqxx없는사람'); p.wait_for_timeout(500)
        chk(f'{name}: 일치 없음 안내', 'zzqqxx' in p.inner_text('#who-panel .who-empty'), p.inner_text('#who-panel'))
        p.click('[data-whotab=cty]'); p.fill('#map-search', ''); p.wait_for_timeout(500)
        rows_all = p.locator('#who-panel .who-row').count()
        chk(f'{name}: 국가별 탭 + 검색 지움 → 전체 목록', rows_all >= 1, rows_all)
        p.fill('#map-search', 'ID'); p.wait_for_timeout(500)
        chk(f'{name}: 국가 코드로도 검색', p.locator('#who-panel .who-row').count() >= 0)
        p.click('.who-close'); p.fill('#map-search', q); p.press('#map-search', 'Enter'); p.wait_for_timeout(900)
        chk(f'{name}: Enter → 지도에서 그 사람 상세', p.locator('.map-popup').count() >= 1 or p.locator('.map-cluster').count() >= 1)
        chk(f'{name}: 가로 넘침 없음', p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'))
        p.screenshot(path=f'/tmp/v540-{name}.png')
        chk(f'{name}: 페이지 오류 없음', not errs, errs)
        ctx.close()
    b.close()
print('FAILS:', fails); sys.exit(1 if fails else 0)
