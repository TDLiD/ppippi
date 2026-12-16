"""v6.13.0 E2E: 말풍선 메뉴(답장·복사·삭제), 읽음 표시, 글자 크기/고대비, 안 읽음 배지, 도배 방지."""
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
    # 1) 보내기 → ⋮ 메뉴 → 답장
    p.fill(IN,'안녕하세요 반갑습니다'); p.press(IN,'Enter'); p.wait_for_selector('.msg.mine[data-mid]', timeout=6000)
    p.wait_for_selector('.msg.theirs[data-mid]', timeout=8000)
    check('말풍선에 ⋮ 버튼', p.locator('.msg.theirs [data-act=msg-more]').count()>=1)
    p.locator('.msg.theirs [data-act=msg-more]').first.click(); p.wait_for_selector('dialog.sheet[open]')
    labels=p.locator('dialog.sheet[open] .sheet-actions button').all_inner_texts()
    check('상대 메시지 메뉴: 답장·복사·신고', any('답장' in x for x in labels) and any('복사' in x for x in labels) and any('신고' in x for x in labels), str(labels))
    check('상대 메시지 메뉴에 삭제 없음', not any('삭제' in x for x in labels))
    p.locator('dialog.sheet[open] .sheet-actions button',has_text='답장').click(); p.wait_for_selector('.reply-bar:not([hidden]) .rb-q')
    check('답장 바 표시', '↩' in p.inner_text('.reply-bar'))
    p.wait_for_timeout(700)  # 도배 방지(0.5초) 간격
    p.fill(IN,'네 맞아요'); p.press(IN,'Enter'); p.wait_for_selector('.msg.mine .quote', timeout=6000)
    check('보낸 답장 말풍선에 인용 표시', p.locator('.msg.mine .quote').count()==1)
    check('전송 후 답장 바 닫힘', p.locator('.reply-bar:not([hidden])').count()==0)
    p.screenshot(path='/tmp/v6130c.png')
    # 2) 읽음 표시(데모: 상대가 곧 읽음)
    p.wait_for_function("[...document.querySelectorAll('.msg.mine .rcpt')].some(b=>!b.hidden && b.textContent.includes('읽음'))", timeout=6000); check('내 마지막 메시지에 읽음 표시', True)
    # 3) 도배 방지
    for i in range(3): p.fill(IN,f'연타{i}'); p.press(IN,'Enter')
    p.wait_for_timeout(300)
    check('연속 전송은 잠깐 막히고 안내', p.locator('.msg.mine.failed').count()>=1 or p.locator('.toast').count()>=1)
    p.wait_for_timeout(900)
    # 4) 삭제
    mine=p.locator('.msg.mine[data-mid]').first; mid=mine.get_attribute('data-mid')
    mine.locator('[data-act=msg-more]').click(); p.wait_for_selector('dialog.sheet[open]')
    p.locator('dialog.sheet[open] .sheet-actions button',has_text='삭제').click()
    p.wait_for_selector('dialog[open] .sheet-actions button', timeout=3000)
    p.locator('dialog[open] .sheet-actions button',has_text='삭제').last.click()
    p.wait_for_selector(f'.msg[data-mid="{mid}"] .bubble.deleted', timeout=5000); check('삭제하면 "삭제된 메시지"로 바뀜', True)
    check('삭제된 말풍선엔 메뉴 없음', p.locator(f'.msg[data-mid="{mid}"] [data-act=msg-more]').count()==0)
    # 5) 글자 크기·고대비
    p.click('.chat-head .icon-btn[aria-label="더 보기"], .chat-head .icon-btn:last-child'); p.wait_for_selector('dialog.sheet[open]')
    p.locator('dialog.sheet[open] .sheet-actions button',has_text='글자 크기').click(); p.wait_for_timeout(200)
    fs=p.evaluate("getComputedStyle(document.querySelector('.chat')).getPropertyValue('--chat-fs').trim()"); check('글자 크기 1.15배', fs=='1.15', fs)
    p.click('.chat-head .icon-btn:last-child'); p.wait_for_selector('dialog.sheet[open]'); p.locator('dialog.sheet[open] .sheet-actions button',has_text='고대비').click(); p.wait_for_timeout(200)
    check('고대비 클래스', p.evaluate("document.querySelector('.chat').classList.contains('hc')"))
    # 6) 안 읽음 배지: 방을 나가면 상대 새 글이 안 읽음으로 표시
    p.fill(IN,'잠깐 나갔다 올게요'); p.wait_for_timeout(700); p.press(IN,'Enter'); p.wait_for_timeout(300)
    p.goto('http://localhost:5173/?demo=1&member=1#/inbox') if False else p.evaluate("location.hash='#/inbox'")
    p.wait_for_selector('.page-inbox'); p.wait_for_timeout(300)
    p.wait_for_selector('.unread-dot:not([hidden])', timeout=6000); check('방 밖에서 온 새 글은 안 읽음 배지', p.locator('.row.unread').count()>=1)
    p.screenshot(path='/tmp/v6130.png')
    check('페이지 오류 없음', not errs, str(errs)); b.close()
print('FAILS:',fails)
import sys; sys.exit(1 if fails else 0)
