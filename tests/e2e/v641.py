"""v6.12.8 — 'lite' 는 저사양/데이터 절약일 때만. 3g 로 추정돼도 고사양 PC 는 애니메이션 유지."""
from playwright.sync_api import sync_playwright
FAILS=[]
def check(n, ok, extra=''):
    print(('OK  ' if ok else 'FAIL'), n, extra)
    if not ok: FAILS.append(n)
def init(hc, mem, et, save):
    return f"Object.defineProperty(navigator,'hardwareConcurrency',{{get:()=>{hc}}});Object.defineProperty(navigator,'deviceMemory',{{get:()=>{mem}}});Object.defineProperty(navigator,'connection',{{get:()=>({{effectiveType:'{et}',saveData:{str(save).lower()}}})}});"
with sync_playwright() as pw:
    b=pw.chromium.launch()
    for tag,args,lite,slow in (('고사양+3g',(20,32,'3g',False),False,True),('저사양',(2,2,'4g',False),True,False),('데이터절약',(8,8,'4g',True),True,False)):
        ctx=b.new_context(viewport={'width':1200,'height':900},reduced_motion='no-preference',service_workers='block',locale='ko-KR',timezone_id='Asia/Seoul'); ctx.add_init_script(init(*args))
        p=ctx.new_page(); p.goto('http://localhost:5173/?demo=1#/welcome'); p.wait_for_selector('.globe-fig canvas',timeout=10000); p.wait_for_timeout(500)
        cls=p.evaluate("document.documentElement.className")
        check(f'{tag}: lite={lite}', ('lite' in cls.split())==lite, cls)
        check(f'{tag}: slownet={slow}', ('slownet' in cls.split())==slow, cls)
        t1=p.evaluate("document.querySelector('.pcard').style.transform"); p.wait_for_timeout(1200); t2=p.evaluate("document.querySelector('.pcard').style.transform")
        check(f'{tag}: 카드 궤도 {"회전" if not lite else "정지"}', (t1!=t2)==(not lite), f'{t1} -> {t2}')
        ctx.close()
    b.close()
print('FAILS:', FAILS)
