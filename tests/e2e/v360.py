# v3.17.0 — 랜딩 3D 지구본: 두 이미지 사이 배치, 캔버스가 실제로 그려지는지, 드래그로 회전하는지, 언어별 문구, 정리(unmount)
import sys
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:5173/?demo=1&member=1'
fails = []
def check(name, ok, info=''):
    print(('PASS ' if ok else 'FAIL ') + name, info)
    if not ok: fails.append(name)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1280, 'height': 900})
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE + '?member=1#/welcome'); pg.wait_for_selector('.globe-fig canvas', timeout=8000); pg.wait_for_timeout(800)
    order = pg.evaluate("""() => { const w=document.querySelector('.page.welcome'); const kids=[...w.children].map(e=>e.className.split(' ')[0]); return kids; }""")
    check('DOM 순서: 열A → 로그인 → 열B → 홍보 갤러리', order[:4] == ['wl', 'panel', 'wl', 'promo'], str(order))
    pos = pg.evaluate("""() => { const y=(s)=>document.querySelector(s).getBoundingClientRect().top; return [0, y('.globe-fig'), y('.promo')]; }""")
    check('화면 위치: 지구본 < 홍보 갤러리(PC 시안에선 갤러리를 숨기므로 그때는 통과)', pos[1] < pos[2] or pg.evaluate("getComputedStyle(document.querySelector('.promo')).display==='none'"), str(pos))
    # 캔버스에 픽셀이 그려졌는가(투명 아님) + 핀 색(분홍) 존재
    pg.evaluate("() => document.querySelector('.globe-fig')._globe._seek(0.3)")  # v4.0.0: 연출 시작 직후(한반도 정면)
    stat = pg.evaluate("""() => { const c=document.querySelector('.globe-canvas'); const x=c.getContext('2d'); const d=x.getImageData(0,0,c.width,c.height).data; let on=0, pink=0; for(let i=0;i<d.length;i+=16){ if(d[i+3]>20) on++; if(d[i]>220 && d[i+1]<130 && d[i+2]>80 && d[i+3]>200) pink++; } return {w:c.width,h:c.height,on,pink}; }""")
    check('캔버스 크기 > 0', stat['w'] > 100 and stat['h'] > 100, str(stat))
    check('캔버스에 지구본이 그려짐', stat['on'] > 2000, str(stat))
    check('서울 신호(분홍 핀 머리)가 보임', stat['pink'] > 3, str(stat))  # v4.0.0: 시작 시 한반도가 정면, 서울 핀만 표시
    # 시간이 지나면 그림이 바뀐다(자동 회전/펄스)
    h1 = pg.evaluate("() => document.querySelector('.globe-canvas').toDataURL().length + ':' + document.querySelector('.globe-canvas').toDataURL().slice(5000,5200)")
    pg.wait_for_timeout(1200)
    h2 = pg.evaluate("() => document.querySelector('.globe-canvas').toDataURL().length + ':' + document.querySelector('.globe-canvas').toDataURL().slice(5000,5200)")
    check('애니메이션(프레임이 변함)', h1 != h2)
    # 드래그 회전
    box = pg.query_selector('.globe-canvas').bounding_box()
    pg.evaluate("() => document.querySelector('.globe-canvas').scrollIntoView({block:'center'})"); pg.wait_for_timeout(300)
    box = pg.query_selector('.globe-canvas').bounding_box()
    before = pg.evaluate("() => document.querySelector('.globe-canvas').toDataURL()")
    cx, cy = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
    pg.mouse.move(cx, cy); pg.mouse.down(); pg.mouse.move(cx + 120, cy, steps=8); pg.mouse.up(); pg.wait_for_timeout(200)
    after = pg.evaluate("() => document.querySelector('.globe-canvas').toDataURL()")
    check('드래그하면 지구본이 회전', before != after)
    # 접근성: figure role=img + aria-label, 캔버스는 aria-hidden
    check('접근성 라벨', pg.evaluate("() => { const f=document.querySelector('.globe-fig'); return f.getAttribute('role')==='img' && f.getAttribute('aria-label').length>10 && document.querySelector('.globe-canvas').getAttribute('aria-hidden')==='true'; }"))
    # 언어 전환: 한국어 문구
    pg.click('.lang-switch button[data-lang=ko]'); pg.wait_for_selector('#agree'); pg.wait_for_timeout(300)
    t = pg.inner_text('.globe-fig strong')
    check('한국어 제목', ('전국' in t) or ('전 세계' in t), t)  # v6.13.7: 시간대가 한국이 아니면 세계 모드 캡션
    # 라우트를 바꾸면 캔버스/루프 정리(오류 없음)
    pg.evaluate("() => { location.hash = '#/privacy'; }"); pg.wait_for_timeout(500)
    check('다른 화면으로 이동해도 오류 없음', not errs, str(errs[:3]))
    # 모바일: 한 칼럼, 지구본이 화면 폭 안
    m = b.new_page(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True)
    m.goto(BASE + '?member=1#/welcome'); m.wait_for_selector('.globe-fig canvas', timeout=8000)
    bb = m.query_selector('.globe-fig').bounding_box()
    check('모바일: 지구본 카드가 화면 폭 안', bb['x'] >= 0 and bb['x'] + bb['width'] <= 391 and bb['height'] >= 230, str(bb))
    sw = m.evaluate("() => document.documentElement.scrollWidth")
    check('모바일: 가로 스크롤 없음', sw <= 391, str(sw))
    # 모션 줄이기: 루프 없이 한 장
    r = b.new_context(viewport={'width': 800, 'height': 900}, reduced_motion='reduce').new_page()
    r.goto(BASE + '?member=1#/welcome'); r.wait_for_selector('.globe-fig canvas', timeout=8000); r.wait_for_timeout(300)
    s1 = r.evaluate("() => document.querySelector('.globe-canvas').toDataURL()"); r.wait_for_timeout(900)
    s2 = r.evaluate("() => document.querySelector('.globe-canvas').toDataURL()")
    check('모션 줄이기: 정지 화면', s1 == s2)
    # 반응형: PC 는 한 화면(스크롤 없음), 태블릿/모바일은 가로 넘침 없음
    for w, hh in [(1920, 1080), (1680, 1050), (1440, 900), (1366, 768)]:  # v4.1.0: 1280x720·1024x768 은 스크롤 레이아웃(제목이 가려지지 않게) — v410b 참고
        d = b.new_page(viewport={'width': w, 'height': hh}); d.goto(BASE + '?member=1#/welcome'); d.wait_for_selector('.globe-fig canvas'); d.wait_for_timeout(400)
        m = d.evaluate("() => { const v=document.querySelector('.view'); const imgs=['.globe-fig','.promo','.panel'].map(s=>{const r=document.querySelector(s).getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)];}); return {sh:v.scrollHeight, ch:v.clientHeight, imgs}; }")
        # v6.13.7: 시안은 푸터까지 한 화면이 아니라 '제목·세 열·기능 카드 5장'이 첫 화면에 보이는 것이 기준(왼쪽 메뉴가 있는 로그인 상태는 ≥1400px 에서 3단)
        if w >= 1440 and hh >= 900: check(f'PC {w}x{hh}: 기능 카드까지 첫 화면에', d.evaluate("document.querySelector('.fbar').getBoundingClientRect().bottom <= innerHeight + 2"), str(m))
        d.click('#go-signup') if False else None
        d.close()
    d = b.new_page(viewport={'width': 1366, 'height': 768}); d.goto(BASE + '?member=1#/welcome'); d.wait_for_selector('#agree'); d.check('#agree'); d.click('#go-signup'); d.wait_for_selector('#su-email'); d.wait_for_timeout(200)
    m = d.evaluate("() => { const v=document.querySelector('.view'); const p=document.querySelector('.panel').getBoundingClientRect(); return {sh:v.scrollHeight, ch:v.clientHeight, top:p.top, bottom:p.bottom}; }")
    check('PC 1366x768 회원가입 모드: 페이지 스크롤 없음(패널 내부 스크롤)', m['sh'] <= m['ch'] + 1 and m['bottom'] <= 768, str(m))
    for w, hh, name in [(820, 1180, '태블릿 세로'), (1180, 820, '태블릿 가로'), (390, 844, '폰 세로'), (844, 390, '폰 가로'), (360, 640, '작은 폰')]:
        d = b.new_page(viewport={'width': w, 'height': hh}); d.goto(BASE + '?member=1#/welcome'); d.wait_for_selector('.page.welcome'); d.wait_for_timeout(300)
        sw = d.evaluate("() => document.querySelector('.view').scrollWidth - document.querySelector('.view').clientWidth")
        pn = d.query_selector('.panel').bounding_box()
        check(f'{name} {w}x{hh}: 가로 넘침 없음 + 로그인 패널이 화면 폭 안', sw <= 1 and pn['x'] >= 0 and pn['x'] + pn['width'] <= w + 1, f'{sw} {pn}')
        d.close()
    b.close()
print('\nFAILED:', fails) if fails else print('\nALL PASS')
sys.exit(1 if fails else 0)
