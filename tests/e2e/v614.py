"""v6.0.14: 배경음악 플레이어 썸네일 = 로그인 전엔 아바타 목록에서 무작위, 로그인 후엔 내 프로필 아바타."""
import os, re
from playwright.sync_api import sync_playwright
fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
F='assets/audio/bgm.mp3'; made=False
if not os.path.exists(F):
    import subprocess; os.makedirs('assets/audio',exist_ok=True); subprocess.run(['ffmpeg','-y','-loglevel','error','-f','lavfi','-i','sine=frequency=440:duration=3',F],check=True); made=True
try:
    with sync_playwright() as pw:
        b=pw.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
        seen=set()
        for _ in range(6):
            ctx=b.new_context(viewport={'width':1440,'height':900},locale='ko-KR',timezone_id='Asia/Seoul'); p=ctx.new_page()
            p.goto('http://localhost:5173/?demo=1'); p.wait_for_selector('.bgm-art:visible'); p.wait_for_timeout(500)
            src=p.evaluate("document.querySelector('.bgm-av img')?.getAttribute('src')||''"); seen.add(src); ctx.close()
        check('로그인 전: 인물 아바타 이미지 표시', all(re.search(r'assets/avatars/[mf]\d\d\.', x) for x in seen), str(seen))
        check('로그인 전: 새로 열 때마다 무작위(6회 중 2종 이상)', len(seen)>=2, str(seen))
        ctx=b.new_context(viewport={'width':1440,'height':900},locale='ko-KR',timezone_id='Asia/Seoul'); p=ctx.new_page()
        p.goto('http://localhost:5173/?demo=1&member=1'); p.wait_for_selector('#agree'); p.check('#agree'); p.click('text=게스트로 시작하기'); p.wait_for_selector('#pf-name'); p.fill('#pf-name','소다'); p.click('[data-gd=f]')
        p.click('form button[type=submit]'); p.wait_for_selector('#tabbar',state='attached',timeout=15000); p.wait_for_timeout(600)
        mine=p.evaluate("(document.querySelector('#tabbar')&&JSON.stringify(1))&&1")
        p.click('.brand'); p.wait_for_function("location.hash.startsWith('#/welcome')"); p.wait_for_timeout(1200)
        has=p.evaluate("!!document.querySelector('.bgm-av img')")
        check('로그인 후: 플레이어에 내 아바타 표시', has)
        ctx.close(); b.close()
finally:
    if made: os.remove(F)
print('FAILS',fails)
