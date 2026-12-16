"""v5.0.0: 관리자 센터(DEMO 백엔드) — 로그인/강제 비밀번호 변경/권한 분리/회원·제재·설정·감사 흐름."""
from playwright.sync_api import sync_playwright
fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
PW='Xk9#mQ2$vLw8'
U='http://localhost:5173/?demo=1'
def login(p, pw='demo-admin'):
    p.fill('input[name=username]','admin'); p.fill('input[name=password]',pw); p.click('button[type=submit]')
def go(p, sec, wait='.ax-main .ax-table, .ax-main .ax-card, .ax-main .ax-empty'):
    p.evaluate(f"location.hash='#/admin/{sec}'"); p.wait_for_selector(wait, timeout=8000); p.wait_for_timeout(250)
with sync_playwright() as pw:
    b=pw.chromium.launch(); ctx=b.new_context(viewport={'width':1280,'height':860},locale='ko-KR', timezone_id='Asia/Seoul'); p=ctx.new_page(); errs=[]
    p.on('pageerror',lambda e:errs.append(str(e))); p.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
    # 1) 로그인 전 접근 차단 + 회원 UI 비노출
    p.goto(U+'#/admin/members'); p.wait_for_selector('.ax-login-card')
    check('비로그인 → 관리자 로그인으로 이동', '#/admin-login' in p.url, p.url)
    check('회원 앱 UI 숨김', p.eval_on_selector('#app','e=>e.hidden') is True and not p.is_visible('#tabbar'))
    check('로그인 화면 DEMO 배지', 'DEMO' in p.inner_text('.ax-brand'))
    check('비밀번호 기본 가림', p.get_attribute('input[name=password]','type')=='password')
    p.click('.ax-eye'); check('비밀번호 표시 토글', p.get_attribute('input[name=password]','type')=='text'); p.click('.ax-eye')
    p.click('button[type=submit]'); check('빈 입력 오류', p.is_visible('.ax-form-err'))
    login(p,'wrong'); p.wait_for_function("document.querySelector('.ax-form-err') && document.querySelector('.ax-form-err').textContent.length>3")
    check('잘못된 비밀번호 오류 문구', '올바르지' in p.inner_text('.ax-form-err'), p.inner_text('.ax-form-err'))
    check('실패 후 비밀번호 칸 비움', p.input_value('input[name=password]')=='')
    p.click('.ax-link'); p.wait_for_selector('text=재설정 메일 보내기'); p.fill('.ax-login-card input','nobody'); p.click('button[type=submit]'); p.wait_for_selector('.ax-ok:not([hidden])')
    check('복구: 존재 여부와 무관하게 동일 안내', '접수' in p.inner_text('.ax-ok')); p.click('text=로그인으로 돌아가기')
    # 2) 최초 로그인 → 비밀번호 변경 강제
    login(p); p.wait_for_selector('.ax-rules')
    check('초기 로그인 후 변경 화면 강제(셸 없음)', not p.is_visible('.ax-shell'))
    p.evaluate("location.hash='#/admin/members'"); p.wait_for_timeout(400)
    check('변경 전에는 관리자 화면 접근 불가', not p.is_visible('.ax-shell'))
    ins=p.query_selector_all('.ax-login-card input[type=password]')
    ins[0].fill('short1!A'); ins[1].fill('short1!A'); check('짧은 비밀번호 거부', p.is_disabled('button[type=submit]'))
    ins[0].fill('Admin1234!Admin'); ins[1].fill('Admin1234!Admin'); check('흔한 단어 거부', p.is_disabled('button[type=submit]'))
    ins[0].fill(PW); ins[1].fill(PW+'x'); check('확인 불일치 거부', p.is_disabled('button[type=submit]'))
    ins[1].fill(PW); check('유효하면 활성화', not p.is_disabled('button[type=submit]')); p.click('button[type=submit]')
    p.wait_for_selector('input[name=username]'); check('변경 후 재로그인 요구', not p.is_visible('.ax-shell'))
    login(p,'demo-admin'); p.wait_for_function("document.querySelector('.ax-form-err') && document.querySelector('.ax-form-err').textContent.length>3")
    check('옛 비밀번호 무효', True)
    login(p,PW); p.wait_for_selector('.ax-shell'); p.wait_for_selector('.ax-stat')
    check('대시보드 진입', '#/admin' in p.url and '대시보드' in p.inner_text('.ax-main'))
    check('사이드바 18개 메뉴', p.locator('.ax-side a').count()==18, str(p.locator('.ax-side a').count()))
    # 3) 회원 관리
    go(p,'members'); p.wait_for_selector('.ax-table tbody tr')
    n0=p.locator('.ax-table tbody tr').count(); check('회원 목록(25행 페이지)', n0==25, str(n0))
    p.click('text=더 보기'); p.wait_for_function("document.querySelectorAll('.ax-table tbody tr').length>25")
    p.fill('.ax-main input[type=search]','Taro'); p.wait_for_function("(()=>{const n=document.querySelectorAll('.ax-table tbody tr').length;return n>=1&&n<=3})()"); check('검색 필터', p.locator('.ax-table tbody tr').count()>=1)
    p.fill('.ax-main input[type=search]',''); p.wait_for_function("document.querySelectorAll('.ax-table tbody tr').length>=25")
    p.locator('.ax-table tbody tr').first.click(); p.wait_for_selector('.ax-kv'); check('회원 상세', '회원 상세' in p.inner_text('.ax-pagehead'))
    uid=p.inner_text('.ax-pagehead code')
    # 수정
    p.fill('form.ax-form input >> nth=0','ChangedName'); p.click('form.ax-form button[type=submit]'); p.wait_for_selector('.ax-modal')
    check('수정 시 사유 필수(확인 버튼 비활성)', p.is_disabled('.ax-modal .ax-btn.primary'))
    p.fill('.ax-modal textarea','test reason'); p.click('.ax-modal .ax-btn.primary'); p.wait_for_selector('.ax-toast.ok'); p.wait_for_function("document.querySelector('form.ax-form input').value=='ChangedName'")
    check('수정 반영', True)
    # 제재
    p.select_option('select[aria-label="제재 상태 선택"]','suspended'); p.click('button:text-is("적용")'); p.wait_for_selector('.ax-modal'); p.fill('.ax-modal textarea','abuse'); p.click('.ax-modal .ax-btn.danger'); p.wait_for_selector('.ax-toast.ok')
    p.wait_for_function("document.querySelector('.ax-main').innerText.includes('정지')"); check('정지 적용 표시', True)
    # 삭제: 닉네임 재입력 필요(v6.11.1)
    p.click('button:has-text("회원 완전 삭제")'); p.wait_for_selector('.ax-modal'); okb=p.locator('.ax-modal .ax-btn.danger')
    p.fill('.ax-modal textarea','cleanup'); check('확인 문구 미입력 시 삭제 불가', okb.is_disabled()); p.fill('.ax-modal input','ChangedName'); check('닉네임 입력 시 삭제 가능', not okb.is_disabled()); okb.click()
    p.wait_for_selector('.ax-table'); check('삭제 후 목록으로 이동', '#/admin/members' in p.url)
    p.fill('.ax-main input[type=search]',uid); p.wait_for_selector('.ax-empty'); check('삭제된 회원 검색 결과 없음', True)
    # 생성
    p.click('text=회원 생성'); p.wait_for_selector('form.ax-form'); ins=p.query_selector_all('form.ax-form input')
    ins[0].fill('newmember1'); ins[1].fill('new1@example.test'); ins[2].fill('NewOne'); p.click('form.ax-form button[type=submit]'); p.wait_for_selector('.ax-modal'); p.fill('.ax-modal textarea','create'); p.click('.ax-modal .ax-btn.primary')
    p.wait_for_selector('.ax-modal input[readonly]'); check('초대 링크 한 번 표시', 'demo.invalid' in p.input_value('.ax-modal input[readonly]')); p.click('.ax-modal .ax-btn.primary')
    p.wait_for_selector('.ax-kv'); check('생성 후 상세 이동', 'newmember1' in p.inner_text('.ax-main') or 'NewOne' in p.inner_text('.ax-main'))
    # 4) 신고/사진/설정/감사
    go(p,'reports'); p.wait_for_selector('.ax-table tbody tr'); r0=p.locator('.ax-table tbody tr').count()
    p.locator('.ax-table tbody tr').first.locator('button:has-text("기각")').click(); p.wait_for_selector('.ax-modal'); p.fill('.ax-modal textarea','not abuse'); p.click('.ax-modal .ax-btn.primary'); p.wait_for_function(f"document.querySelectorAll('.ax-table tbody tr').length=={r0-1}")
    check('신고 기각 → 목록에서 제거', True)
    go(p,'photos','.ax-photo'); k0=p.locator('.ax-photo').count(); p.locator('.ax-photo').first.locator('button:has-text("승인")').click(); p.wait_for_selector('.ax-modal'); p.click('.ax-modal .ax-btn.primary'); p.wait_for_function(f"document.querySelectorAll('.ax-photo').length=={k0-1}"); check('사진 승인', True)
    go(p,'settings','.ax-setlist'); check('설정 항목에 적용 범위 표시', p.locator('.ax-scope').count()>=15)
    sw=p.locator('label.ax-set:has-text("점검 모드") input'); sw.check(); p.click('.ax-row.sticky .ax-btn'); p.wait_for_selector('.ax-modal'); okb=p.locator('.ax-modal .ax-btn.danger')
    p.fill('.ax-modal textarea','deploy window'); check('중요 설정은 CONFIRM 입력 필요', okb.is_disabled()); p.fill('.ax-modal input','CONFIRM'); okb.click(); p.wait_for_function("[...document.querySelectorAll('.ax-toast.ok')].some(t=>t.textContent.includes('저장'))"); check('설정 저장', True)
    go(p,'audit')
    try: p.wait_for_selector('.ax-table tbody tr',timeout=6000)
    except Exception:
        print('AUDIT MAIN:',p.inner_text('.ax-main')[:300], errs[:3]); raise
    t=p.inner_text('.ax-main')
    for a in ['member.update','moderation.suspended','member.delete','member.create','report.dismiss','photo.approve','settings.update','admin.password','admin.login']:
        check('감사 로그: '+a, a in t, a)
    p.fill('input[aria-label="작업"]','settings'); p.wait_for_function("document.querySelectorAll('.ax-table tbody tr').length<=2"); check('감사 필터', 'member.delete' not in p.inner_text('.ax-main'))
    # 5) 알림은 정직하게 '미설정'
    go(p,'notifications','form.ax-form'); ins=p.query_selector_all('form.ax-form input'); p.fill('form.ax-form input >> nth=1','제목'); p.fill('form.ax-form textarea','내용'); p.click('form.ax-form button[type=submit]'); p.wait_for_selector('.ax-modal'); p.fill('.ax-modal textarea','notice'); p.click('.ax-modal .ax-btn.danger, .ax-modal .ax-btn.primary')
    p.wait_for_selector('.ax-toast'); check('FCM 미설정을 성공으로 위장하지 않음', 'FCM' in p.inner_text('.ax-toast.error') or p.locator('.ax-toast.error').count()>0)
    # 6) 시스템: 알 수 없는 값은 '확인 불가'
    go(p,'system','.ax-grid'); check('측정 불가 항목은 확인 불가 표시', '확인 불가' in p.inner_text('.ax-main'))
    # 7) 로그아웃 → 보호
    p.click('.ax-profile'); p.click('.ax-pop button:has-text("로그아웃")'); p.wait_for_selector('.ax-login-card'); check('로그아웃 → 로그인', '#/admin-login' in p.url)
    p.evaluate("location.hash='#/admin/members'"); p.wait_for_timeout(500); check('로그아웃 후 직접 주소 접근 차단', p.is_visible('.ax-login-card') and not p.is_visible('.ax-shell'))
    check('JS 오류 없음', not errs, str(errs[:3]))
    b.close()
print('FAILS:',fails); raise SystemExit(1 if fails else 0)
