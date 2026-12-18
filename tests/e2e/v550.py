"""v5.6.12 비속어 가리기: 받은 메시지 별표 처리 + 눌러서 보기 + 설정 끄기 + 목록 미리보기"""
import sys
from playwright.sync_api import sync_playwright
fails = []
def chk(n, ok, d=''):
    print(('PASS ' if ok else 'FAIL ') + n, d if not ok else ''); (None if ok else fails.append(n))
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name, vp in [('mobile', {'width': 390, 'height': 780}), ('desktop', {'width': 1280, 'height': 860})]:
        ctx = b.new_context(locale='ko-KR', timezone_id='Asia/Seoul', viewport=vp, permissions=['geolocation'], geolocation={'latitude': -6.2088, 'longitude': 106.8456})
        p = ctx.new_page(); errs = []; p.on('pageerror', lambda e: errs.append(str(e)))
        p.goto('http://localhost:5173/?member=1&demo=60'); p.wait_for_selector('#agree'); p.check('#agree'); p.click('text=게스트로 시작하기')
        p.wait_for_selector('#pf-name'); p.fill('#pf-name', '테스터'); p.click('[data-gd=m]'); p.fill('#pf-bio', '안녕'); p.click(".chip:has-text('카페')"); p.click("button[type=submit]:has-text('시작하기')")
        p.wait_for_selector('.page-dash .dash-hero', timeout=8000); p.wait_for_function('window.__ppippi.store.get().nearby.length>0', timeout=8000)
        # 채팅방 만들기: 근처 첫 사람에게 인사 → 수락
        p.click('#tabbar a[data-tab=nearby], a[data-tab=nearby]'); p.wait_for_selector('.person')
        p.locator('.person').first.locator('button.btn-primary').click()
        p.wait_for_function('window.__ppippi.store.get().chats.length>0', timeout=8000)
        c = p.evaluate('window.__ppippi.store.get().chats[0]'); cid = p.evaluate('window.__ppippi.actions.chatIdWith(window.__ppippi.store.get().chats[0].w)')
        p.goto(f'http://localhost:5173/?member=1&demo=60#/chat/{cid}'); p.wait_for_selector('.composer input'); p.wait_for_timeout(800)
        p.evaluate("([cid,w])=>window.__ppippi.backend._test.incomingMessage(cid,w,'야 이 씨발 뭐하냐 fuck you')", [cid, c['w']]); p.wait_for_timeout(500)
        p.evaluate("([cid,w])=>window.__ppippi.backend._test.incomingMessage(cid,w,'오늘 날씨 좋네요')", [cid, c['w']]); p.wait_for_timeout(500)
        bub = p.locator('.msg.theirs .bubble.has-mask').last
        txt = bub.inner_text()
        chk(f'{name}: 받은 욕설이 별표로 보임', '씨발' not in txt and 'fuck' not in txt.lower() and '**' in txt, txt)
        chk(f'{name}: 정상 메시지는 그대로', p.locator('.msg.theirs .bubble', has_text='오늘 날씨 좋네요').count() == 1 and p.locator('.msg.theirs .bubble.has-mask', has_text='오늘').count() == 0)
        chk(f'{name}: 별표 버튼 2개(한글·영어)', bub.locator('button.masked').count() == 2, bub.locator('button.masked').count())
        bub.locator('button.masked').first.click(); p.wait_for_timeout(200)
        chk(f'{name}: 별표 누르면 원문 보임', '씨발' in bub.inner_text())
        bub.locator('button.masked').first.click(); p.wait_for_timeout(200)
        chk(f'{name}: 다시 누르면 가림', '씨발' not in bub.inner_text())
        # 내가 보낸 말은 가리지 않는다
        p.fill('.composer input', '내가 쓴 씨발 테스트'); p.press('.composer input', 'Enter'); p.wait_for_timeout(600)
        p.click('.sheet button:has-text("그래도 보내기")', timeout=3000)
        p.wait_for_timeout(600)
        mine = p.locator('.msg.mine .bubble').last.inner_text() if p.locator('.msg.mine .bubble').count() else ''
        chk(f'{name}: 내 메시지는 가리지 않음', ('씨발' in mine) or p.locator('.msg.mine').count() == 0, mine)
        # 목록 미리보기(inbox)
        p.goto('http://localhost:5173/?member=1&demo=60#/inbox'); p.wait_for_selector('#tabbar'); p.wait_for_timeout(800)
        try: p.click('button[data-tab=chats]', timeout=1500)
        except Exception: pass
        p.wait_for_timeout(500)
        try: p.wait_for_function("document.body.innerText.includes('내가 쓴')", timeout=10000)
        except Exception: pass
        prev = p.inner_text('body')
        chk(f'{name}: 받은 편지함 미리보기도 별표 처리', '씨발 테스트' not in prev and '내가 쓴 **' in prev, prev[:200])
        # 설정에서 끄면 원문 표시
        p.goto('http://localhost:5173/?member=1&demo=60#/profile'); p.wait_for_selector('.page-profile'); p.evaluate("document.querySelector(\".ptab[data-ptab='set']\")?.click()"); p.wait_for_selector('#mask-bad'); 
        chk(f'{name}: 설정 기본 켜짐', p.is_checked('#mask-bad'))
        p.locator('label[for=mask-bad]').click(); p.wait_for_timeout(300)
        chk(f'{name}: 끄면 저장됨', p.evaluate("JSON.parse(localStorage.getItem('ppippi:prefs')||localStorage.getItem('prefs')||'{}').maskBad") is False or not p.is_checked('#mask-bad'))
        p.goto(f'http://localhost:5173/?member=1&demo=60#/chat/{cid}'); p.wait_for_selector('.composer input'); p.wait_for_timeout(800)
        p.evaluate("([cid,w])=>window.__ppippi.backend._test.incomingMessage(cid,w,'씨발 또 왔네')", [cid, c['w']]); p.wait_for_timeout(500)
        chk(f'{name}: 끄면 원문 표시', p.locator('.msg.theirs .bubble', has_text='씨발 또 왔네').count() >= 1)
        chk(f'{name}: 가로 넘침 없음', p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'))
        chk(f'{name}: 페이지 오류 없음', not errs, errs)
        ctx.close()
    b.close()
print('FAILS:', fails); sys.exit(1 if fails else 0)
