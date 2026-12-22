"""v6.20.0: 가사 영상이 작은 창으로 바로 재생된다 — 크기(가사가 읽힘)·자동 재생(소리 없이라도)·누르면 소리 켜기/끄기·작게/크게."""
import os
from playwright.sync_api import sync_playwright
fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
assert os.path.exists('assets/audio/bgm2.mp4'), 'assets/audio/bgm2.mp4 가 필요합니다'
URL=os.environ.get('PPIPPI_URL','http://localhost:5173/')
with sync_playwright() as pw:
    # 자동재생이 막힌 일반 브라우저처럼(소리 있는 재생 거부) 열어서, 소리 없는 재생으로 넘어가는지 본다
    b=pw.chromium.launch()
    for name,w,h,minfont in [('폰',390,844,9.0),('PC',1700,950,9.0)]:
        ctx=b.new_context(viewport={'width':w,'height':h},locale='ko-KR',timezone_id='Asia/Seoul'); p=ctx.new_page(); errs=[]; p.on('pageerror',lambda e:errs.append(str(e)))
        p.goto(URL+'?demo=1'); p.wait_for_selector('.bgm-video:visible'); p.wait_for_timeout(1500)
        if name=='폰':
            check('[폰] 로그인 전엔 작은 썸네일로 시작(로그인 버튼을 가리지 않게)', 40<=p.evaluate("document.querySelector('.bgm-video').getBoundingClientRect().width")<=60)
            p.click('.bgm-min'); p.wait_for_timeout(300)
        r=p.evaluate("(()=>{const v=document.querySelector('.bgm-video').getBoundingClientRect();return [v.width,v.height,v.left,v.top,innerWidth,innerHeight]})()")
        scale=r[0]/(1920*0.75); font=44*scale
        check(f'[{name}] 영상 창이 화면 안에 있고 작다({r[0]:.0f}x{r[1]:.0f})', 200<=r[0]<=360 and r[2]>=0 and r[2]+r[0]<=r[4]+1 and r[3]+r[1]<=r[5]+1, str(r))
        check(f'[{name}] 가사 글자 약 {font:.1f}px (읽히는 크기)', font>=minfont)
        check(f'[{name}] 소리 없이라도 바로 재생 중', p.evaluate("!document.querySelector('.bgm-video').paused"))
        silent=p.evaluate("document.querySelector('.bgm-video').muted")
        p.click('.bgm-video',position={'x':12,'y':12}); p.wait_for_timeout(600)
        check(f'[{name}] 누르면 소리 켜짐(또는 소리 났다면 꺼짐)', p.evaluate("document.querySelector('.bgm-video').muted")!=silent or p.evaluate("document.querySelector('.bgm-video').paused"))
        if p.evaluate("document.querySelector('.bgm-video').paused"): p.click('.bgm-video',position={'x':12,'y':12}); p.wait_for_timeout(500)
        p.click('.bgm-min'); p.wait_for_timeout(300)
        sz=p.evaluate("document.querySelector('.bgm-video').getBoundingClientRect().width")
        check(f'[{name}] – 로 작은 썸네일(48px)', 40<=sz<=60, str(sz))
        check(f'[{name}] 작게 해도 영상은 계속 재생', p.evaluate("!document.querySelector('.bgm-video').paused"))
        p.click('.bgm-min'); p.wait_for_timeout(300)
        check(f'[{name}] 다시 크게', p.evaluate("document.querySelector('.bgm-video').getBoundingClientRect().width")>200)
        check(f'[{name}] 페이지 오류 없음', not errs, str(errs)); ctx.close()
    # 1180~1599px 데스크톱 랜딩: 제목과 겹치지 않게 작은 썸네일(48px)로 시작
    ctx=b.new_context(viewport={'width':1440,'height':900},locale='ko-KR',timezone_id='Asia/Seoul'); p=ctx.new_page()
    p.goto(URL+'?demo=1'); p.wait_for_selector('.bgm-video:visible'); p.wait_for_timeout(800)
    sz=p.evaluate("document.querySelector('.bgm-video').getBoundingClientRect().width")
    check('[PC 1440] 랜딩에서는 작은 썸네일(48px)', 40<=sz<=60, str(sz))
    check('[PC 1440] 썸네일 상태에서도 영상은 재생 중', p.evaluate("!document.querySelector('.bgm-video').paused"))
    check('[PC 1440] ⤢ 전체화면 단추가 보임', p.locator('.bgm-fs:visible').count()==1)
    ctx.close(); b.close()
print('FAILS',fails)
