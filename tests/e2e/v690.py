"""v6.11.0: PC 메인 시안(삐삐 단말기·기능 바·거리 카드) + 입체 지구본 + 위치 기반 나라 최종 핀 (DEMO)."""
from playwright.sync_api import sync_playwright
fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
def page(pw,W,H,tz):
    b=pw.chromium.launch(); ctx=b.new_context(viewport={'width':W,'height':H},locale='ko-KR',timezone_id=tz,reduced_motion='no-preference',service_workers='block'); p=ctx.new_page(); errs=[]; p.on('pageerror',lambda e:errs.append(str(e)))
    p.add_init_script("Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>8});Object.defineProperty(navigator,'deviceMemory',{get:()=>8});")
    p.goto('http://localhost:5173/?demo=1'); p.wait_for_selector('.page.welcome canvas.globe-canvas'); p.wait_for_timeout(1500); return b,p,errs
vis=lambda p,sel: p.evaluate(f"(()=>{{const e=document.querySelector('{sel}');if(!e)return false;const r=e.getBoundingClientRect();return getComputedStyle(e).display!=='none'&&r.width>20&&r.height>20}})()")
with sync_playwright() as pw:
    for tz,exp,mode in [('Asia/Seoul',True,'korea'),('Asia/Jakarta',True,'zoom')]:
        b,p,errs=page(pw,1920,1080,tz)
        check(f'PC {tz}: 삐삐 단말기·기능 카드 5장 표시(거리 사진 카드는 PC 시안에서 숨김)', vis(p,'.pager') and vis(p,'.fbar') and not vis(p,'.pstreet') and p.locator('.fbar li').count()==5)
        check(f'PC {tz}: 카드 궤도 갤러리는 숨김', not vis(p,'.promo'))
        info=p.evaluate("document.querySelector('.globe-fig')._globe._info(1)"); check(f'지구본 모드 {mode}', info['mode']==mode, str(info))
        p.evaluate("document.querySelector('.globe-fig')._globe._seek(3)"); check('초기에는 최종 상태 아님', p.evaluate("document.querySelector('.globe-fig')._globe._info(3)")['final']==False)
        check('21.9초 이후 최종 상태(핀·이름표 유지)', p.evaluate("document.querySelector('.globe-fig')._globe._info(30)")['final']==True)
        p.evaluate("document.querySelector('.globe-fig')._globe._seek(28)"); p.wait_for_timeout(200)
        check(f'PC {tz}: 최종 화면 오류 없음', not errs, str(errs)); b.close()
    b,p,errs=page(pw,390,844,'Asia/Seoul')
    check('모바일: 삐삐·기능 바 5칸·거리 카드도 PC 와 같이 표시', vis(p,'.pager') and vis(p,'.fbar') and vis(p,'.pstreet') and p.locator('.fbar li').count()==5)
    check('모바일: 카드 궤도 갤러리는 숨김(하단 구성 통일)', not vis(p,'.promo'))
    b.close()
print('FAILS',fails)
