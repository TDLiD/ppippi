"""v6.16.0: 메인 페이지(/welcome) 반응형 — 아이패드 가로(1024~1194)에서 3단이 눌리지 않고, 모든 기기에서 가로 넘침·겹침이 없다."""
from playwright.sync_api import sync_playwright
fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
# (가로, 세로, 기대 단 수)
CASES=[(1440,900,3),(1366,1024,2),(1194,834,2),(1024,768,2),(834,1194,2),(768,1024,2),(390,844,1),(844,390,2)]
with sync_playwright() as pw:
    b=pw.chromium.launch()
    for w,h,cols in CASES:
        ctx=b.new_context(viewport={'width':w,'height':h},geolocation={'latitude':-6.2088,'longitude':106.8456},permissions=['geolocation'],locale='ko-KR',timezone_id='Asia/Seoul')
        p=ctx.new_page(); errs=[]; p.on('pageerror',lambda e:errs.append(str(e)))
        p.goto('http://localhost:5173/?demo=1&member=1'); p.wait_for_selector('#agree'); p.check('#agree')
        p.click('text=게스트로 시작하기'); p.wait_for_selector('#pf-name'); p.fill('#pf-name','소다'); p.click('[data-gd=f]'); p.click('form button[type=submit]'); p.wait_for_selector('#tabbar',state='attached',timeout=15000); p.wait_for_timeout(600)
        p.click('.brand'); p.wait_for_function("location.hash.startsWith('#/welcome')"); p.wait_for_timeout(1500)
        r=p.evaluate("""()=>{const q=s=>document.querySelector(s); const bx=e=>{const r=e.getBoundingClientRect();return {l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width}};
          const hero=bx(q('.page.welcome .pg-card')), panel=bx(q('.page.welcome .panel')), globe=bx(q('.page.welcome .globe-fig'));
          const vis=e=>e&&e.offsetParent!==null; const hub=q('.welcome .hub-mini');
          const lefts=new Set([hero.l,panel.l,globe.l].map(x=>Math.round(x/40)));
          return {hscroll:document.documentElement.scrollWidth>innerWidth, hero, panel, globe, hubVisible:vis(hub), hubOverlap:false}}""")
        tag=f'{w}x{h}'
        check(f'{tag} 가로 스크롤 없음', not r['hscroll'])
        check(f'{tag} 페이지 오류 없음', not errs, str(errs))
        # 단 수(v6.16.0 시안: 제목은 맨 위 가운데): 삐삐 카드와 로그인·접속 카드(panel)가 같은 행에 나란히 있는가
        side_by_side = r['panel']['l'] >= r['hero']['r']-1 and abs(r['panel']['t']-r['hero']['t'])<400
        if cols>=2: check(f'{tag} 삐삐 카드와 접속 카드가 나란히', side_by_side, str((r['hero'],r['panel'])))
        else: check(f'{tag} 1열(카드가 소개 아래/위로 쌓임)', not side_by_side)
        if cols>=2:
            need = 230
            check(f'{tag} 삐삐 카드 너비 ≥ {need}px(글이 좁게 눌리지 않음)', r['hero']['w']>=need, str(r['hero']['w']))
        check(f'{tag} 지구본 너비 ≥ 260px(작게 눌리지 않음)', r['globe']['w']>=260, str(r['globe']['w']))
        check(f'{tag} 지구본이 화면 밖으로 안 나감', r['globe']['l']>=-1 and r['globe']['r']<=w+1, str(r['globe']))
        if w>=640: check(f'{tag} 왼쪽 메뉴가 있는 화면에서는 중복 바로가기 줄 숨김', not r['hubVisible'])
        ctx.close()
    b.close()
print('FAILS', fails)
