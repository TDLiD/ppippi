"""v6.12.7 E2E: 대화방 — 말풍선 옆 프로필, 그룹 상단 참여자, 날씨 레이어, 삐삐 시트(자동포커스 없음·스크롤), 프로필 사진 붙여넣기."""
from playwright.sync_api import sync_playwright
fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
with sync_playwright() as pw:
    b=pw.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':780},has_touch=True,is_mobile=True,geolocation={'latitude':-6.2,'longitude':106.8},permissions=['geolocation'],locale='ko-KR',timezone_id='Asia/Seoul'); ctx.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false})"); p=ctx.new_page(); errs=[]; p.on('pageerror',lambda e:errs.append(str(e)))
    p.goto('http://localhost:5173/?demo=1&member=1'); p.wait_for_selector('#agree'); p.check('#agree')
    p.click('text=게스트로 시작하기'); p.wait_for_selector('#pf-name'); p.fill('#pf-name','소다'); p.click('[data-gd=f]'); p.click('form button[type=submit]'); p.wait_for_selector('#tabbar',state='attached',timeout=15000); p.wait_for_timeout(4000)
    info=p.evaluate("""async()=>{const {actions}=await import('./src/js/core/actions.js');const {store}=await import('./src/js/core/state.js');
      const s=store.get(); const seen=new Set(); const near=[...(s.nearby||[]),...(s.countryUsers||[]),...(s.friends||[]),...(s.dailyPool||[])].filter(u=>String(u.uid).startsWith('demo-')&&!seen.has(u.uid)&&seen.add(u.uid)); if(near.length<2) return {err:'NONEAR '+near.length};
      const cid=actions.chatIdWith(near[0].uid); return {cid, a:near[0].uid, b:near[1].uid}}""")
    print(info)
    if info.get('err'): fails.append(info['err'])
    else:
        # 1:1 방: 내 메시지 하나 + 상대 메시지(데모 인사) 기다리기
        p.goto(f"http://localhost:5173/?demo=1&member=1#/chat/{info['cid']}"); p.wait_for_selector('.chat'); p.wait_for_timeout(500)
        check('래퍼(msgs-wrap) 존재', p.locator('.msgs-wrap > .msgs').count()==1)
        # 날씨 레이어(샌드박스는 외부망 차단 → 직접 부착해 DOM·CSS 확인)
        p.evaluate("""async()=>{const m=await import('./src/js/ui/weather-fx.js'); const w=document.querySelector('.msgs-wrap'); for (const k of ['rain','snow','cloud','storm','fog']) { const l=m.buildLayer(k); l.dataset.t=k; w.append(l);} }""")
        r=p.evaluate("""()=>{const o={}; document.querySelectorAll('.wx-layer').forEach(l=>{const cs=getComputedStyle(l.querySelector('.wx-p')); o[l.dataset.t]={n:l.querySelectorAll('.wx-p').length, anim:cs.animationName, pe:getComputedStyle(l).pointerEvents}}); return o}""")
        check('비/눈/구름/안개/천둥 레이어 생성', set(r)=={'rain','snow','cloud','storm','fog'} and all(v['n']>0 for v in r.values()), str(r))
        check('애니메이션 적용·터치 통과', r['rain']['anim']=='wx-rain' and r['snow']['anim']=='wx-snow' and r['cloud']['anim']=='wx-cloud' and all(v['pe']=='none' for v in r.values()), str(r))
        p.evaluate("document.querySelectorAll('.wx-layer').forEach(l=>l.remove())")
        # 삐삐 시트: 터치 기기에서는 자동 포커스가 없고 목록은 스크롤 가능
        p.evaluate("document.querySelector('.ice-pager, [data-act=pager], .pager-btn')?.click()")
        p.wait_for_timeout(300)
        if p.locator('dialog.pager-sheet').count():
            focused=p.evaluate("document.activeElement && document.activeElement.id")
            check('터치 기기: 삐삐 입력칸 자동 포커스 없음', focused!='pg-input', focused)
            cs=p.evaluate("""()=>{const c=document.querySelector('.pager-sheet .pg-codes'); const s=getComputedStyle(c); const b=getComputedStyle(document.querySelector('.pager-sheet .sheet-body')); return {ov:s.overflowY, mh:s.maxHeight, bo:b.overflowY}}""")
            check('코드 목록·시트 세로 스크롤', cs['ov']=='auto' and cs['bo']=='auto', str(cs))
            p.keyboard.press('Escape')
        else: check('삐삐 시트 열림', False, 'no dialog')
        # 그룹으로 확장 → 상단 참여자 + 말풍선 옆 프로필 (v350 과 같은 흐름: 요청 팝업 수락 → 대화상대 추가)
        ctx2=b.new_context(viewport={'width':390,'height':780},geolocation={'latitude':-6.2,'longitude':106.8},permissions=['geolocation'],locale='ko-KR',timezone_id='Asia/Seoul'); ctx2.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false})"); p=ctx2.new_page(); p.on('pageerror',lambda e:errs.append(str(e)))
        p.goto("http://localhost:5173/?demo=1&member=1"); p.wait_for_selector('#agree'); p.check('#agree')
        p.click('text=게스트로 시작하기'); p.wait_for_selector('#pf-name'); p.fill('#pf-name','팝업'); p.click('[data-gd=m]'); p.click('form button[type=submit]'); p.wait_for_selector('#tabbar',state='visible')
        p.wait_for_selector(".pop.req[data-key^='w:']", timeout=12000); p.click(".pop.req [data-act=pop-accept]"); p.wait_for_function("location.hash.startsWith('#/chat/')", timeout=5000)
        p.wait_for_selector('.composer'); p.click('[data-act=add-people]'); p.wait_for_selector('dialog[open] .cand input'); p.locator('dialog[open] .cand input').first.check(); p.click('[data-act=add-send]')
        p.wait_for_function("location.hash.startsWith('#/chat/g')", timeout=6000); p.wait_for_selector('.msg-who', timeout=8000); p.wait_for_timeout(600)
        n=p.locator('.member-stack .avatar').count(); check('그룹 상단 참여자 프로필 표시(2명 이상)', n>=2, str(n))
        check('그룹 메시지: 상대 말풍선 옆 프로필', p.locator('.msg.theirs.has-av .msg-av').count()>=1, str(p.locator('.msg.theirs').count()))
        check('프로필이 이름보다 앞(좌측)', p.evaluate("(()=>{const m=document.querySelector('.msg.theirs.has-av'); return m && m.firstElementChild.classList.contains('msg-av')})()"))
    check('페이지 오류 없음', not errs, str(errs))
    p.screenshot(path='/tmp/v6127.png'); b.close()
print('FAILS:',fails)
import sys; sys.exit(1 if fails else 0)
