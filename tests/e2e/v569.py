"""v5.6.9: 처음 접속 기본 언어 — 지역(시간대)별 + 직접 고른 언어가 우선"""
from playwright.sync_api import sync_playwright
fails = []
def chk(n, ok, d=''):
    print(('PASS ' if ok else 'FAIL ') + n, d if not ok else ''); (None if ok else fails.append(n))
def lang_of(b, tz, loc, prefs=None):
    ctx = b.new_context(locale=loc, timezone_id=tz); p = ctx.new_page()
    if prefs: p.add_init_script(f"try{{localStorage.setItem('ppippi.prefs', JSON.stringify({prefs}))}}catch(e){{}}")
    p.goto('http://localhost:5173/?member=1&demo=5'); p.wait_for_selector('#agree'); l = p.evaluate('document.documentElement.lang'); ctx.close(); return l
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    chk('자카르타 → id', lang_of(b, 'Asia/Jakarta', 'en-US') == 'id')
    chk('마카사르(WITA) → id', lang_of(b, 'Asia/Makassar', 'ko-KR') == 'id')
    chk('서울 → ko', lang_of(b, 'Asia/Seoul', 'en-US') == 'ko')
    chk('뉴욕 → en', lang_of(b, 'America/New_York', 'ko-KR') == 'en')
    chk('도쿄 → en', lang_of(b, 'Asia/Tokyo', 'ja-JP') == 'en')
    chk('직접 고른 언어(ja)가 지역보다 우선', lang_of(b, 'Asia/Jakarta', 'id-ID', '{"lang":"ja"}') == 'ja')
    chk('직접 고른 언어(ko)가 지역보다 우선', lang_of(b, 'Asia/Jakarta', 'id-ID', '{"lang":"ko"}') == 'ko')
    b.close()
print('FAILS', fails); raise SystemExit(1 if fails else 0)
