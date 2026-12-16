"""v6.13.2 E2E: 대화방 프로필 팝업 · 공감(이모티콘 반응, 1인 3개)."""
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
    IN='.composer input[type=text], .composer textarea'
    p.fill(IN,'안녕하세요 반갑습니다'); p.press(IN,'Enter'); p.wait_for_selector('.msg.theirs[data-mid]', timeout=9000)
    # 1) 프로필 팝업
    p.locator('.msg.theirs .msg-av').first.click(); p.wait_for_selector('dialog.pp-dialog[open] .pp-name', timeout=4000)
    nm=p.inner_text('dialog.pp-dialog[open] .pp-name'); check('아바타 누르면 프로필 팝업(이름)', bool(nm.strip()), nm)
    p.wait_for_function("document.querySelectorAll('dialog.pp-dialog[open] .pp-sec').length>=1", timeout=4000)
    txt=p.inner_text('dialog.pp-dialog[open]'); check('소개·관심사 등 정보 항목 표시', '소개' in txt, txt[:120])
    p.wait_for_selector('dialog.pp-dialog[open] [data-act=pp-chat]', timeout=4000)
    check('대화/신고 버튼', p.locator('dialog.pp-dialog[open] [data-act=pp-chat]').count()==1 and p.locator('dialog.pp-dialog[open] [data-act=pp-report]').count()==1)
    p.screenshot(path='/tmp/v6132a.png'); p.keyboard.press('Escape'); p.wait_for_timeout(200)
    check('팝업 닫힘', p.locator('dialog.pp-dialog').count()==0)
    # 2) 공감
    btn=p.locator('.msg.theirs [data-act=react-add]').first; check('상대 메시지 우측에 공감 + 버튼', btn.count()==1)
    mid=p.locator('.msg.theirs').first.get_attribute('data-mid')
    def pick(em):
        p.locator(f'.msg[data-mid="{mid}"] [data-act=react-add]').click(); p.wait_for_selector('dialog.react-pick[open]')
        p.locator('dialog.react-pick[open] .react-grid:not(.react-recent) .react-em[data-em="%s"]'%em).click(); p.wait_for_timeout(250)
    pick('👍'); check('공감 칩 표시(👍 1)', p.locator(f'.msg[data-mid="{mid}"] .rchip[data-em="👍"] .rn').inner_text()=='1')
    pick('❤️'); pick('😄')
    check('공감 3개', p.locator(f'.msg[data-mid="{mid}"] .rchip').count()==3)
    p.locator(f'.msg[data-mid="{mid}"] [data-act=react-add]').click(); p.wait_for_selector('dialog.react-pick[open]')
    check('선택 현황 3/3 안내', '3/3' in p.inner_text('dialog.react-pick[open] .react-info'))
    p.locator('dialog.react-pick[open] .react-grid:not(.react-recent) .react-em[data-em="🔥"]').click(); p.wait_for_timeout(300)
    check('4번째는 막힘(여전히 3개)', p.locator(f'.msg[data-mid="{mid}"] .rchip').count()==3)
    p.screenshot(path='/tmp/v6132b.png')
    p.locator(f'.msg[data-mid="{mid}"] .rchip[data-em="👍"]').click(); p.wait_for_timeout(300)
    check('칩을 누르면 취소', p.locator(f'.msg[data-mid="{mid}"] .rchip').count()==2)
    p.locator(f'.msg[data-mid="{mid}"] .rwho').click(); p.wait_for_selector('dialog.sheet[open]'); check('공감한 사람 목록', '❤️' in p.inner_text('dialog.sheet[open]')); p.keyboard.press('Escape')
    check('페이지 오류 없음', not errs, str(errs)); b.close()
print('FAILS:',fails)
import sys; sys.exit(1 if fails else 0)
