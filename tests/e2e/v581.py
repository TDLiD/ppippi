"""v5.8.1: 푸터는 내용이 짧아도 항상 스크롤 영역의 맨 아래(PC·태블릿·모바일, 여러 화면)"""
import sys
from playwright.sync_api import sync_playwright
fails = []
def chk(n, ok, d=''):
    print(('PASS ' if ok else 'FAIL ') + n, d if not ok else ''); (None if ok else fails.append(n))
JS = """()=>{const v=document.querySelector('#view');v.scrollTop=v.scrollHeight;const f=v.querySelector(':scope > .site-footer');if(!f)return null;const vr=v.getBoundingClientRect(),fr=f.getBoundingClientRect();
 return {gap:Math.round(vr.bottom-fr.bottom),atEnd:Math.abs((v.scrollTop+v.clientHeight)-v.scrollHeight)<2||v.scrollHeight<=v.clientHeight+1,h:document.documentElement.scrollWidth>innerWidth+1}}"""
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name, vp in [('PC', {'width': 1366, 'height': 800}), ('PC-wide', {'width': 1800, 'height': 1000}), ('태블릿', {'width': 820, 'height': 1000}), ('모바일', {'width': 390, 'height': 800})]:
        ctx = b.new_context(locale='ko-KR', timezone_id='Asia/Seoul', viewport=vp, permissions=['geolocation'], geolocation={'latitude': -6.2088, 'longitude': 106.8456}); p = ctx.new_page()
        p.goto('http://localhost:5173/?member=1&demo=3'); p.wait_for_selector('#agree')
        m = p.evaluate(JS); chk(f'{name} 첫 화면(환영) 푸터가 맨 아래', m is not None and m['gap'] <= 1, m)
        p.check('#agree'); p.click('text=게스트로 시작하기'); p.wait_for_selector('#pf-name'); p.fill('#pf-name', 'T'); p.click('[data-gd=m]'); p.fill('#pf-bio', 'a'); p.click(".chip:has-text('카페')"); p.click("button[type=submit]:has-text('시작하기')")
        p.wait_for_selector('.page-dash .dash-hero')
        for r in ['inbox', 'friends', 'events', 'safety', 'privacy', 'terms', 'reputation', 'dashboard']:
            p.evaluate(f"location.hash='#/{r}'"); p.wait_for_timeout(700)
            m = p.evaluate(JS)
            chk(f'{name} #{r}: 푸터가 스크롤 영역 맨 아래(짧으면 바닥에 붙음)·가로 넘침 없음', m is not None and 0 <= m['gap'] <= 1 and not m['h'], m)  # 맨 아래까지 스크롤하면 푸터 바닥 = 영역 바닥(그 밑에 빈 칸 없음)
        # 내용이 짧은 화면은 푸터가 영역 바닥에 정확히 붙는다
        p.evaluate("location.hash='#/inbox'"); p.wait_for_timeout(600); m = p.evaluate(JS)
        chk(f'{name} 짧은 화면(받은 인사 없음): 푸터 하단 여백 0', m['gap'] <= 1, m)
        ctx.close()
    b.close()
print('FAILS:', fails); sys.exit(1 if fails else 0)
