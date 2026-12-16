"""v6.12.8 E2E: 채팅 — 이미지 붙여넣기(미리보기→전송→말풍선), 사진 메뉴, 자주 쓰는 말 → 이모티콘 제안 칩(전송/이모지 넣기)."""
import base64
from playwright.sync_api import sync_playwright
fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
with sync_playwright() as pw:
    b=pw.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':780},geolocation={'latitude':-6.2,'longitude':106.8},permissions=['geolocation'],locale='ko-KR',timezone_id='Asia/Seoul'); ctx.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false})")
    p=ctx.new_page(); errs=[]; p.on('pageerror',lambda e:errs.append(str(e))); p.on('console',lambda m: print('CONSOLE',m.text[:200]) if m.type in ('error','warning') and 'Failed to load' not in m.text else None)
    p.goto('http://localhost:5173/?demo=1&member=1'); p.wait_for_selector('#agree'); p.check('#agree')
    p.click('text=게스트로 시작하기'); p.wait_for_selector('#pf-name'); p.fill('#pf-name','소다'); p.click('[data-gd=f]'); p.click('form button[type=submit]'); p.wait_for_selector('#tabbar',state='visible')
    p.wait_for_selector(".pop.req[data-key^='w:']", timeout=12000); p.click(".pop.req [data-act=pop-accept]"); p.wait_for_function("location.hash.startsWith('#/chat/')", timeout=5000); p.wait_for_selector('.composer')
    # 1) 제안 칩
    p.fill('.composer input[type=text], .composer textarea', '오늘 날씨 좋네요'); p.wait_for_selector('.sugg-bar:not([hidden]) .sugg-chip', timeout=3000)
    n_st=p.locator('.sugg-st').count(); n_em=p.locator('.sugg-em').count(); check('제안 칩(스티커·이모지) 표시', n_st>=1 and n_em>=1, f'{n_st}/{n_em}')
    before=p.locator('.msg.mine').count(); p.locator('.sugg-st').first.click(); p.wait_for_timeout(700)
    check('스티커 칩을 누르면 바로 전송', p.locator('.msg.mine .sticker').count()>=1)
    p.fill('.composer input[type=text], .composer textarea','밥 먹었어?'); p.wait_for_selector('.sugg-em[data-em="🍚"]'); p.click('.sugg-em[data-em="🍚"]')
    check('이모지 칩은 입력창에 붙음', p.input_value('.composer input[type=text], .composer textarea').endswith('🍚'), p.input_value('.composer input[type=text], .composer textarea'))
    p.fill('.composer input[type=text], .composer textarea',''); p.wait_for_timeout(400); check('입력 비우면 칩 숨김', p.locator('.sugg-bar:not([hidden])').count()==0)
    # 2) 이미지 붙여넣기: 클립보드 이벤트에 PNG 파일을 실어 보낸다
    p.evaluate("""async()=>{const c=document.createElement('canvas');c.width=1200;c.height=700;const g=c.getContext('2d');g.fillStyle='#4a90d9';g.fillRect(0,0,1200,700);g.fillStyle='#fff';g.font='80px sans-serif';g.fillText('capture',100,300);for(let i=0;i<4000;i++){g.fillStyle=`rgb(${i*7%255},${i*13%255},${i*29%255})`;g.fillRect((i*37)%1200,(i*91)%700,6,6)}
      const blob=await new Promise(r=>c.toBlob(r,'image/png'));const f=new File([blob],'cap.png',{type:'image/png'});const dt=new DataTransfer();dt.items.add(f);
      const ev=new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true});document.querySelector('.composer input[type=text], .composer textarea').dispatchEvent(ev);window.__sz=f.size}""")
    p.wait_for_selector('dialog.img-confirm[open] .img-preview', timeout=3000); check('붙여넣기 → 미리보기 창', True)
    p.click('[data-act=img-send]'); p.wait_for_timeout(1500); p.wait_for_selector('.msg.mine .chat-img', timeout=6000)
    src=p.get_attribute('.msg.mine .chat-img','src'); check('내 말풍선에 사진(JPEG data URI)', src.startswith('data:image/jpeg;base64,'), src[:40])
    check('보낸 뒤 미리보기 창 닫힘', p.locator('dialog.img-confirm').count()==0)
    p.click('.msg.mine .img-bubble'); p.wait_for_selector('dialog.img-zoom[open]'); check('사진을 누르면 크게 보기', True); p.keyboard.press('Escape')
    # 글자 붙여넣기는 방해하지 않음
    p.evaluate("""()=>{const dt=new DataTransfer();dt.setData('text/plain','abc');const ev=new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true});document.querySelector('.composer input[type=text], .composer textarea').dispatchEvent(ev);window.__pd=ev.defaultPrevented}""")
    check('글자 붙여넣기는 그대로', p.evaluate('window.__pd')==False)
    check('페이지 오류 없음', not errs, str(errs)); p.screenshot(path='/tmp/v6128.png'); b.close()
print('FAILS:',fails)
import sys; sys.exit(1 if fails else 0)
