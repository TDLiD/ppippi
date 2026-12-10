from playwright.sync_api import sync_playwright
import sys
BASE='http://localhost:5173/'
fails=[]
def check(n,c):
    print(('PASS ' if c else 'FAIL ')+n)
    if not c: fails.append(n)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':430,'height':900},geolocation={'latitude':-6.2088,'longitude':106.8456},permissions=['geolocation'],locale='ko-KR',timezone_id='Asia/Seoul')
    ctx.route(lambda u: any(h in u for h in ('unpkg.com','openstreetmap.org','gstatic.com')), lambda r: r.abort())
    pg=ctx.new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(BASE+'?member=1&demo=60'); pg.wait_for_selector('#agree'); pg.check('#agree'); pg.click('text=게스트로 시작하기')
    pg.wait_for_selector('#pf-name'); pg.fill('#pf-name','테스터'); pg.click('[data-gd=m]'); pg.fill('#pf-bio','카페 좋아하는 사람 소개글이 조금 길게 들어갑니다 두 줄 이상 되도록 길게 길게 작성합니다')
    pg.click(".chip:has-text('카페')"); pg.click(".chip:has-text('러닝')"); pg.click("button[type=submit]:has-text('시작하기')")
    pg.wait_for_selector('#tabbar',state='visible'); pg.wait_for_timeout(1500)
    ob_after_signup=pg.locator('#onboarding').count()
    if ob_after_signup: pg.click('[data-act=ob-skip]')
    pg.evaluate("localStorage.setItem('ppippi.prefs', JSON.stringify({...JSON.parse(localStorage.getItem('ppippi.prefs')||'{}'), nbView:'cards'}))")
    pg.evaluate("location.hash='#/nearby'"); pg.reload(); pg.wait_for_timeout(1500)
    # 위치 허용 흐름: 데모는 프리셋/자동. 카드 보기로 전환
    pg.wait_for_selector('.deck-card:not(.deck-back)',timeout=8000)
    check('카드 보기: 히어로 카드 표시', pg.locator('.deck-card:not(.deck-back)').count()==1)
    check('목록은 숨김', pg.locator('.list').first.is_hidden())
    n0=pg.inner_text('.deck-count'); u0=pg.get_attribute('.deck-card:not(.deck-back)','data-uid')
    pg.click('.deck-skip'); pg.wait_for_timeout(300)
    u1=pg.get_attribute('.deck-card:not(.deck-back)','data-uid')
    check('넘기기 → 다음 카드', u0!=u1)
    # 스와이프(오른쪽=인사)
    bx=pg.locator('.deck-card:not(.deck-back) .deck-hero').bounding_box()
    pg.mouse.move(bx['x']+bx['width']/2,bx['y']+80); pg.mouse.down(); pg.mouse.move(bx['x']+bx['width']/2+60,bx['y']+85,steps=4); pg.mouse.move(bx['x']+bx['width']/2+200,bx['y']+90,steps=6); pg.mouse.up(); pg.wait_for_timeout(600)
    u2=pg.get_attribute('.deck-card:not(.deck-back)','data-uid')
    check('오른쪽 스와이프 → 다음 카드', u2!=u1)
    pg.keyboard.press('Tab')
    # 목록 복귀
    pg.click('[data-view=list]'); pg.wait_for_timeout(500)
    check('목록 보기 복귀', pg.locator('.deck').first.is_hidden() and pg.locator('.list .person').count()>0)
    # v6.0.2 위치 미공유 접속자 + 게시 상태 안내
    pg.evaluate("localStorage.setItem('ppippi.prefs', JSON.stringify({nbView:'list'}))"); pg.evaluate("location.hash='#/nearby'"); pg.reload(); pg.wait_for_selector('.person',timeout=8000)
    pg.evaluate("import('./src/js/core/state.js').then(m=>m.store.set({nearby:m.store.get().nearby.slice(0,5),nearOnline:[{uid:'zz1',n:'온라인친구',e:'m01',cc:'ID',gd:'m',t:Date.now(),b:'',q:'',m:'',i:'',l:'',s:'',sx:0,pv:false,noLoc:true,compat:{score:50,confidence:1,reasons:[],parts:{}}}],locPub:{st:'manual',at:Date.now(),err:''}}))"); pg.wait_for_timeout(600)
    check('위치 미공유 접속자 섹션 표시', pg.locator('.nb-online-title').is_visible() and pg.locator('article[data-uid=zz1]').count()==1)
    check('내 위치 게시 안내(수동 지역)', pg.locator('.pub-note').is_visible() and pg.locator('.pub-note [data-act=locate]').count()==1)
    # 모임 카드
    pg.evaluate("location.hash='#/events'"); pg.wait_for_timeout(1500)
    check('모임: 시작/좌석 스트립 존재(모임 있을 때)', pg.locator('.ev-card').count()==0 or pg.locator('.ev-card .ev-strip .ev-seats').count()==pg.locator('.ev-card').count())
    # 온보딩
    pg.evaluate("localStorage.removeItem('ppippi.onboard')"); pg.evaluate("location.hash='#/dashboard'"); pg.wait_for_timeout(800)
    pg.evaluate("import('./src/js/core/state.js').then(m=>{const s=m.store.get(); m.store.set({profile:{...s.profile,c:Date.now()-1000}})})"); pg.wait_for_timeout(1500)
    shown=pg.locator('#onboarding').count()
    check('온보딩 표시(신규 회원)', shown==1)
    if shown:
        check('1/3 단계', '1 / 3' in pg.inner_text('.ob-step'))
        pg.click('[data-act=ob-ghost]'); pg.wait_for_timeout(300)
        check('2/3 단계', '2 / 3' in pg.inner_text('.ob-step'))
        pg.click('[data-act=ob-next]'); pg.wait_for_timeout(200)
        check('3/3 단계', '3 / 3' in pg.inner_text('.ob-step'))
        pg.click('[data-act=ob-done]'); pg.wait_for_timeout(300)
        check('온보딩 닫힘', pg.locator('#onboarding').count()==0)
    pg.evaluate("localStorage.setItem('ppippi.onboard', JSON.stringify({}))")
    pg.evaluate("location.hash='#/map'")
    try: pg.wait_for_selector('.leaflet-container',timeout=8000); ok=True
    except Exception: ok=False
    check('v6.0.1 지도: 같은 출처 Leaflet 으로 바로 로드', ok and pg.evaluate("performance.getEntriesByType('resource').some(r=>r.name.includes('assets/vendor/leaflet/leaflet.js'))") and not pg.evaluate("performance.getEntriesByType('resource').some(r=>r.name.includes('unpkg.com'))"))
    check('콘솔 오류 없음', not errs)
    if errs: print(errs[:3])
    b.close()
print('FAILS:',fails)
