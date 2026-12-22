import sys
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:5173/?demo=1&member=1'; fails = []
def check(n, ok, d=''):
    print(('PASS ' if ok else 'FAIL ') + n, d if not ok else '')
    if not ok: fails.append(n)
with sync_playwright() as p:
    b = p.chromium.launch()
    for lang in ['ko', 'en']:
      for vp in [{'width': 1366, 'height': 768}, {'width': 390, 'height': 844}]:
        c = b.new_context(viewport=vp, locale=lang, geolocation={'latitude': -6.2, 'longitude': 106.8}, permissions=['geolocation']); c.route(lambda u: any(x in u for x in ('unpkg.com', 'openstreetmap.org', 'gstatic.com')), lambda r: r.abort())
        pg = c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BASE + "?member=1"); pg.wait_for_selector('#agree'); pg.click(f'.lang-switch button[data-lang={lang}]'); pg.check('#agree'); pg.click('.btn-outline, text=Start as guest, text=게스트로 시작하기') if False else None
        pg.click('text=게스트로 시작하기' if lang == 'ko' else 'text=Start as guest'); pg.wait_for_selector('#pf-name'); pg.fill('#pf-name', 'Tab'); pg.click('[data-gd=m]'); pg.click('form button[type=submit]')
        pg.wait_for_selector('#tabbar a[data-tab=nearby]', state='attached'); pg.wait_for_timeout(600)
        bad = []
        for tab in ['nearby', 'friends', 'inbox']:  # v6.20.0: 내 정보는 '나의 명함'+탭 고정 막대(.prof-dock)로 대체
            pg.evaluate(f"location.hash='#/{tab}'"); pg.wait_for_timeout(700)
            r = pg.evaluate("() => { const e=document.querySelector('.page-hero'); const v=document.querySelector('.view'); if(!e) return null; const b=e.getBoundingClientRect(); return {t:e.querySelector('.ph-title').textContent.length, art:!!e.querySelector('svg'), w:b.width, ov:v.scrollWidth-v.clientWidth, in:b.right<=innerWidth+1}; }")
            if not r or r['t'] < 2 or not r['art'] or r['ov'] > 1 or not r['in']: bad.append((tab, r))
        check(f'{lang} {vp["width"]}px: 3개 탭 히어로 + 가로 넘침 없음', not bad, str(bad))
        pg.evaluate("location.hash='#/profile'"); pg.wait_for_timeout(900)
        check(f'{lang} {vp["width"]}px: 내 정보 고정 막대', pg.locator('.prof-dock').count() == 1 and pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"))
        pg.evaluate("location.hash='#/map'"); pg.wait_for_timeout(900)
        check(f'{lang} {vp["width"]}px: 지도 배지', pg.locator('.map-titlechip').count() == 1)
        check(f'{lang} {vp["width"]}px: 오류 없음', not errs, str(errs[:2])); c.close()
    c = b.new_context(viewport={'width': 1200, 'height': 800}, reduced_motion='reduce', locale='ko-KR', timezone_id='Asia/Seoul', permissions=['geolocation'], geolocation={'latitude': -6.2, 'longitude': 106.8}); pg = c.new_page()
    pg.goto(BASE + "?member=1"); pg.wait_for_selector('#agree'); pg.check('#agree'); pg.click('text=게스트로 시작하기'); pg.wait_for_selector('#pf-name'); pg.fill('#pf-name', 'R'); pg.click('[data-gd=m]'); pg.click('form button[type=submit]'); pg.wait_for_selector('#tabbar a[data-tab=nearby]', state='attached'); pg.evaluate("location.hash='#/nearby'"); pg.wait_for_selector('.page-hero')
    check('모션 줄이기: 히어로 애니메이션 없음', pg.evaluate("() => getComputedStyle(document.querySelector('.ph-shine')).animationName") == 'none')
    b.close()
print('FAILED', fails) if fails else print('ALL PASS'); sys.exit(1 if fails else 0)
