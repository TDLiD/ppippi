import sys
from playwright.sync_api import sync_playwright
BASE='http://localhost:5173/?demo=1&member=1'; fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
with sync_playwright() as p:
    b=p.chromium.launch(); c=b.new_context(viewport={'width':1366,'height':900},locale='ko-KR', timezone_id='Asia/Seoul'); pg=c.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(BASE + "?member=1"); pg.wait_for_selector('#agree'); pg.check('#agree'); pg.click('text=게스트로 시작하기'); pg.wait_for_selector('#pf-name'); pg.wait_for_timeout(600)
    r=pg.evaluate("""async()=>{const m=await import('/src/js/ui/portraits.js'); return {m:m.PORTRAIT_CODES.m.length,f:m.PORTRAIT_CODES.f.length,svg:typeof m.portraitSvg}}""")
    check('인물 코드 56종, 일러스트(SVG) 생성 함수 없음', r['m']==27 and r['f']==29 and r['svg']=='undefined', str(r))
    check('갤러리 타일 현재 성별 탭만 표시', pg.locator('.av-pick:visible').count() in (27,29), str(pg.locator('.av-pick:visible').count()))
    pg.locator('.av-pick:visible').nth(4).click(); pg.wait_for_timeout(300)
    check('타일 선택 반영', pg.locator('.av-pick[aria-checked=true]').count()==1)
    sz=pg.evaluate("()=>{const e=[...document.querySelectorAll('.av-pick')].find(x=>x.offsetParent).getBoundingClientRect();return [e.width,e.height]}")
    check('타일 크기 66~76px', sz[0] in (66,76) and sz[0]==sz[1], str(sz))
    srcs=pg.evaluate("()=>[...document.querySelectorAll('.av-pick:not([hidden]) img')].slice(0,6).map(i=>i.currentSrc||i.src)")
    check('타일 이미지가 assets/avatars 사진', all('assets/avatars/' in s for s in srcs), str(srcs[:2]))
    pg.screenshot(path='/tmp/picker.png'); check('오류 없음', not errs, str(errs[:2]))
    b.close()
print('FAILED',fails) if fails else print('ALL PASS'); sys.exit(1 if fails else 0)
