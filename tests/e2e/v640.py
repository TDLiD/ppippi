"""v6.13.5 — 첫 화면 지구본: 한국은 기존 한반도 연출, 그 밖의 나라는 그 나라 도시에서 시작하는 세계 순회."""
from playwright.sync_api import sync_playwright
BASE='http://localhost:5173/'; FAILS=[]
def check(n, ok, extra=''):
    print(('OK  ' if ok else 'FAIL'), n, extra)
    if not ok: FAILS.append(n)
INIT="Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>8});Object.defineProperty(navigator,'deviceMemory',{get:()=>8})"
def stats(p):
    return p.evaluate("""() => { const c=document.querySelector('.globe-canvas'); const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data; let pink=0; for(let i=0;i<d.length;i+=4){ if(d[i]>=250&&d[i+1]>=48&&d[i+1]<=75&&d[i+2]>=112&&d[i+2]<=142) pink++; } return pink; }""")
with sync_playwright() as pw:
    b=pw.chromium.launch(); errs=[]
    for tag,kw,title in (('id',dict(locale='id-ID',timezone_id='Asia/Jakarta'),'seluruh dunia'),('us',dict(locale='en-US',timezone_id='America/New_York'),'all around the world'),('kr',dict(locale='ko-KR',timezone_id='Asia/Seoul'),'전국 곳곳')):
        ctx=b.new_context(viewport={'width':1280,'height':800},reduced_motion='no-preference',service_workers='block',**kw); ctx.add_init_script(INIT)
        p=ctx.new_page(); p.on('pageerror',lambda e:errs.append(str(e)))
        p.goto(BASE+'?demo=1#/welcome'); p.wait_for_selector('.globe-fig canvas',timeout=10000); p.wait_for_timeout(400)
        cap=p.evaluate("document.querySelector('.globe-fig figcaption strong').textContent")
        check(f'{tag}: 캡션', title in cap, cap)
        i0=p.evaluate("document.querySelector('.globe-fig')._globe._info(2)")
        if tag=='kr': check('kr: 기존 한반도 연출', i0['mode']=='korea')
        else:
            check(f'{tag}: 내 나라 도시로 확대하는 지역 연출', i0['mode']=='zoom' and i0['pins']>=2, str(i0))
            p.evaluate("document.querySelector('.globe-fig')._globe._seek(12.5)")
            land=p.evaluate("""() => { const c=document.querySelector('.globe-canvas'); const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data; let n=0; for(let i=0;i<d.length;i+=4){ if(d[i]>150&&d[i+1]>90&&d[i+1]<175&&d[i+2]<110&&d[i+3]>200) n++; } return n/(c.width*c.height); }""")
            check(f'{tag}: 확대 후 지도(육지)가 화면에 그려짐', land>0.02, f'{land:.3f}')
        ctx.close()
    check('페이지 오류 없음', not errs, str(errs[:2]))
    b.close()
print('FAILS:', FAILS)
# 위치 감지(도쿄 좌표) → 세계 모드, 첫 지점이 '내 위치 근처'
with sync_playwright() as pw:
    b=pw.chromium.launch(); ctx=b.new_context(viewport={'width':1280,'height':800},reduced_motion='no-preference',service_workers='block',locale='ko-KR',timezone_id='Asia/Seoul',geolocation={'latitude':35.689,'longitude':139.692},permissions=['geolocation']); ctx.add_init_script(INIT)
    p=ctx.new_page(); p.goto(BASE+'?demo=1&member=1'); p.wait_for_selector('#agree'); p.check('#agree'); p.click('text=게스트로 시작하기'); p.wait_for_selector('#pf-name'); p.fill('#pf-name','위치테스트'); p.click('[data-gd=f]'); p.click('form button[type=submit]'); p.wait_for_selector('#tabbar',state='attached',timeout=15000)
    p.wait_for_timeout(1500); p.click('.brand'); p.wait_for_selector('.globe-fig canvas',timeout=10000)
    try: p.wait_for_function("document.querySelector('.globe-fig')._globe && document.querySelector('.globe-fig')._globe._info(7).mode==='zoom'", timeout=8000); ok=True
    except Exception: ok=False
    info=p.evaluate("document.querySelector('.globe-fig')._globe._info(7)") if ok else None
    cap=p.evaluate("document.querySelector('.globe-fig figcaption strong').textContent")
    print('GPS(도쿄) →', info, cap)
    if not ok: FAILS.append('gps: 위치가 잡히면 세계 모드')
    elif abs(info['center'][1]-139.7)>0.2 or abs(info['center'][0]-35.7)>0.2: FAILS.append('gps: 확대 중심이 내 위치')
    b.close()
# 해안선 파일을 못 받으면 도시 순회로 대체(화면이 비지 않음)
with sync_playwright() as pw:
    b=pw.chromium.launch(); ctx=b.new_context(viewport={'width':1280,'height':800},reduced_motion='no-preference',service_workers='block',locale='en-US',timezone_id='America/New_York'); ctx.add_init_script(INIT)
    ctx.route('**/land-50m.txt', lambda r: r.abort())
    p=ctx.new_page(); p.goto(BASE+'?demo=1#/welcome'); p.wait_for_selector('.globe-fig canvas',timeout=10000); p.wait_for_timeout(1200)
    m=p.evaluate("document.querySelector('.globe-fig')._globe._info(2).mode"); print('해안선 실패 →', m)
    if m!='world': FAILS.append('해안선 로드 실패 시 도시 순회로 대체')
    b.close()
print('FAILS(final):', FAILS)
