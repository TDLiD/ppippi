"""v6.13.8: 국가 검색 선택 · 위치 '확인 중' 유지 · 뉴스 카드 · 접속자 유예."""
from playwright.sync_api import sync_playwright
fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
with sync_playwright() as pw:
    b=pw.chromium.launch()
    ctx=b.new_context(viewport={'width':390,'height':844},geolocation={'latitude':-6.2088,'longitude':106.8456},permissions=['geolocation'],locale='ko-KR',timezone_id='Asia/Seoul',service_workers='block')
    p=ctx.new_page(); errs=[]; p.on('pageerror',lambda e:errs.append(str(e)))
    p.goto('http://localhost:5173/?demo=1&member=1'); p.wait_for_selector('#agree'); p.check('#agree'); p.click('text=게스트로 시작하기'); p.wait_for_selector('#pf-name'); p.fill('#pf-name','소다'); p.click('[data-gd=f]')
    check('국가 검색 입력칸', p.locator('#pf-country-q').count()==1)
    check('기본 감지(Asia/Seoul→KR)', p.input_value('#pf-country')=='KR', p.input_value('#pf-country'))
    p.click('#pf-country-q'); p.wait_for_selector('#pf-country-list:visible')
    check('열면 전체 목록(250개 안팎)', p.locator('#pf-country-list .cp-item').count()>200, str(p.locator('#pf-country-list .cp-item').count()))
    p.fill('#pf-country-q','인도'); p.wait_for_timeout(100)
    names=p.locator('#pf-country-list .cp-item').all_inner_texts()
    check('한글 검색 "인도" → 인도·인도네시아 포함, 일부만', 1<len(names)<12 and any('인도네시아' in n for n in names), str(names))
    p.fill('#pf-country-q','indo'); p.wait_for_timeout(100)
    check('영어 검색 indo → 인도네시아', any('인도네시아' in n for n in p.locator('#pf-country-list .cp-item').all_inner_texts()))
    p.keyboard.press('ArrowDown'); p.keyboard.press('ArrowDown'); p.keyboard.press('Enter'); p.wait_for_timeout(150)
    check('키보드로 선택 → ID', p.input_value('#pf-country')=='ID', p.input_value('#pf-country'))
    check('입력칸에 선택한 국가 표시', '인도네시아' in p.input_value('#pf-country-q'), p.input_value('#pf-country-q'))
    p.click('#pf-country-q'); p.fill('#pf-country-q','japan'); p.wait_for_timeout(100)
    p.locator('#pf-country-list .cp-item[data-cc=JP]').dispatch_event('pointerdown'); p.wait_for_timeout(150)
    check('터치(pointerdown)로 선택 → JP', p.input_value('#pf-country')=='JP', p.input_value('#pf-country'))
    p.click('.cp-clear'); check('✕ → 선택 안 함', p.input_value('#pf-country')=='')
    p.click('#pf-country-q'); p.fill('#pf-country-q','zzzz'); p.wait_for_timeout(100)
    check('없는 검색어 안내', p.locator('.cp-empty').count()==1)
    p.press('#pf-country-q','Escape'); p.click('#pf-country-q'); p.fill('#pf-country-q','South'); p.wait_for_timeout(100); p.keyboard.press('Enter'); p.wait_for_timeout(100)
    check('Enter 로 첫 결과 선택', p.input_value('#pf-country') in ('KR','ZA','GS','SS'), p.input_value('#pf-country'))
    p.click('#pf-country-q'); p.fill('#pf-country-q','인도네시아'); p.wait_for_timeout(100); p.keyboard.press('Enter')
    p.click('form button[type=submit]'); p.wait_for_selector('#tabbar',state='attached',timeout=15000)
    prof=p.evaluate("window.__ppippi.store.get().profile")
    check('저장된 프로필 cc=ID', prof.get('cc')=='ID', str(prof))
    p.click('#tabbar a[data-tab=profile]'); p.wait_for_selector('#pf-country-q'); check('다시 열면 선택 유지', '인도네시아' in p.input_value('#pf-country-q'))
    p.screenshot(path='/tmp/v630-profile.png')
    check('전체 오류 없음', not errs, str(errs))
    ctx.close()
    # 위치: 허용한 적 있는 기기(locOk)에서 시간 초과가 두 번 나도 상태가 '확인 중'으로 유지되고(버튼 없음) 결국 위치가 잡힌다
    ctx=b.new_context(viewport={'width':390,'height':844},locale='ko-KR',timezone_id='Asia/Seoul',service_workers='block')
    ctx.add_init_script("""
      (()=>{ let n=0; window.__trace=[];
        try{ localStorage.setItem('ppippi.prefs', JSON.stringify({locOk:true})); }catch(e){}
        const ok={coords:{latitude:-6.2088,longitude:106.8456,accuracy:30},timestamp:Date.now()};
        navigator.geolocation.getCurrentPosition=(s,e)=>{ n++; window.__calls=n; setTimeout(()=> n<=2 ? e({code:3,message:'timeout'}) : s(ok), 50); };
        navigator.geolocation.watchPosition=()=>1; navigator.geolocation.clearWatch=()=>{};
        setInterval(()=>{ try{ const s=window.__ppippi.store.get(); window.__trace.push(s.locStatus); }catch(e){} },200); })();""")
    p=ctx.new_page(); errs=[]; p.on('pageerror',lambda e:errs.append(str(e)))
    p.goto('http://localhost:5173/?demo=1&member=1'); p.wait_for_selector('#agree'); p.check('#agree'); p.click('text=게스트로 시작하기'); p.wait_for_selector('#pf-name'); p.fill('#pf-name','소다'); p.click('[data-gd=f]')
    p.click('form button[type=submit]'); p.wait_for_selector('#tabbar',state='attached',timeout=15000)
    p.wait_for_function("window.__ppippi.store.get().locStatus==='ok'", timeout=30000)
    tr=p.evaluate("window.__trace"); calls=p.evaluate("window.__calls")
    check('위치 확인을 3번 시도(2번 시간 초과 후 성공)', calls==3, str(calls))
    after=tr[tr.index('asking'):] if 'asking' in tr else tr  # 로그인 전(idle)은 제외: 위치 확인이 시작된 뒤부터
    bad=[x for x in after if x in ('unavailable','idle')]
    check('재시도 중 상태가 unavailable/idle 로 노출되지 않음', not bad, str(tr))
    p.click('#tabbar a[data-tab=dashboard]') if p.locator('#tabbar a[data-tab=dashboard]').count() else None
    check('전체 오류 없음(위치)', not errs, str(errs))
    print('FAILS',fails); b.close()
