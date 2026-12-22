"""v6.18.2: 휴대폰에서 음악 위젯이 하단 탭바에 가려지지 않는다 · 채팅 머리글 320px · 가로 모드."""
from playwright.sync_api import sync_playwright
fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
def login(b,w,h):
    ctx=b.new_context(viewport={'width':w,'height':h},has_touch=True,is_mobile=True,locale='ko-KR',timezone_id='Asia/Seoul',service_workers='block',geolocation={'latitude':-6.2088,'longitude':106.8456},permissions=['geolocation'])
    p=ctx.new_page(); p.goto('http://localhost:5173/?demo=1&member=1'); p.wait_for_selector('#agree'); p.check('#agree'); p.click('text=게스트로 시작하기'); p.wait_for_selector('#pf-name'); p.fill('#pf-name','소다'); p.click('[data-gd=f]'); p.click('form button[type=submit]'); p.wait_for_selector('#tabbar',state='attached'); p.wait_for_timeout(800)
    return ctx,p
with sync_playwright() as pw:
    b=pw.chromium.launch()
    for (w,h) in [(320,568),(390,844),(430,932),(568,320)]:
        ctx,p=login(b,w,h); p.click('.brand'); p.wait_for_selector('.bgm-wrap:not([hidden])',timeout=8000); p.wait_for_timeout(400)
        g=p.evaluate("(()=>{const b=document.querySelector('.bgm-wrap').getBoundingClientRect(),t=document.querySelector('#tabbar').getBoundingClientRect();return [Math.round(b.bottom),Math.round(t.top)]})()")
        check(f'{w}x{h} 음악 위젯이 탭바 위에 있음', g[0]<=g[1], str(g))
        # 가운데를 눌러 실제로 눌리는지(다른 요소가 덮고 있지 않은지)
        top=p.evaluate("(()=>{const r=document.querySelector('.bgm-video').getBoundingClientRect();const e=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return !!e&&!!e.closest('.bgm-wrap')})()")
        check(f'{w}x{h} 썸네일이 가려지지 않고 눌림', top)
        ctx.close()
    ctx,p=login(b,320,568)
    p.evaluate("location.hash='#/nearby'"); p.wait_for_selector('.person [data-act=wave]'); p.click('.person [data-act=wave]'); p.wait_for_function("window.__ppippi.store.get().chats.length>0")
    cid=p.evaluate("window.__ppippi.store.get().chats[0].id"); p.evaluate(f"location.hash='#/chat/{cid}'"); p.wait_for_timeout(900)
    wd=p.evaluate("Math.round(document.querySelector('.chat-head > a.icon-btn').getBoundingClientRect().width)")
    check('320px 채팅 ← 버튼이 찌그러지지 않음(≥32px)', wd>=32, str(wd))
    th=p.evaluate("(()=>{const t=document.querySelector('.chat-title');return t.getBoundingClientRect().height<40})()")
    check('320px 대화상대 이름이 세로로 꺾이지 않음', th)
    print('FAILS',fails); b.close()
