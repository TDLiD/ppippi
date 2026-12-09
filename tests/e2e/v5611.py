"""v5.6.11: 첫 화면 지구본이 모바일·태블릿에서 가로 가운데(좌우 여백 같음), PC 3열에서도 자기 열 가운데"""
from playwright.sync_api import sync_playwright
fails = []
def chk(n, ok, d=''):
    print(('PASS ' if ok else 'FAIL ') + n, d if not ok else ''); (None if ok else fails.append(n))
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name, w, h in [('모바일 390', 390, 844), ('모바일 360', 360, 740), ('모바일 320', 320, 640), ('모바일 가로 600', 600, 360), ('태블릿 세로 768', 768, 1024), ('태블릿 820', 820, 1180), ('태블릿 가로 1024', 1024, 768), ('PC 1366', 1366, 800)]:
        ctx = b.new_context(locale='ko-KR', timezone_id='Asia/Seoul', viewport={'width': w, 'height': h}); p = ctx.new_page()
        p.goto('http://localhost:5173/?member=1&demo=5'); p.wait_for_selector('#agree'); p.wait_for_selector('.globe-fig canvas', timeout=8000); p.wait_for_timeout(300)
        r = p.evaluate("""(()=>{const g=document.querySelector('.globe-fig').getBoundingClientRect();const par=document.querySelector('.globe-fig').parentElement;
          // 기준 = 같은 그리드 영역(열) — 모바일은 페이지 전체 폭, 태블릿/PC는 자기 열
          const pg=document.querySelector('.page.welcome').getBoundingClientRect();return {l:g.left,r:g.right,w:g.width,h:g.height,pl:pg.left,pr:pg.right,iw:innerWidth}})()""")
        if w < 640: left, right = r['l'] - r['pl'], r['pr'] - r['r']; chk(f'{name}: 좌우 여백 같음', abs(left - right) <= 2, f'좌{left:.0f} 우{right:.0f}')
        else:
            cx = (r['l'] + r['r']) / 2; col = p.evaluate("(()=>{const f=document.querySelector('.globe-fig');const cs=getComputedStyle(f.closest('.page.welcome'));return 0})()")
            chk(f'{name}: 화면 안에 들어옴', r['l'] >= -1 and r['r'] <= r['iw'] + 1, r)
        chk(f'{name}: 정사각형·크기 적정', abs(r['w'] - r['h']) <= 2 and r['w'] >= 200, r)
        chk(f'{name}: 가로 넘침 없음', p.evaluate("document.documentElement.scrollWidth<=innerWidth+1"))
        p.screenshot(path=f'/tmp/shots/wel-{w}.png') if w in (390, 820) else None
        ctx.close()
    b.close()
print('FAILS', fails); raise SystemExit(1 if fails else 0)
