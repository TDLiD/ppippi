"""v6.14.7: 채팅 번역 도착 언어 고르기(한국어 ↔ English ↔ Bahasa Indonesia). 한국어 화면에서 한국어 글 → 자동으로 다른 언어."""
import sys
sys.path.insert(0, 'tests/e2e')
from playwright.sync_api import sync_playwright
fails = []
def check(n, ok, d=''):
    print(('PASS ' if ok else 'FAIL ') + n, d if not ok else '')
    if not ok: fails.append(n)
FAKE = "window.Translator={availability:async()=>'available',create:async(o)=>({translate:async(x)=>'[T '+o.sourceLanguage+'>'+o.targetLanguage+']'})});"
FAKE = FAKE.replace('})});', '})};')
with sync_playwright() as pw:
    b = pw.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, geolocation={'latitude': -6.2088, 'longitude': 106.8456}, permissions=['geolocation'], locale='ko-KR', timezone_id='Asia/Seoul', service_workers='block')
    ctx.add_init_script(FAKE)
    p = ctx.new_page(); errs = []; p.on('pageerror', lambda e: errs.append(str(e)))
    p.goto('http://localhost:5173/?demo=1&member=1'); p.wait_for_selector('#agree'); p.check('#agree'); p.click('text=게스트로 시작하기'); p.wait_for_selector('#pf-name'); p.fill('#pf-name', '소다'); p.click('[data-gd=f]')
    p.click('[data-lang=ko]'); p.click('form button[type=submit]'); p.wait_for_selector('#tabbar', state='attached', timeout=15000)
    p.click('#tabbar a[data-tab=nearby]'); p.wait_for_selector('.person [data-act=wave]', timeout=10000)
    p.click('.person [data-act=wave]'); p.wait_for_function("window.__ppippi.store.get().chats.length > 0", timeout=10000)
    cid = p.evaluate("window.__ppippi.store.get().chats[0].id"); p.evaluate(f"location.hash='#/chat/{cid}'")
    p.wait_for_selector('.msg.theirs .tr-btn', timeout=15000)
    # 상대 글이 한국어인지 확인(데모 첫 마디)
    txt = p.inner_text('.msg.theirs .bubble').split('\n')[0]
    p.click('.msg.theirs .tr-btn')
    p.wait_for_function("document.querySelector('.tr-res') && document.querySelector('.tr-res').textContent.includes('[T')", timeout=8000)
    first = p.inner_text('.tr-res')
    check('칩 3개(한국어·English·Bahasa Indonesia)', p.locator('.tr-lang').count() == 3, str(p.locator('.tr-lang').count()))
    if any('가' <= c <= '힣' for c in txt):
        check('한국어 글을 한국어 화면에서 열면 자동으로 다른 언어(영어)로', first == '[T ko>en]', first)
    p.click('.tr-lang[data-to=id]'); p.wait_for_function("document.querySelector('.tr-res').textContent.includes('ko>id')", timeout=5000)
    check('Bahasa Indonesia 선택 → ko>id', p.get_attribute('.tr-lang[data-to=id]', 'aria-pressed') == 'true')
    p.click('.tr-lang[data-to=en]'); p.wait_for_function("document.querySelector('.tr-res').textContent.includes('ko>en')", timeout=5000)
    check('English 선택 → ko>en', True)
    p.click('.tr-lang[data-to=ko]'); p.wait_for_function("document.querySelector('.tr-res').textContent.includes('이미')", timeout=5000)
    check('한국어 글을 한국어로 → 이미 그 언어 안내', '한국어' in p.inner_text('.tr-res'), p.inner_text('.tr-res'))
    p.click('.tr-lang[data-to=id]'); p.wait_for_timeout(400)
    check('고른 언어가 저장됨(trTo=id)', p.evaluate("JSON.parse(localStorage.getItem('ppippi.prefs')||'{}').trTo") == 'id')
    p.screenshot(path='/tmp/v6147_chat.png')
    check('오류 없음', not errs, str(errs)); ctx.close(); b.close()
print('FAILS', fails); sys.exit(1 if fails else 0)
