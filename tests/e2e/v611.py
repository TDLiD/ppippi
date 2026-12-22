"""v6.20.0: 메인 페이지 배경음악(영상) — 영상이 없으면 버튼 없음, 있으면 버튼 표시·토글·선택 기억."""
import os, subprocess, shutil
from playwright.sync_api import sync_playwright
fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
F='assets/audio/bgm2.mp4'; had=os.path.exists(F)
def run(expect_btn):
    with sync_playwright() as pw:
        b=pw.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
        ctx=b.new_context(viewport={'width':390,'height':844},locale='ko-KR',timezone_id='Asia/Seoul'); p=ctx.new_page(); errs=[]; p.on('pageerror',lambda e:errs.append(str(e)))
        p.goto('http://localhost:5173/?demo=1'); p.wait_for_selector('#agree'); p.wait_for_timeout(1200)
        n=p.locator('.bgm-video:visible').count()
        check(f'음원 {"있음" if expect_btn else "없음"} → 버튼 {"표시" if expect_btn else "숨김"}', (n==1)==expect_btn, str(n))
        if expect_btn:
            p.wait_for_timeout(600)
            check('자동재생 허용 환경에서 재생 중', p.evaluate("!document.querySelector('.bgm-video').paused"))
            p.click('.bgm-video',position={'x':12,'y':12}); p.wait_for_timeout(700)
            check('끄기 → 정지', p.evaluate("document.querySelector('.bgm-video').paused"))
            check('선택 기억(off)', p.evaluate("Object.keys(localStorage).some(k=>k.endsWith('bgm') && localStorage.getItem(k).includes('off'))"))
            p.reload(); p.wait_for_selector('#agree'); p.wait_for_timeout(1500)
            check('새로고침 후에도 꺼진 상태 유지', p.evaluate("document.querySelector('.bgm-video').paused"))
            p.click('.bgm-video',position={'x':12,'y':12}); p.wait_for_timeout(700)
            check('다시 켜기 → 재생', p.evaluate("!document.querySelector('.bgm-video').paused"))
        check('페이지 오류 없음', not errs, str(errs)); b.close()
try:
    if had: os.rename(F,F+'.bak')
    run(False)
    os.makedirs('assets/audio',exist_ok=True)
    subprocess.run(['ffmpeg','-y','-loglevel','error','-f','lavfi','-i','color=c=black:s=160x120:d=5','-f','lavfi','-i','sine=frequency=440:duration=5','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-shortest',F],check=True)
    run(True)
finally:
    if os.path.exists(F): os.remove(F)
    if had: os.rename(F+'.bak',F)
print('FAILS',fails)
