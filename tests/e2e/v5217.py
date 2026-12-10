# v5.6.12 — 대시보드 프레임 균형 + 내 위치 정보 카드(외부 API 는 모의 응답: 실서비스 응답/가용성은 샌드박스에서 검증 불가)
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
    ctx.route('**/api.gdeltproject.org/**', lambda r: r.fulfill(**J({'articles': [{'title': '인니 <b>소식</b> 하나', 'url': 'https://news.test/0', 'domain': 'news.test'}, {'title': 'Berita <b>satu</b>', 'url': 'https://news.test/1', 'domain': 'news.test'}, {'title': 'Berita dua', 'url': 'https://news.test/2', 'domain': 'news.test'}]})) if news_ok else r.abort())
def enter(pg, url):
    pg.goto(url); pg.wait_for_selector('#agree'); pg.check('#agree'); pg.click('text=게스트로 시작하기')
    pg.wait_for_selector('#pf-name'); pg.fill('#pf-name', '테스터'); pg.click('[data-gd=m]'); pg.fill('#pf-bio', '안녕하세요')
    pg.click(".chip:has-text('카페')"); pg.click("button[type=submit]:has-text('시작하기')"); pg.wait_for_selector('.page-dash .dash-hero', timeout=8000); pg.wait_for_timeout(3500)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name, vp in [('desktop', {'width': 1280, 'height': 900}), ('tablet', {'width': 800, 'height': 900}), ('mobile', {'width': 390, 'height': 844})]:
        ctx = b.new_context(locale='ko-KR', timezone_id='Asia/Seoul', viewport=vp, permissions=['geolocation'], geolocation={'latitude': -6.2088, 'longitude': 106.8456}); mock(ctx)
        pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); reqs = []; pg.on('request', lambda r: reqs.append(r.url))
        enter(pg, 'http://localhost:5173/?member=1&demo=60')
        card = pg.locator('#place-card'); chk(f'{name}: 내 위치 카드 존재', card.count() == 1)
        txt = card.inner_text() if card.count() else ''
        chk(f'{name}: 도시·날씨·환율·뉴스 표시', 'Jakarta' in txt and '31°' in txt and 'IDR' in txt and '인니' in txt and 'Berita' not in txt, txt.replace('\n', ' | ')[:160])
        chk(f'{name}: 오늘 환율 = 100 IDR 당 KRW(시장환율 대체값 8.75)', '오늘 환율 · 100 IDR' in txt and '8.75 KRW' in txt, '')
        chk(f'{name}: 한국어 뉴스 탭 표시', pg.locator('#place-card .pl-tab').count() == 2)
        if name == 'desktop':
            pg.evaluate("""async () => { const { actions } = await import('/src/js/core/actions.js'); const d = new Date().toISOString().slice(0, 10);
              actions.placeData = async () => ({ fx: { v: 7.15, d, u: 100 }, news: { t: Date.now(), list: [{ t: '서울시 문화상 무관한 기사', u: 'https://news.test/x', s: 'x.test', p: Date.now() }, ...Array.from({ length: 10 }, (_, i) => ({ t: `인도네시아 뉴스 ${i + 1} <b>x</b>`, u: `https://news.test/${i}`, s: 'news.test', p: Date.now() - i * 600000 }))] } });
              document.querySelector('#place-card .pl-refresh').click(); }"""); pg.wait_for_timeout(1500)
            t2 = pg.locator('#place-card').inner_text()
            chk('관리자 매매기준율 우선: 100 IDR = 7.15 KRW + 출처 문구', '7.15 KRW' in t2 and '매매기준율' in t2, t2[t2.find('환율'):][:90].replace('\n', ' | '))
            chk('네이버 뉴스 10건 + 탭 기본 한국어', pg.locator('#place-card .pl-news-list li').count() == 10 and '무관한 기사' not in t2 and '네이버 뉴스' in t2 and pg.evaluate("document.querySelector('#place-card .pl-tab.on')?.textContent") == '한국어 뉴스')
            chk('발행일 우측 표시 + 최신순', pg.evaluate("(()=>{const r=[...document.querySelectorAll('#place-card .pl-news-row')];if(r.length!==10)return false;const ts=r.map(x=>x.querySelector('time')?.dateTime||'');if(ts.some(x=>!x))return false;for(let i=1;i<ts.length;i++)if(ts[i]>ts[i-1])return false;const a=r[0].querySelector('a').getBoundingClientRect(),t=r[0].querySelector('time').getBoundingClientRect();return t.left>=a.right-1;})()"))
            chk('네이버 제목 텍스트로만(태그 미해석)', pg.evaluate("!document.querySelector('#place-card .pl-news-list b')"))
            pg.evaluate("document.querySelectorAll('#place-card .pl-tab')[0].click()"); pg.wait_for_timeout(800)
            chk('현지 언론 탭으로 전환(GDELT)', 'Berita' in pg.locator('#place-card').inner_text())
        chk(f'{name}: 뉴스 제목은 텍스트로만(태그 미해석)', pg.evaluate("!document.querySelector('#place-card .pl-news-list b')"))
        chk(f'{name}: 뉴스 링크 noopener', pg.evaluate("[...document.querySelectorAll('#place-card .pl-news-list a')].every(a=>/noopener/.test(a.rel)&&a.target==='_blank')"))
        sent = [u for u in reqs if 'open-meteo' in u or 'bigdatacloud' in u]
        chk(f'{name}: 외부로 나간 좌표는 소수 둘째 자리', sent and all(('latitude=-6.21' in u) for u in sent) and not any('208' in u for u in sent), str(sent[:1]))
        m = pg.evaluate("""() => { const q = s => document.querySelector(s)?.getBoundingClientRect(); const g = document.querySelector('.dash-grid'); const kids = [...g.children].filter(e => e.offsetParent).map(e => e.getBoundingClientRect()); const tr = [...document.querySelector('.dash-trio').children].map(e => e.getBoundingClientRect()); const tl = [...document.querySelectorAll('.dash-tile')].filter(e => e.offsetParent).map(e => Math.round(e.getBoundingClientRect().top)); return { gridH: kids.map(k => Math.round(k.height)), gridTop: kids.map(k => Math.round(k.top)), trioH: tr.map(k => Math.round(k.height)), trioTop: tr.map(k => Math.round(k.top)), tileRows: [...new Set(tl)].length, ov: document.documentElement.scrollWidth - innerWidth }; }""")
        if name == 'desktop':
            chk('데스크톱: 추천/내 위치 같은 높이(좌우 균형)', len(m['gridH']) < 2 or len(set(m['gridH'])) == 1, str(m['gridH']))
            chk('데스크톱: 하단 3카드 높이 동일·같은 줄', len(set(m['trioH'])) == 1 and len(set(m['trioTop'])) == 1, f"{m['trioH']} {m['trioTop']}")
            chk('데스크톱: KPI 타일 한 줄', m['tileRows'] == 1, str(m['tileRows']))
        if name == 'tablet': chk('태블릿: KPI 타일 한 줄', m['tileRows'] == 1, str(m['tileRows']))
        chk(f'{name}: 가로 넘침 없음', m['ov'] <= 0, str(m['ov']))
        chk(f'{name}: 페이지 오류 없음', not errs, str(errs[:2]))
        pg.screenshot(path=f'/tmp/dash_{name}.png', full_page=True); ctx.close()
    # 뉴스만 실패해도 날씨·환율은 표시
    ctx = b.new_context(locale='ko-KR', timezone_id='Asia/Seoul', viewport={'width': 1280, 'height': 900}, permissions=['geolocation'], geolocation={'latitude': 37.5665, 'longitude': 126.978}); mock(ctx, news_ok=False)
    pg = ctx.new_page(); enter(pg, 'http://localhost:5173/?member=1&demo=60')
    t = pg.locator('#place-card').inner_text()
    chk('뉴스 실패해도 날씨·환율 유지 + 안내 문구', '31°' in t and 'IDR' in t and ('준비되지 않았어요' in t or '불러오지 못했어요' in t), t.replace('\n', ' | ')[:140])
    ctx.close()
    # 위치 꺼짐: 외부 요청 없음
    ctx = b.new_context(locale='ko-KR', timezone_id='Asia/Seoul', viewport={'width': 1280, 'height': 900}, permissions=[]); mock(ctx); pg = ctx.new_page(); reqs = []; pg.on('request', lambda r: reqs.append(r.url))
    enter(pg, 'http://localhost:5173/?member=1&demo=60')
    chk('위치 꺼짐: 안내만 표시하고 외부 요청 없음', not any(k in u for u in reqs for k in ('open-meteo', 'bigdatacloud', 'er-api', 'gdelt')), str([u for u in reqs if 'meteo' in u][:1]))
    # iOS(코어 수 4 로 보고) 는 lite 로 오판하지 않는다 / 안드로이드 4코어는 그대로 lite
    for ua, want in [('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1', False), ('Mozilla/5.0 (Linux; Android 13; Pixel) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36', True)]:
        c2 = b.new_context(user_agent=ua, viewport={'width': 390, 'height': 844}); c2.add_init_script("Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>4})")
        g = c2.new_page(); g.goto('http://localhost:5173/?member=1&demo=60'); g.wait_for_timeout(800)
        chk(('iOS' if 'iPhone' in ua else 'Android 4코어') + f": lite {'아님' if not want else '적용'}", g.evaluate("document.documentElement.classList.contains('lite')") == want); c2.close()
    b.close()
sys.exit(0 if ok else 1)
