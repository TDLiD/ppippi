"""v5.6.12: 상단 좌측 버전 삭제 → 요일별 글귀(ko/en/id), 버전은 하단 푸터에만. 폭별 가로 넘침 없음 · 긴 글은 흐름(marquee)"""
import sys, datetime
from playwright.sync_api import sync_playwright
fails = []
def chk(n, ok, d=''):
    print(('PASS ' if ok else 'FAIL ') + n, d if not ok else ''); (None if ok else fails.append(n))
SHOT = sys.argv[1] if len(sys.argv) > 1 else ''
# 2026-12-07 = 월요일. 요일 0=일 … 6=토
def day(n): return datetime.datetime(2026, 12, 6 + n, 12, 0, 0)  # 6일=일(0)
def page_for(b, loc, tz, w, h, d, prefs=None, fake=False):
    ctx = b.new_context(locale=loc, timezone_id=tz, viewport={'width': w, 'height': h}); p = ctx.new_page()
    (p.clock.install(time=d) if fake else p.clock.set_fixed_time(d))  # fake=False: 날짜만 고정(타이머·rAF 는 실제)
    if prefs: p.add_init_script(f"try{{localStorage.setItem('ppippi.prefs', JSON.stringify({prefs}))}}catch(e){{}}")
    p.goto('http://localhost:5173/?member=1&demo=5'); p.wait_for_selector('#agree'); return ctx, p
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    seen = {}
    for lang, loc, tz in [('ko', 'ko-KR', 'Asia/Seoul'), ('en', 'en-US', 'America/New_York'), ('id', 'id-ID', 'Asia/Jakarta')]:
        texts = []
        for n in range(7):
            ctx, p = page_for(b, loc, tz, 1366, 800, day(n))
            texts.append(p.inner_text('#app-quote').strip()); 
            if n == 1 and lang in ('ko', 'id') and SHOT: p.screenshot(path=f'{SHOT}/q-{lang}-pc.png', clip={'x': 0, 'y': 0, 'width': 1366, 'height': 60})
            ctx.close()
        chk(f'{lang}: 월~일 7일 모두 다른 글귀 표시', len(set(texts)) == 7 and all(len(t) > 8 for t in texts), texts)
        seen[lang] = texts
    chk('ko 글귀는 한글 · en/id 글귀는 한글 없음', all(any('가' <= c <= '힣' for c in t) for t in seen['ko']) and not any(any('가' <= c <= '힣' for c in t) for t in seen['en'] + seen['id']))
    # 상단 버전 없음, 푸터에만 버전
    ctx, p = page_for(b, 'ko-KR', 'Asia/Seoul', 1366, 800, day(1))
    chk('상단에 버전 요소 없음', p.locator('#app-version').count() == 0 and 'v5.' not in p.inner_text('header.topbar'), p.inner_text('header.topbar'))
    f = p.locator('#view .site-footer'); f.scroll_into_view_if_needed()
    ver = p.evaluate("import('./src/js/config/version.js').then(m => m.VERSION)"); chk('하단 푸터에 현재 버전 표시', f'v{ver}' in f.inner_text(), f.inner_text())
    ctx.close()
    # 날짜가 바뀌면(자정 넘김) 다음 요일 글귀로 — 앱을 켠 채 시계 이동
    ctx, p = page_for(b, 'ko-KR', 'Asia/Seoul', 1366, 800, day(1), fake=True)
    t1 = p.inner_text('#app-quote'); p.clock.run_for('24:00:00'); p.wait_for_timeout(300); t2 = p.inner_text('#app-quote')
    chk('자정을 넘기면 글귀가 바뀜(10분 주기 점검)', t1 != t2, (t1, t2)); ctx.close()
    # 폭별: 가로 넘침 없음 · 글귀 칸이 화면 안 · 긴 글이면 흐름
    for name, w, h in [('PC 1366', 1366, 800), ('태블릿 820', 820, 1100), ('모바일 396', 396, 860), ('모바일 360', 360, 740), ('초소형 320', 320, 640)]:
        ctx, p = page_for(b, 'ko-KR', 'Asia/Seoul', w, h, day(4))  # 목: 가장 긴 문장 중 하나
        r = p.evaluate("(()=>{const q=document.querySelector('#app-quote').getBoundingClientRect();const sp=document.querySelector('#app-quote > span');return {l:q.left,r:q.right,w:q.width,run:document.querySelector('#app-quote').classList.contains('run'),sw:sp.scrollWidth,ov:document.documentElement.scrollWidth<=innerWidth+1}})()")
        chk(f'{name}: 글귀 칸이 화면 안', r['l'] >= 0 and r['r'] <= w + 1 and r['w'] > 30, r)
        chk(f'{name}: 가로 넘침 없음', r['ov'])
        chk(f'{name}: 칸보다 길면 흐름(run) · 짧으면 정지', r['run'] == (r['sw'] - r['w'] > 4), r)
        chk(f'{name}: 상단바가 로고·언어버튼을 가리지 않음', p.evaluate("(()=>{const q=document.querySelector('#app-quote').getBoundingClientRect(),l=document.querySelector('#lang-switch').getBoundingClientRect(),b=document.querySelector('.brand').getBoundingClientRect();return q.left>=b.right-1&&q.right<=l.left+1})()"))
        if SHOT and name in ('모바일 396', '태블릿 820'): p.screenshot(path=f'{SHOT}/q-{name[:2]}.png', clip={'x': 0, 'y': 0, 'width': w, 'height': 70})
        ctx.close()
    # 로그인 후(내 칩·로그아웃 버튼이 생겨 칸이 좁아짐)에도 안 깨짐
    ctx, p = page_for(b, 'ko-KR', 'Asia/Seoul', 360, 740, day(2))
    p.check('#agree'); p.click('text=게스트로 시작하기'); p.wait_for_selector('#pf-name'); p.fill('#pf-name', 'T'); p.click('[data-gd=m]'); p.click('form button[type=submit]'); p.wait_for_selector('#tabbar', state='visible')
    chk('로그인 후 360px: 가로 넘침 없음 · 글귀 유지', p.evaluate("document.documentElement.scrollWidth<=innerWidth+1") and len(p.inner_text('#app-quote').strip()) > 8)
    if SHOT: p.screenshot(path=f'{SHOT}/q-login360.png', clip={'x': 0, 'y': 0, 'width': 360, 'height': 70})
    ctx.close(); b.close()
print('FAILS', fails); raise SystemExit(1 if fails else 0)
