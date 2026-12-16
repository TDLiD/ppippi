"""v6.12.9 E2E: 날씨 배경 — 장면별 레이어(해·열기·별·달·먹구름·번개), 메인/대시보드 고정 배경, 켜기/끄기 설정(동작 줄이기 무시)."""
from playwright.sync_api import sync_playwright
fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
with sync_playwright() as pw:
    b=pw.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':780},reduced_motion='reduce',geolocation={'latitude':-6.2,'longitude':106.8},permissions=['geolocation'],locale='ko-KR',timezone_id='Asia/Seoul'); ctx.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false})")
    p=ctx.new_page(); errs=[]; p.on('pageerror',lambda e:errs.append(str(e)))
    p.goto('http://localhost:5173/?demo=1&member=1'); p.wait_for_selector('#agree'); p.check('#agree')
    r=p.evaluate("""async()=>{const m=await import('./src/js/ui/weather-fx.js'); const out={}; const host=document.body;
      for (const k of ['sun','hot','night','rain','storm','cloud','snow','fog']) { const l=m.buildLayer(k,{fixed:true}); l.dataset.t=k; host.append(l); }
      for (const l of document.querySelectorAll('.wx-layer')) { const q=s=>l.querySelector(s); const an=s=>q(s)?getComputedStyle(q(s)).animationName:null;
        out[l.dataset.t]={sun:an('.wx-sun'),moon:an('.wx-moon'),cloud:an('.wx-c'),bolt:an('.wx-bolt'),flash:an('.wx-flash'),heat:an('.wx-heat'),p:an('.wx-p'),fixed:getComputedStyle(l).position,pe:getComputedStyle(l).pointerEvents}}
      document.querySelectorAll('.wx-layer').forEach(l=>l.remove()); return out}""")
    check('맑은 낮: 해가 움직임', r['sun']['sun']=='wx-sun'); check('폭염: 해 + 열기', r['hot']['sun']=='wx-sun' and r['hot']['heat']=='wx-heat')
    check('밤: 별·달', r['night']['p']=='wx-twinkle' and r['night']['moon']=='wx-float')
    check('비: 빗줄기 + 먹구름', r['rain']['p']=='wx-rain' and r['rain']['cloud']=='wx-cloud')
    check('천둥번개: 번개 줄기 + 번쩍임 + 먹구름', r['storm']['bolt']=='wx-bolt' and r['storm']['flash']=='wx-flash' and r['storm']['cloud']=='wx-cloud')
    check('흐림·눈·안개', r['cloud']['p']=='wx-cloud' and r['snow']['p']=='wx-snow' and r['fog']['p']=='wx-cloud')
    check('전체 화면 고정 + 터치 통과', all(v['fixed']=='fixed' and v['pe']=='none' for v in r.values()), str(r['sun']))
    # 켜기/끄기: 동작 줄이기(reduce) 환경에서도 'on' 이면 보이고, 'off' 면 안 보임
    t=p.evaluate("""async()=>{const m=await import('./src/js/ui/weather-fx.js'); const res={}; localStorage.removeItem('ppippi.wx'); res.def=m.wxAllowed(); m.setWxPref('on'); res.on=m.wxAllowed(); m.setWxPref('off'); res.off=m.wxAllowed(); m.setWxPref(''); return res}""")
    check('기본: 동작 줄이기면 끔 / on: 켬 / off: 끔', t=={'def':False,'on':True,'off':False}, str(t))
    # 메인 화면 마운트(날씨는 모킹)
    p.evaluate("""async()=>{const m=await import('./src/js/ui/weather-fx.js'); m.setWxPref('on'); window.__un=m.mountWeatherFx(document.body,{getMe:()=>({lat:-6.2,lng:106.8}),fetchW:async()=>({code:95,day:1,temp:27}),fixed:true})}""")
    p.wait_for_selector('.wx-layer.wx-fixed.wx-storm',timeout=3000); check('마운트 후 천둥번개 장면 표시', True)
    p.evaluate("window.__un()"); check('해제하면 사라짐', p.locator('.wx-layer').count()==0)
    check('페이지 오류 없음', not errs, str(errs)); p.screenshot(path='/tmp/v6129.png'); b.close()
print('FAILS:',fails)
import sys; sys.exit(1 if fails else 0)
