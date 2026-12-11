"""모바일·태블릿 반응형 점검: 화면 크기 × 모든 화면에서 가로 넘침, 고정 요소와 탭바 겹침, 작은 터치 영역을 찾는다(데모 모드)."""
import sys, json
from playwright.sync_api import sync_playwright
SIZES=[(320,568),(360,740),(390,844),(430,932),(568,320),(744,1133),(820,1180),(1024,768),(1180,820)]
ROUTES=['/welcome','/dashboard','/map','/nearby','/events','/inbox','/friends','/profile','/safety','/reputation','/privacy','/chat/_first']
JS="""()=>{
 const vw=document.documentElement.clientWidth, vh=innerHeight; const out={over:[],small:[],fixedOverlap:[]};
 const inScroll=(el)=>{for(let p=el.parentElement;p&&p!==document.body;p=p.parentElement){const s=getComputedStyle(p);if(/(auto|scroll|hidden|clip)/.test(s.overflowX)&&p.scrollWidth>p.clientWidth+1)return true;}return false;};
 const view=document.querySelector('#view'); const vr=view.getBoundingClientRect();
 if(view.scrollWidth>view.clientWidth+1) out.over.push('VIEW scrollWidth '+view.scrollWidth+'>'+view.clientWidth);
 for(const el of view.querySelectorAll('*')){ const r=el.getBoundingClientRect(); if(!r.width||!r.height) continue; const cs=getComputedStyle(el); if(cs.position==='fixed'||cs.display==='none'||cs.visibility==='hidden') continue;
   if(r.right>vr.right+2 && !inScroll(el) && el.children.length<4){ out.over.push((el.className||el.tagName).toString().slice(0,40)+' right='+Math.round(r.right)+' vw='+Math.round(vr.right)); if(out.over.length>6)break; } }
 if(matchMedia('(pointer:coarse)').matches||vw<1000){ for(const el of view.querySelectorAll('button,a[href],input:not([type=hidden]),select,[role=button]')){ const r=el.getBoundingClientRect(); const cs=getComputedStyle(el); if(!r.width||cs.visibility==='hidden'||cs.display==='none') continue; if(el.closest('.leaflet-control-attribution')||(el.tagName==='INPUT'&&el.closest('label'))) continue; if(r.bottom<0||r.top>vh) continue; if((r.height<32||r.width<32) && !(el.closest('.tabbar'))) { out.small.push((el.className||el.tagName).toString().slice(0,30)+' '+Math.round(r.width)+'x'+Math.round(r.height)); if(out.small.length>5)break; } } }
 const tb=document.querySelector('#tabbar'); const tr=tb&&!tb.hidden?tb.getBoundingClientRect():null;
 if(tr&&tr.width>0){ for(const el of document.querySelectorAll('body *')){ const cs=getComputedStyle(el); if(cs.position!=='fixed'||cs.display==='none'||cs.visibility==='hidden'||cs.pointerEvents==='none'||el.closest('#tabbar')||el.id==='tabbar') continue; const r=el.getBoundingClientRect(); if(!r.width||!r.height) continue; const ox=Math.min(r.right,tr.right)-Math.max(r.left,tr.left), oy=Math.min(r.bottom,tr.bottom)-Math.max(r.top,tr.top); if(ox>8&&oy>4&&r.width<vw+1&&r.height<300) out.fixedOverlap.push((el.className||el.id||el.tagName).toString().slice(0,30)+' overlap '+Math.round(ox)+'x'+Math.round(oy)); } }
 return out; }"""
bad=0
with sync_playwright() as pw:
    b=pw.chromium.launch()
    for (w,h) in SIZES:
        coarse = w<1000
        ctx=b.new_context(viewport={'width':w,'height':h},has_touch=coarse,is_mobile=coarse,device_scale_factor=2 if coarse else 1,geolocation={'latitude':-6.2088,'longitude':106.8456},permissions=['geolocation'],locale='ko-KR',timezone_id='Asia/Seoul',service_workers='block')
        p=ctx.new_page(); errs=[]; p.on('pageerror',lambda e:errs.append(str(e)))
        p.goto('http://localhost:5173/?demo=1&member=1'); p.wait_for_selector('#agree'); p.check('#agree'); p.click('text=게스트로 시작하기'); p.wait_for_selector('#pf-name'); p.fill('#pf-name','소다'); p.click('[data-gd=f]')
        p.click('form button[type=submit]'); p.wait_for_selector('#tabbar',state='attached',timeout=15000); p.wait_for_timeout(800)
        cid=None
        for r in ROUTES:
            if r=='/chat/_first':
                try:
                    p.evaluate("location.hash='#/nearby'"); p.wait_for_selector('.person [data-act=wave]',timeout=8000); p.click('.person [data-act=wave]'); p.wait_for_function("window.__ppippi.store.get().chats.length>0",timeout=8000)
                    cid=p.evaluate("window.__ppippi.store.get().chats[0].id"); r=f'/chat/{cid}'
                except Exception as e: continue
            p.evaluate(f"location.hash='#{r}'"); p.wait_for_timeout(900)
            o=p.evaluate(JS)
            if r=='/welcome' and w<700:
                g=p.evaluate("(()=>{const b=document.querySelector('.bgm-wrap');const t=document.querySelector('#tabbar');if(!b||b.hidden||!t||t.hidden)return null;const br=b.getBoundingClientRect(),tr=t.getBoundingClientRect();return [Math.round(br.bottom),Math.round(tr.top)]})()")
                if g is not None and g[0]>g[1]+1: o['fixedOverlap'].append(f'BGM 가림 bottom={g[0]} tabTop={g[1]}')
            tag=f'{w}x{h} {r[:12]}'
            for k in ('over','small','fixedOverlap'):
                if o[k]:
                    bad+=1; print('ISSUE',tag,k,o[k][:4])
        if errs: print('JSERR',w,h,errs[:2])
        ctx.close()
    b.close()
print('ISSUES',bad)
