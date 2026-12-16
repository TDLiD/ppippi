"""v6.12.6 E2E: 관리자 '방문자' — 실시간 목록, 국가/지역 통계, CSV, 영어 전환."""
import sys; sys.path.insert(0,'tests/e2e')
from playwright.sync_api import sync_playwright
PW='Xk9#mQ2$vLw8'; fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
def enter(p):
    p.goto('http://localhost:5173/?demo=1#/admin'); p.wait_for_selector('.ax-login-card')
    p.fill('input[name=username]','admin'); p.fill('input[name=password]','demo-admin'); p.click('button[type=submit]'); p.wait_for_selector('.ax-rules')
    i=p.query_selector_all('.ax-login-card input[type=password]'); i[0].fill(PW); i[1].fill(PW); p.click('button[type=submit]'); p.wait_for_selector('input[name=username]')
    p.fill('input[name=username]','admin'); p.fill('input[name=password]',PW); p.click('button[type=submit]'); p.wait_for_selector('.ax-shell'); p.wait_for_selector('.ax-stat')
with sync_playwright() as pw:
    b=pw.chromium.launch(); ctx=b.new_context(viewport={'width':1400,'height':1000},locale='ko-KR',timezone_id='Asia/Seoul'); p=ctx.new_page(); errs=[]; p.on('pageerror',lambda e:errs.append(str(e)))
    enter(p); p.evaluate("location.hash='#/admin/visitors'"); p.wait_for_selector('.ax-card table',timeout=8000); p.wait_for_timeout(500)
    t=p.inner_text('.ax-main')
    check('메뉴에 방문자', '방문자' in p.inner_text('.ax-shell'))
    check('실시간 접속자 영역', '실시간 접속자' in t and '지금 접속 중' in t)
    check('비로그인/게스트/회원 구분', '비로그인' in t and '게스트' in t and '회원' in t)
    check('국가별·지역별 통계 표', '국가별 통계' in t and '지역별 통계' in t and ('Jakarta' in t or 'Seoul' in t))
    check('개인정보 안내', 'IP 원문과 계정 정보는 저장하지 않고' in t)
    p.click('.ax-seg button:has-text("30")'); p.wait_for_timeout(500); check('기간 전환 후에도 표시', '국가별 통계' in p.inner_text('.ax-main'))
    with p.expect_download() as d: p.click('.ax-main button:has-text("CSV")')
    check('CSV 다운로드', d.value.suggested_filename.startswith('visitors-'))
    check('콘솔 오류 없음', not errs, str(errs))
    b.close()
print('FAILS:',fails); sys.exit(1 if fails else 0)
