"""v6.14.8: 그 시절 나 카드 · 언어 짝꿍 · 채팅 번역(기기 내 번역 / 웹 링크)."""
from playwright.sync_api import sync_playwright
fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
FAKE="window.Translator={availability:async()=>'available',create:async(o)=>({translate:async(x)=>'[번역 '+o.sourceLanguage+'>'+o.targetLanguage+'] '+x})};"
def login(b, init=None):
    ctx=b.new_context(viewport={'width':390,'height':844},geolocation={'latitude':-6.2088,'longitude':106.8456},permissions=['geolocation'],locale='ko-KR',timezone_id='Asia/Seoul',service_workers='block')
    if init: ctx.add_init_script(init)
    p=ctx.new_page(); errs=[]; p.on('pageerror',lambda e:errs.append(str(e)))
    p.goto('http://localhost:5173/?demo=1&member=1'); p.wait_for_selector('#agree'); p.check('#agree'); p.click('text=게스트로 시작하기'); p.wait_for_selector('#pf-name'); p.fill('#pf-name','소다'); p.click('[data-gd=f]')
    p.click('[data-lang=ko]'); p.click('[data-learn=id]')                      # 한국어 가능, 인도네시아어 배우고 싶음
    p.select_option('#pf-era-year','78'); p.select_option('#pf-era-kind','s'); p.fill('#pf-era-text','학교 앞 음악다방')
    p.click('form button[type=submit]'); p.wait_for_selector('#tabbar',state='attached',timeout=15000)
    return ctx,p,errs
def chat_in_english(p):
    p.click('#lang-switch [data-lang=en]'); p.wait_for_load_state('load'); p.wait_for_selector('#tabbar',state='attached',timeout=15000)
    p.click('#tabbar a[data-tab=nearby]'); p.wait_for_selector('.person [data-act=wave]',timeout=10000)
    p.click('.person [data-act=wave]'); p.wait_for_function("window.__ppippi.store.get().chats.length > 0", timeout=10000)
    cid=p.evaluate("window.__ppippi.store.get().chats[0].id"); p.evaluate(f"location.hash='#/chat/{cid}'")
    p.wait_for_selector('.msg.theirs .tr-btn',timeout=15000)
with sync_playwright() as pw:
    b=pw.chromium.launch()
    ctx,p,errs=login(b, 'delete window.Translator; delete window.LanguageDetector;') # 내장 번역이 없는 브라우저 흉내
    prof=p.evaluate("window.__ppippi.store.get().profile")
    check('프로필에 그 시절 카드 저장', prof.get('r')=='78s|학교 앞 음악다방', str(prof))
    check('프로필에 배우고 싶은 언어 저장', prof.get('w')=='id', str(prof))
    p.click('#tabbar a[data-tab=nearby]'); p.wait_for_selector('.person',timeout=10000); p.wait_for_timeout(1500)
    check('상대 카드에 그 시절 한 줄', p.locator('.person .eraline:visible').count()>=1)
    check('같은 시절 표시가 나온다(데모 가상인물 중 78 학번 존재)', p.locator('.pill-era').count()>=1, str(p.locator('.pill-era').count()))
    check('언어 짝꿍 표시가 나온다', p.locator('.pill-pair').count()>=1, str(p.locator('.pill-pair').count()))
    p.screenshot(path='/tmp/v620_nearby.png')
    # 채팅: 영어로 전환 → 인사 → 상대(한국어) 첫 마디 → 번역
    chat_in_english(p)
    p.click('.msg.theirs .tr-btn'); p.wait_for_function("document.querySelector('.tr-out') && !document.querySelector('.tr-out').textContent.includes('…')",timeout=8000)
    out=p.inner_text('.tr-out'); href=p.get_attribute('.tr-out a','href') if p.locator('.tr-out a').count() else ''
    check('번역 결과: 내장 번역 문장 또는 Google 번역 링크 중 하나', bool(out) and (not href or 'translate.google.com' in href), out)
    check('내 메시지에는 번역 버튼이 없다', p.locator('.msg.mine .tr-btn').count()==0)
    check('오류 없음', not errs, str(errs)); ctx.close()
    ctx,p,errs=login(b, FAKE)
    chat_in_english(p); p.click('.msg.theirs .tr-btn')
    try:
        p.wait_for_function("document.querySelector('.tr-out') && document.querySelector('.tr-out').textContent.includes('[번역 ko>en]')",timeout=6000); okn=True
    except Exception: okn=False
    check('내장 번역이 있으면 앱 안에서 번역문 표시(원문 ko → en)', okn, p.inner_text('.tr-out'))
    p.screenshot(path='/tmp/v620_chat.png')
    check('오류 없음', not errs, str(errs)); ctx.close(); b.close()
print('FAILS',fails)
