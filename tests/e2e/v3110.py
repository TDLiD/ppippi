import sys, base64
from playwright.sync_api import sync_playwright
BASE='http://localhost:5173/?demo=1&member=1'; fails=[]
PNG=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==')
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
with sync_playwright() as p:
    b=p.chromium.launch(); c=b.new_context(viewport={'width':1366,'height':900},locale='ko-KR', timezone_id='Asia/Seoul')
    c.route('**/assets/avatars/*.webp', lambda r: r.fulfill(status=404, body=''))  # 나중에 등록한 라우트가 우선
    c.route('**/assets/avatars/*.jpg', lambda r: r.fulfill(status=404, body=''))
    c.route('**/assets/avatars/m01.webp', lambda r: r.fulfill(status=200, content_type='image/png', body=PNG))
    c.route('**/assets/avatars/m02.png', lambda r: r.fulfill(status=200, content_type='image/png', body=PNG))
    pg=c.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(BASE + "?member=1"); pg.wait_for_selector('#agree'); pg.check('#agree'); pg.click('text=게스트로 시작하기'); pg.wait_for_selector('#pf-name'); pg.wait_for_timeout(1500)
    pg.click('.av-list [role=tab]:has-text("남성"), .av-list .seg:has-text("남성")'); pg.wait_for_timeout(1500)
    r=pg.evaluate("()=>['m01','m02','m03'].map(c=>{const i=document.querySelector('.av-pick[data-code='+c+'] img');return i.currentSrc||i.src})")
    check('m01: webp 가 있으면 그 이미지를 사용', r[0].endswith('assets/avatars/m01.webp'), str([x[:60] for x in r]))
    check('m02: webp/jpg 가 없으면 png 사용', r[1].endswith('assets/avatars/m02.png'), str([x[:60] for x in r]))
    check('m03: 파일이 없으면 기본 아바타로 대체', r[2].startswith('data:image/svg+xml'), r[2][:60])
    check('오류 없음', not errs, str(errs[:2])); b.close()
print('FAILED',fails) if fails else print('ALL PASS'); sys.exit(1 if fails else 0)
