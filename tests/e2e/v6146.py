"""v6.14.6: 화면 조각을 못 받을 때 자동 새로고침 1회 → 실패 안내(새로고침 단추), 맑은 날 해 크기 축소."""
import os, sys
from playwright.sync_api import sync_playwright
URL = os.environ.get('PPIPPI_URL', 'http://localhost:5173/')
fails = []
def check(n, ok, extra=''):
    print(('PASS' if ok else 'FAIL'), n, extra)
    if not ok: fails.append(n)
with sync_playwright() as pw:
    b = pw.chromium.launch()
    ctx = b.new_context(service_workers='block', viewport={'width': 390, 'height': 844}, locale='ko-KR', timezone_id='Asia/Seoul', geolocation={'latitude': -6.2, 'longitude': 106.8}, permissions=['geolocation'])
    ctx.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false})")
    p = ctx.new_page(); errs = []; p.on('pageerror', lambda e: errs.append(str(e)))
    docs = []; p.on('request', lambda r: docs.append(r.url) if r.resource_type == 'document' else None)
    # 채팅 화면 조각을 항상 404 로
    p.route(lambda u: ('/chat.js' in u) or ('/chat-' in u and '/js/c/' in u), lambda r: r.fulfill(status=404, body='nope'))
    p.goto(URL + '?demo=1&member=1'); p.wait_for_selector('#agree'); p.check('#agree')
    p.click('text=게스트로 시작하기'); p.wait_for_selector('#pf-name'); p.fill('#pf-name', '테스터'); p.click('[data-gd=m]')
    p.click('form button[type=submit]'); p.wait_for_selector('#tabbar', state='visible'); p.wait_for_timeout(1500)
    docs.clear()
    p.evaluate("location.hash='#/chat/abc'"); p.wait_for_timeout(4500)
    n_docs = len(docs)
    check('첫 실패 때 자동으로 한 번 새로 고침', n_docs >= 1, f'documents={n_docs}')
    check('두 번째 실패는 안내 화면(새로고침 단추)', p.locator('#router-reload').count() == 1)
    p.wait_for_timeout(2500)
    check('1분 안에 무한 새로 고침하지 않음', len(docs) == n_docs, f'{len(docs)} vs {n_docs}')
    ctx.close()
    # 해 크기
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='ko-KR', timezone_id='Asia/Seoul')
    p = ctx.new_page()
    p.goto(URL + '?demo=1&member=1&wx=sun&tod=day#/dashboard'); p.wait_for_timeout(1500)
    p.evaluate("document.body.insertAdjacentHTML('beforeend','<div id=t style=\"position:fixed;inset:0\"></div>')")
    r = p.evaluate("""(async()=>{const m=await import('./src/js/ui/weather-fx.js').catch(()=>null);const host=document.getElementById('t');const L=m.buildLayer('sun',{});host.append(L);const s=L.querySelector('.wx-sun'),r=L.querySelector('.wx-rays');
      const a=s.getBoundingClientRect(),c=r.getBoundingClientRect();return {sun:Math.round(a.width),rays:Math.round(c.width)}})()""") if 'localhost:5173' in URL else None
    if r:
        check('해 지름 ≤ 60px', r['sun'] <= 60, str(r)); check('광선 포함 ≤ 100px', r['rays'] <= 100, str(r))
    ctx.close(); b.close()
print('FAILS', fails); sys.exit(1 if fails else 0)
