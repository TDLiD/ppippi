"""v5.8.2: 현지 뉴스 — 서버(네이버) 캐시가 3시간 넘게 오래되면 어제 뉴스를 보여주지 않고 실시간 검색으로 대체"""
import sys, json, time
from playwright.sync_api import sync_playwright
fails = []
def chk(n, ok, d=''):
    print(('PASS ' if ok else 'FAIL ') + n, d if not ok else ''); (None if ok else fails.append(n))
NOW = int(time.time() * 1000)
def cache(age_h, item_h=None): return {'v': 3, 't': NOW - int(age_h * 3600e3), 'list': [{'t': f'인도네시아 {age_h}시간 전 캐시 기사', 'u': 'https://e.com/c', 's': 'e.com', 'p': NOW - int((age_h if item_h is None else item_h) * 3600e3)}]}
def run(b, age_h, gdelt_ok, item_h=None):
    ctx = b.new_context(locale='ko-KR', timezone_id='Asia/Seoul', viewport={'width': 1366, 'height': 900}, permissions=['geolocation'], geolocation={'latitude': -6.2088, 'longitude': 106.8456}); p = ctx.new_page()
    p.route('**/reverse-geocode-client*', lambda r: r.fulfill(json={'city': 'Jakarta', 'countryCode': 'ID'}))
    p.route('**/api.gdeltproject.org/**', (lambda r: r.fulfill(json={'articles': [{'title': '인도네시아 실시간 검색 기사', 'url': 'https://live.com/1', 'domain': 'live.com', 'seendate': '20261210T030000Z'}]})) if gdelt_ok else (lambda r: r.abort()))
    p.route('**/open-meteo.com/**', lambda r: r.abort()); p.route('**/open.er-api.com/**', lambda r: r.abort())
    p.goto('http://localhost:5173/?member=1&demo=3'); p.wait_for_selector('#agree'); p.check('#agree'); p.click('text=게스트로 시작하기'); p.wait_for_selector('#pf-name'); p.fill('#pf-name', 'T'); p.click('[data-gd=m]'); p.fill('#pf-bio', 'a'); p.click(".chip:has-text('카페')"); p.click("button[type=submit]:has-text('시작하기')")
    p.wait_for_selector('.page-dash .dash-hero')
    p.evaluate("(c) => { window.__ppippi.actions.placeData = async () => ({ news: c, fx: null }); }", cache(age_h, item_h))
    p.evaluate("location.hash='#/map'"); p.wait_for_timeout(300); p.evaluate("location.hash='#/dashboard'"); p.wait_for_timeout(3500)
    txt = p.inner_text('.page-dash'); ctx.close(); return txt
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    t1 = run(b, 0.2, True)
    chk('신선한 캐시(12분 전)는 그대로 사용', '캐시 기사' in t1 and '실시간 검색' not in t1, t1[-300:])
    t2 = run(b, 17, True)
    chk('오래된 캐시(17시간 전)는 쓰지 않고 실시간 검색 결과를 보여준다', '실시간 검색 기사' in t2 and '17시간 전 캐시 기사' not in t2, t2[-300:])
    chk('실시간 대체임을 안내', '실시간 검색' in t2, t2[-300:])
    t3 = run(b, 17, False)
    chk('실시간 검색도 실패하면 오래된 캐시를 "언제 것인지" 밝히고 보여준다', '캐시 기사' in t3 and '오래된 목록' in t3, t3[-300:])
    t4 = run(b, 0.2, True, item_h=20)
    chk('저장은 방금인데 기사가 20시간 전뿐이면 실시간 검색으로 대체', '실시간 검색 기사' in t4, t4[-300:])
    b.close()
print('FAILS:', fails); sys.exit(1 if fails else 0)
