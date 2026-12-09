# v5.2.8~11 — admin 회원 관리: 필터 메뉴(전체/정식 가입 회원/게스트에 인원수), 정식·게스트 필터, 같은 IP 게스트 묶음, 최근 접속 IP(국가) 열 (데모 백엔드)
import sys
from playwright.sync_api import sync_playwright
ok = True
def chk(n, c, d=''):
    global ok; print(('PASS ' if c else 'FAIL ') + n + (f' [{d}]' if d else '')); ok = ok and bool(c)
def login(pg):
    pg.goto('http://localhost:5173/index.html?demo#/admin-login'); pg.wait_for_timeout(1500)
    pg.fill('input[name=username]', 'admin'); pg.fill('input[type=password]', 'demo-admin'); pg.keyboard.press('Enter'); pg.wait_for_timeout(1200)
    ins = pg.query_selector_all('input[autocomplete=new-password]')
    if ins:
        for i in ins: i.fill('Zx9!qWerty#2026')
        pg.keyboard.press('Enter'); pg.wait_for_timeout(1200)
        pg.fill('input[name=username]', 'admin'); pg.fill('input[type=password]', 'Zx9!qWerty#2026'); pg.keyboard.press('Enter'); pg.wait_for_timeout(1200)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(locale='ko-KR', timezone_id='Asia/Seoul', viewport={'width': 1280, 'height': 800}).new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    login(pg); pg.evaluate("location.hash='#/admin/members'"); pg.wait_for_timeout(1500)
    ver = pg.evaluate("document.querySelector('.ax-top .ax-ver')?.textContent")
    chk('관리자 상단에 앱과 같은 버전 표시', ver == 'v5.6.10', str(ver))
    opts = pg.evaluate("[...document.querySelector('.ax-toolbar select').options].map(o=>o.textContent)")
    chk('필터 메뉴 앞 3개: 전체/정식 가입 회원/게스트 + 인원수', len(opts) > 3 and opts[0].startswith('전체 (') and opts[1].startswith('정식 가입 회원 (') and opts[2].startswith('게스트 ('), str(opts[:3]))
    nums = [int(o.rsplit('(', 1)[1].rstrip(')')) for o in opts[:3]]
    chk('정식 + 게스트 = 전체', nums[1] + nums[2] == nums[0], str(nums))
    chk('별도 통계 칩/원시 키(mem.*) 미표시', pg.locator('.ax-memstats').count() == 0 and not pg.evaluate("/mem\\.[a-z]/.test(document.body.innerText)"))
    pg.select_option('.ax-toolbar select', 'guest'); pg.wait_for_timeout(1000)
    g = pg.evaluate("[...document.querySelectorAll('table tbody tr')].every(r=>/게스트/.test(r.innerText))")
    rows = pg.locator('table tbody tr').count(); badge = pg.evaluate("[...document.querySelectorAll('table tbody tr')].filter(r=>/동일 IP/.test(r.innerText)).length")
    chk('게스트 필터 + 같은 IP 묶음(6명 → 2줄, 배지)', g and rows == 2 and badge == 2, f'{rows}행 배지{badge}')
    pg.select_option('.ax-toolbar select', 'member'); pg.wait_for_timeout(1000)
    nog = pg.evaluate("[...document.querySelectorAll('table tbody tr')].every(r=>!/게스트/.test(r.innerText))")
    chk('정식 회원 필터: 게스트 없음 + 정식 배지', pg.locator('table tbody tr').count() > 0 and nog and pg.evaluate("/정식/.test(document.querySelector('table tbody').innerText)"))
    hdr = pg.evaluate("[...document.querySelectorAll('table thead th')].map(t=>t.innerText)")
    chk('맨 오른쪽 열: 최근 접속 IP(국가)', hdr[-1] == '최근 접속 IP(국가)', str(hdr[-2:]))
    chk('IP 열에 국가 표시', pg.evaluate("/\\b(ID|KR|JP)\\b/.test(document.querySelector('table tbody tr').lastElementChild.innerText)"))
    chk('페이지 오류 없음', not errs, str(errs[:1]))
    b.close()
sys.exit(0 if ok else 1)
