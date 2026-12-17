"""v6.13.4 E2E: 채팅 목록 — 안 읽은 개수 배지 · 상단 고정 · 이름 바꾸기 · 나가기."""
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
    # 상대 답장이 오기 전에 목록으로 나가 있으면 안 읽은 개수가 쌓인다
    p.fill(IN,'안녕하세요 반갑습니다'); p.press(IN,'Enter'); p.wait_for_timeout(250)
    p.evaluate("location.hash='#/inbox'"); p.wait_for_selector('[data-tab=chats]'); p.click('[data-tab=chats]')
    p.wait_for_selector('#app a.row.link', timeout=6000)
    p.wait_for_selector('a.row.link .unread-dot:not([hidden])', timeout=9000)
    bt=p.locator('a.row.link .unread-dot:not([hidden])').first.inner_text(); check('안 읽은 메시지 개수 배지(숫자)', bt.strip().isdigit() and int(bt)>=1, bt)
    p.screenshot(path='/tmp/v6134a.png')
    # 상단 고정
    p.locator('a.row.link .row-more').first.click(); p.wait_for_selector('dialog.sheet[open]')
    check('⋮ 메뉴: 고정·이름·나가기', all(k in p.inner_text('dialog.sheet[open]') for k in ['상단에 고정','이름 바꾸기','숨기기']), p.inner_text('dialog.sheet[open]'))
    p.click('dialog.sheet[open] button:has-text("상단에 고정")'); p.wait_for_selector('a.row.pinned', timeout=4000)
    check('고정 표시(📌)', p.locator('a.row.pinned .pin-mark:not([hidden])').count()==1)
    # 이름 바꾸기
    p.locator('a.row.link .row-more').first.click(); p.wait_for_selector('dialog.sheet[open]')
    check('고정 후 메뉴에 해제 항목', '상단 고정 해제' in p.inner_text('dialog.sheet[open]'))
    p.click('dialog.sheet[open] button:has-text("이름 바꾸기")'); p.wait_for_selector('dialog.sheet[open] input')
    p.fill('dialog.sheet[open] input','우리 단골'); p.click('dialog.sheet[open] [data-act=prompt-ok]'); p.wait_for_timeout(400)
    check('목록에 바뀐 이름', '우리 단골' in p.inner_text('a.row.pinned .row-top'), p.inner_text('a.row.pinned .row-top'))
    # 채팅방을 열면 읽음 처리 → 배지 사라짐, 방 안 제목도 바뀐 이름
    p.locator('a.row.pinned').first.click(); p.wait_for_function("location.hash.startsWith('#/chat/')"); p.wait_for_timeout(600)
    check('채팅방 제목도 바뀐 이름', '우리 단골' in p.inner_text('.chat-title'), p.inner_text('.chat-title'))
    p.evaluate("location.hash='#/inbox'"); p.wait_for_selector('a.row.link'); p.wait_for_timeout(300)
    if p.locator('[data-tab=chats]').count(): p.click('[data-tab=chats]')
    check('읽은 뒤 배지 없음', p.locator('a.row.link .unread-dot:not([hidden])').count()==0)
    # 이름 되돌리기 → 고정 해제 → 나가기
    p.locator('a.row.link .row-more').first.click(); p.click('dialog.sheet[open] button:has-text("이름 바꾸기")'); p.wait_for_selector('dialog.sheet[open] input')
    p.fill('dialog.sheet[open] input',''); p.click('dialog.sheet[open] [data-act=prompt-ok]'); p.wait_for_timeout(400)
    check('빈 값이면 원래 이름', '우리 단골' not in p.inner_text('a.row.pinned .row-top'))
    p.locator('a.row.link .row-more').first.click(); p.click('dialog.sheet[open] button:has-text("상단 고정 해제")'); p.wait_for_timeout(400)
    check('고정 해제', p.locator('a.row.pinned').count()==0)
    n0=p.locator('a.row.link').count()
    p.locator('a.row.link .row-more').first.click(); p.click('dialog.sheet[open] button:has-text("숨기기")'); p.wait_for_selector('dialog.sheet[open] button:has-text("숨기기")')
    p.locator('dialog.sheet[open] button:has-text("숨기기")').click(); p.wait_for_timeout(600)
    check('선택한 채팅방 나가기(목록에서 사라짐)', p.locator('a.row.link').count()==n0-1, f'{n0}->{p.locator("a.row.link").count()}')
    check('페이지 오류 없음', not errs, str(errs)[:200])
    b.close()
print('FAILS:',fails); raise SystemExit(1 if fails else 0)
