"""v5.6.10: 푸터 — 로고(왼쪽), 소개 문장 PC 한 줄, 오른쪽 WhatsApp 아이콘 + QR(wa.me 링크), 가로 넘침 없음, 관리자 푸터"""
import sys
from playwright.sync_api import sync_playwright
fails = []
def chk(n, ok, d=''):
    print(('PASS ' if ok else 'FAIL ') + n, d if not ok else ''); (None if ok else fails.append(n))
SHOT = sys.argv[1] if len(sys.argv) > 1 else ''
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name, w, h, one_line in [('PC', 1366, 800, True), ('태블릿', 820, 1100, False), ('모바일', 390, 800, False), ('초소형', 320, 640, False)]:
        ctx = b.new_context(locale='ko-KR', timezone_id='Asia/Seoul', viewport={'width': w, 'height': h}); p = ctx.new_page()
        p.goto('http://localhost:5173/?member=1&demo=5'); p.wait_for_selector('#agree')
        f = p.locator('#view .site-footer'); f.scroll_into_view_if_needed()
        chk(f'{name}: 푸터 표시', f.is_visible())
        chk(f'{name}: 로고가 회사 이름 왼쪽', p.evaluate("(()=>{const l=document.querySelector('.sf-logo').getBoundingClientRect(),n=document.querySelector('.sf-name').getBoundingClientRect();return l.right<=n.left+1&&Math.abs((l.top+l.bottom)/2-(n.top+n.bottom)/2)<14})()"))
        chk(f'{name}: 로고 이미지 로드됨', p.evaluate("document.querySelector('.sf-logo').naturalWidth>0"))
        a = p.locator('.sf-wa'); chk(f'{name}: WhatsApp 링크 wa.me/821077140910', a.get_attribute('href') == 'https://wa.me/821077140910' and a.get_attribute('target') == '_blank' and 'noopener' in (a.get_attribute('rel') or ''))
        chk(f'{name}: 아이콘·QR 로드됨', p.evaluate("[...document.querySelectorAll('.sf-contact img')].every(i=>i.complete&&i.naturalWidth>0)"))
        chk(f'{name}: 아이콘·QR 오른쪽(소개 글보다 오른쪽)' if w >= 720 else f'{name}: 아이콘·QR 아래 가운데', p.evaluate(f"(()=>{{const c=document.querySelector('.sf-contact').getBoundingClientRect(),m=document.querySelector('.sf-main').getBoundingClientRect();return {'c.left>=m.right-1' if w>=720 else 'c.top>=m.bottom-1'}}})()"))
        lines = p.evaluate("(()=>{const e=document.querySelector('.sf-about');return Math.round(e.getBoundingClientRect().height/parseFloat(getComputedStyle(e).lineHeight))})()")
        if one_line: chk(f'{name}: 소개 문장 한 줄', lines == 1, f'{lines}줄')
        else: print(f'INFO {name}: 소개 문장 {lines}줄(좁은 화면은 줄바꿈)')
        chk(f'{name}: 가로 넘침 없음', p.evaluate("document.documentElement.scrollWidth<=innerWidth+1&&document.querySelector('#view').scrollWidth<=document.querySelector('#view').clientWidth+1"))
        if SHOT and name in ('PC', '모바일'): f.screenshot(path=f'{SHOT}/footer-{name}.png')
        if name == 'PC':  # QR 이 실제로 wa.me 번호를 담는지: 렌더링된 QR 을 캡처해 디코드
            p.locator('.sf-qr').screenshot(path='/tmp/qr-shot.png')
        ctx.close()
    # 관리자 로그인 화면 푸터
    ctx = b.new_context(locale='ko-KR', timezone_id='Asia/Seoul', viewport={'width': 1280, 'height': 800}); pg = ctx.new_page()
    pg.goto('http://localhost:5173/index.html?demo#/admin-login'); pg.wait_for_selector('.ax-login-card')
    chk('admin: 푸터에 로고·WhatsApp·QR', pg.locator('.ax-login .sf-logo').count() == 1 and pg.locator('.ax-login .sf-wa').count() == 1 and pg.locator('.ax-login .sf-qr').count() == 1)
    ctx.close()
    # 영어: 문구
    ctx = b.new_context(locale='en-US', timezone_id='America/New_York', viewport={'width': 1366, 'height': 800}); pe = ctx.new_page()
    pe.goto('http://localhost:5173/?member=1&demo=5'); pe.wait_for_selector('#agree')
    chk('en: aria-label 영어', 'WhatsApp' in (pe.locator('.sf-wa').get_attribute('aria-label') or '') and 'Chat' in pe.locator('.sf-wa').get_attribute('aria-label'))
    ctx.close(); b.close()
import cv2
v, _, _ = cv2.QRCodeDetector().detectAndDecode(cv2.resize(cv2.imread('/tmp/qr-shot.png'), None, fx=4, fy=4, interpolation=cv2.INTER_NEAREST))
chk('화면에 렌더된 QR 디코드 = https://wa.me/821077140910', v == 'https://wa.me/821077140910', repr(v))
print('FAILS', fails); raise SystemExit(1 if fails else 0)
