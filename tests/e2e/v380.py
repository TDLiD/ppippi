import sys
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:5173/?demo=1&member=1'
fails = []
def check(n, ok, d=''):
    print(('PASS ' if ok else 'FAIL ') + n, d if not ok else '')
    if not ok: fails.append(n)
with sync_playwright() as p:
    b = p.chromium.launch()
    for lang, kw in [('ko', '70'), ('en', "70s")]:
        c = b.new_context(viewport={'width': 1440, 'height': 900}, locale=lang); pg = c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BASE + '?member=1#/welcome'); pg.wait_for_selector('.globe-canvas'); pg.click(f'.lang-switch button[data-lang={lang}]'); pg.wait_for_timeout(500)
        h = pg.inner_text('.page.welcome h1'); eras = pg.locator('.eras li').count(); neon = pg.locator('.neon').count(); props = pg.locator('.pcard').count()
        check(f'{lang}: 70·80 문구/연대 칩/네온/소품', kw in pg.inner_text('.page.welcome') and eras == 3 and neon == 1 and props == 8, f'{h} {eras} {neon} {props}')
        a = pg.evaluate("() => { const c=document.querySelector('.globe-canvas'); const g=c.getContext('2d'); return [...g.getImageData(0,0,c.width,c.height).data].filter((v,i)=>i%4==3&&v>0).length; }")
        pg.wait_for_timeout(700)
        s1 = pg.evaluate("() => document.querySelector('.globe-canvas').toDataURL().length"); pg.wait_for_timeout(500)
        s2 = pg.evaluate("() => document.querySelector('.globe-canvas').toDataURL()")
        check(f'{lang}: 지구본 그려짐/오류 없음', a > 1000 and not errs, f'{a} {errs}')
        c.close()
    c = b.new_context(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce'); pg = c.new_page(); pg.goto(BASE + '?member=1#/welcome'); pg.wait_for_selector('.globe-canvas'); pg.wait_for_timeout(400)
    d1 = pg.evaluate("() => document.querySelector('.globe-canvas').toDataURL()"); pg.wait_for_timeout(800); d2 = pg.evaluate("() => document.querySelector('.globe-canvas').toDataURL()")
    check('모션 줄이기: 지구본 정지', d1 == d2)
    b.close()
print('FAILED', fails) if fails else print('ALL PASS'); sys.exit(1 if fails else 0)
