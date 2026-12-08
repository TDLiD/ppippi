# v5.2.17 — 대시보드 프레임 균형 + 내 위치 정보 카드(외부 API 는 모의 응답: 실서비스 응답/가용성은 샌드박스에서 검증 불가)
import json, sys
from playwright.sync_api import sync_playwright
ok = True
def chk(n, c, d=''):
    global ok; print(('PASS ' if c else 'FAIL ') + n + (f' [{d}]' if d else '')); ok = ok and bool(c)
J = lambda o: dict(status=200, content_type='application/json', headers={'access-control-allow-origin': '*'}, body=json.dumps(o))
def mock(ctx, news_ok=True):
    ctx.route('**/api.bigdatacloud.net/**', lambda r: r.fulfill(**J({'city': 'Jakarta', 'countryCode': 'ID'})))
    ctx.route('**/api.open-meteo.com/**', lambda r: r.fulfill(**J({'current': {'temperature_2m': 31.4, 'apparent_temperature': 36, 'relative_humidity_2m': 72, 'weather_code': 2, 'wind_speed_10m': 2.4, 'is_day': 1}, 'daily': {'temperature_2m_max': [33], 'temperature_2m_min': [25], 'precipitation_probability_max': [40]}, 'timezone': 'Asia/Jakarta'})))
    ctx.route('**/air-quality-api.open-meteo.com/**', lambda r: r.fulfill(**J({'current': {'us_aqi': 88}})))
    ctx.route('**/open.er-api.com/**', lambda r: r.fulfill(**J({'result': 'success', 'rates': {'USD': 1, 'KRW': 1400, 'IDR': 16000}})))
    ctx.route('**/api.gdeltproject.org/**', lambda r: r.fulfill(**J({'articles': [{'title': 'Berita <b>satu</b>', 'url': 'https://news.test/1', 'domain': 'news.test'}, {'title': 'Berita dua', 'url': 'https://news.test/2', 'domain': 'news.test'}]})) if news_ok else r.abort())
def enter(pg, url):
    pg.goto(url); pg.wait_for_selector('#agree'); pg.check('#agree'); pg.click('text=게스트로 시작하기')
    pg.wait_for_selector('#pf-name'); pg.fill('#pf-name', '테스터'); pg.click('[data-gd=m]'); pg.fill('#pf-bio', '안녕하세요')
    pg.click(".chip:has-text('카페')"); pg.click("button[type=submit]:has-text('시작하기')"); pg.wait_for_selector('.page-dash .dash-hero', timeout=8000); pg.wait_for_timeout(3500)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name, vp in [('desktop', {'width': 1280, 'height': 900}), ('tablet', {'width': 800, 'height': 900}), ('mobile', {'width': 390, 'height': 844})]:
        ctx = b.new_context(locale='ko-KR', viewport=vp, permissions=['geolocation'], geolocation={'latitude': -6.2088, 'longitude': 106.8456}); mock(ctx)
        pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); reqs = []; pg.on('request', lambda r: reqs.append(r.url))
        enter(pg, 'http://localhost:5173/?member=1&demo=60')
        card = pg.locator('#place-card'); chk(f'{name}: 내 위치 카드 존재', card.count() == 1)
        txt = card.inner_text() if card.count() else ''
        chk(f'{name}: 도시·날씨·환율·뉴스 표시', 'Jakarta' in txt and '31°' in txt and 'IDR' in txt and 'Berita' in txt, txt.replace('\n', ' | ')[:160])
        chk(f'{name}: 뉴스 제목은 텍스트로만(태그 미해석)', pg.evaluate("!document.querySelector('#place-card .pl-news-list b')"))
        chk(f'{name}: 뉴스 링크 noopener', pg.evaluate("[...document.querySelectorAll('#place-card .pl-news-list a')].every(a=>/noopener/.test(a.rel)&&a.target==='_blank')"))
        sent = [u for u in reqs if 'open-meteo' in u or 'bigdatacloud' in u]
        chk(f'{name}: 외부로 나간 좌표는 소수 둘째 자리', sent and all(('latitude=-6.21' in u) for u in sent) and not any('208' in u for u in sent), str(sent[:1]))
        m = pg.evaluate("""() => { const q = s => document.querySelector(s)?.getBoundingClientRect(); const g = document.querySelector('.dash-grid'); const kids = [...g.children].filter(e => e.offsetParent).map(e => e.getBoundingClientRect()); const tr = [...document.querySelector('.dash-trio').children].map(e => e.getBoundingClientRect()); const tl = [...document.querySelectorAll('.dash-tile')].map(e => Math.round(e.getBoundingClientRect().top)); return { gridH: kids.map(k => Math.round(k.height)), gridTop: kids.map(k => Math.round(k.top)), trioH: tr.map(k => Math.round(k.height)), trioTop: tr.map(k => Math.round(k.top)), tileRows: [...new Set(tl)].length, ov: document.documentElement.scrollWidth - innerWidth }; }""")
        if name == 'desktop':
            chk('데스크톱: 추천/내 위치 같은 높이(좌우 균형)', len(m['gridH']) < 2 or len(set(m['gridH'])) == 1, str(m['gridH']))
            chk('데스크톱: 하단 3카드 높이 동일·같은 줄', len(set(m['trioH'])) == 1 and len(set(m['trioTop'])) == 1, f"{m['trioH']} {m['trioTop']}")
            chk('데스크톱: KPI 타일 한 줄(5칸)', m['tileRows'] == 1, str(m['tileRows']))
        if name == 'tablet': chk('태블릿: KPI 타일 한 줄(4+1 분리 없음)', m['tileRows'] == 1, str(m['tileRows']))
        chk(f'{name}: 가로 넘침 없음', m['ov'] <= 0, str(m['ov']))
        chk(f'{name}: 페이지 오류 없음', not errs, str(errs[:2]))
        pg.screenshot(path=f'/tmp/dash_{name}.png', full_page=True); ctx.close()
    # 뉴스만 실패해도 날씨·환율은 표시
    ctx = b.new_context(locale='ko-KR', viewport={'width': 1280, 'height': 900}, permissions=['geolocation'], geolocation={'latitude': 37.5665, 'longitude': 126.978}); mock(ctx, news_ok=False)
    pg = ctx.new_page(); enter(pg, 'http://localhost:5173/?member=1&demo=60')
    t = pg.locator('#place-card').inner_text()
    chk('뉴스 실패해도 날씨·환율 유지 + 안내 문구', '31°' in t and 'IDR' in t and '표시할 정보가 없어요' in t, t.replace('\n', ' | ')[:140])
    ctx.close()
    # 위치 꺼짐: 외부 요청 없음
    ctx = b.new_context(locale='ko-KR', viewport={'width': 1280, 'height': 900}, permissions=[]); mock(ctx); pg = ctx.new_page(); reqs = []; pg.on('request', lambda r: reqs.append(r.url))
    enter(pg, 'http://localhost:5173/?member=1&demo=60')
    chk('위치 꺼짐: 안내만 표시하고 외부 요청 없음', not any(k in u for u in reqs for k in ('open-meteo', 'bigdatacloud', 'er-api', 'gdelt')), str([u for u in reqs if 'meteo' in u][:1]))
    b.close()
sys.exit(0 if ok else 1)
