"""v5.6.12: 인도네시아어 화면 언어 — 브라우저 언어 id-ID 로 시작하면 인도네시아어, ID 버튼, 한글 잔존 점검"""
import re
from playwright.sync_api import sync_playwright
fails = []
def chk(n, ok, d=''):
    print(('PASS ' if ok else 'FAIL ') + n, d if not ok else ''); (None if ok else fails.append(n))
HAN = re.compile(r'[가-힣]')
# 데모 사용자 데이터(이름·소개·모임 제목)와 언어 이름(한국어)은 한글이어도 정상이다. UI 문구가 번역되지 않고 한국어 사전 값 그대로 보이는지를 검사한다.
LEFT = """async()=>{const {ko}=await import('/src/js/i18n/ko.js');const vals=Object.values(ko).filter(v=>/[가-힣]/.test(v)&&v.length>=3&&v!=='한국어'&&!v.includes('{'));
const w=document.createTreeWalker(document.querySelector('#view'),NodeFilter.SHOW_TEXT);const o=new Set();while(w.nextNode()){const t=w.currentNode.textContent.trim();if(t&&/[가-힣]/.test(t)&&vals.includes(t))o.add(t.slice(0,40))}return [...o]}"""
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name, vp in [('mobile360', {'width': 360, 'height': 740}), ('desktop', {'width': 1280, 'height': 860})]:
        ctx = b.new_context(locale='id-ID', timezone_id='Asia/Jakarta', viewport=vp, permissions=['geolocation'], geolocation={'latitude': -6.2088, 'longitude': 106.8456}); p = ctx.new_page(); errs = []
        p.on('pageerror', lambda e: errs.append(str(e)))
        p.goto('http://localhost:5173/?member=1&demo=60'); p.wait_for_selector('#agree')
        chk(f'{name}: html lang=id', p.evaluate('document.documentElement.lang') == 'id')
        chk(f'{name}: ID 버튼 눌림', p.get_attribute('#lang-switch button[data-lang=id]', 'aria-pressed') == 'true')
        chk(f'{name}: 시작 화면 인도네시아어', 'Mulai sebagai tamu' in p.inner_text('#view'), p.inner_text('#view')[:120])
        chk(f'{name}: 시작 화면 한글 없음(삐삐 제외)', not HAN.search(p.inner_text('#view').replace('삐삐', '')), HAN.findall(p.inner_text('#view'))[:5])
        chk(f'{name}: 가로 넘침 없음(시작)', p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'))
        p.check('#agree'); p.click('text=Mulai sebagai tamu'); p.wait_for_selector('#pf-name'); p.fill('#pf-name', 'Tester'); p.click('[data-gd=m]'); p.fill('#pf-bio', 'Halo'); p.click(".chip:has-text('Kafe')"); p.click("button:has-text('Mulai')")
        p.wait_for_selector('.page-dash .dash-hero', timeout=8000); p.wait_for_timeout(1500)
        chk(f'{name}: 대시보드 인사말 인도네시아어', re.search(r'Selamat|Belum tidur', p.inner_text('.dh-title')) is not None, p.inner_text('.dh-title'))
        chk(f'{name}: 탭 이름', 'Dasbor' in p.inner_text('#tabbar'), p.inner_text('#tabbar'))
        left = p.evaluate(LEFT); chk(f'{name}: 대시보드 번역 누락(한국어 UI 문구) 없음', not left, left[:5])
        chk(f'{name}: 가로 넘침 없음(대시보드)', p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'))
        for path in ['#/nearby', '#/friends', '#/inbox', '#/profile', '#/events', '#/safety', '#/reputation']:
            p.evaluate(f"location.hash='{path}'"); p.wait_for_timeout(900)
            left = p.evaluate(LEFT); chk(f'{name}: {path} 번역 누락 없음', not left, left[:5])
        p.evaluate("location.hash='#/profile'"); p.wait_for_timeout(700)
        chk(f'{name}: 언어 선택 = id', p.evaluate("document.querySelector('#lang-select').value") == 'id')
        if name == 'desktop':
            p.click('#lang-switch button[data-lang=ko]'); p.wait_for_timeout(1500)
            chk('desktop: ID→KO 전환', p.evaluate('document.documentElement.lang') == 'ko')
            p.click('#lang-switch button[data-lang=id]'); p.wait_for_timeout(1500)
            chk('desktop: KO→ID 전환', p.evaluate('document.documentElement.lang') == 'id')
        chk(f'{name}: JS 오류 없음', not errs, errs[:2]); ctx.close()
    b.close()
print('FAILS', fails); raise SystemExit(1 if fails else 0)
