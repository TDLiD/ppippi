"""v6.12.4 E2E: 브라우저 모드 관리자에서 서버 필요 작업 → PC PowerShell 명령 안내 창(복사·닫기·ESC), serverBtn 활성화."""
from playwright.sync_api import sync_playwright
fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
with sync_playwright() as pw:
    b=pw.chromium.launch(); ctx=b.new_context(viewport={'width':1200,'height':900},locale='ko-KR',timezone_id='Asia/Seoul'); ctx.grant_permissions(['clipboard-read','clipboard-write'],origin='http://localhost:5173'); p=ctx.new_page(); errs=[]; p.on('pageerror',lambda e:errs.append(str(e)))
    p.goto('http://localhost:5173/?demo=1'); p.wait_for_timeout(600)
    p.evaluate("localStorage.setItem('ppippi-lang','ko')")
    # serverBtn: pc 스펙이 있으면 브라우저 모드에서도 활성, 없으면 기존처럼 비활성
    r=p.evaluate("""async()=>{const m=await import('./src/js/ui/admin/ui.js');const a=m.serverBtn({transport:'browser'},'삭제',()=>{},'danger',{action:'deleteMember',data:{uid:'AbC123_xyz-9'}});const n=m.serverBtn({transport:'browser'},'X',()=>{});const o=m.serverBtn({transport:undefined},'X',()=>{});return [a.disabled,n.disabled,o.disabled]}""")
    check('serverBtn: pc 있음=활성, pc 없음=비활성, 서버 모드=정상', r==[False,True,False], str(r))
    # 버튼 클릭 → 명령 창
    p.evaluate("""async()=>{const m=await import('./src/js/ui/admin/ui.js');const a=m.serverBtn({transport:'browser'},'회원 삭제',()=>{},'danger',{action:'deleteMember',data:{uid:'AbC123_xyz-9'}});a.id='tb';document.body.append(a)}""")
    p.click('#tb'); p.wait_for_selector('.ax-pc',timeout=4000)
    t=p.inner_text('.ax-pc')
    check('제목·안내 문구', 'PC에서 실행할 명령' in t and '키는 PC 밖으로 나가지 않아요' in t, t[:120])
    check('UID 가 채워진 erase-member 명령', 'TARGET_UID="AbC123_xyz-9"' in t and 'npm run erase-member -- --confirm AbC123_xyz-9' in t)
    check('옛 오류 문구 없음', 'PC 스크립트로 처리하세요' not in t)
    check('되돌릴 수 없음 경고', '되돌릴 수 없어요' in t)
    check('복사 버튼 3개(준비·미리보기·실행)', p.locator('.ax-pc .ax-btn:has-text("복사")').count()==3)
    p.locator('.ax-pc .ax-btn:has-text("복사")').nth(2).click(); p.wait_for_timeout(200)
    clip=p.evaluate("navigator.clipboard.readText()"); check('복사 내용 = 실행 명령', clip.strip()=='npm run erase-member -- --confirm AbC123_xyz-9', clip)
    p.keyboard.press('Escape'); p.wait_for_timeout(150); check('ESC 로 닫힘', p.locator('.ax-pc').count()==0)
    # 게스트 정리 / 서버 안내 / 주입 방지
    p.evaluate("""async()=>{const m=await import('./src/js/ui/admin/pc-dialog.js');m.openPcDialog(m.pcSpec('purgeGuests'))}""")
    p.wait_for_selector('.ax-pc'); t=p.inner_text('.ax-pc'); check('게스트 정리 명령', 'npm run purge-guests -- --older-than 0' in t and 'DELETE-<N>-GUESTS' in t)
    p.click('.ax-pc .ax-btn.primary'); check('닫기 버튼', p.locator('.ax-pc').count()==0)
    p.evaluate("""async()=>{const m=await import('./src/js/ui/admin/pc-dialog.js');m.openPcDialog(m.pcSpec('accountAction',{uid:'x"; calc'}))}""")
    p.wait_for_selector('.ax-pc'); t=p.inner_text('.ax-pc'); check('계정 작업: 관리자 서버 안내', 'npm run admin-server' in t and "adminMode" in t)
    p.click('.ax-pc .ax-btn.primary')
    p.evaluate("""async()=>{const m=await import('./src/js/ui/admin/pc-dialog.js');m.openPcDialog(m.pcSpec('deleteMember',{uid:'x"; calc'}))}""")
    p.wait_for_selector('.ax-pc'); t=p.inner_text('.ax-pc'); check('잘못된 UID 는 <UID> 로', '<UID>' in t and 'calc' not in t)
    p.screenshot(path='/tmp/pc-dialog.png')
    check('페이지 오류 없음', not errs, str(errs[:2]))
    b.close()
print('\nFAILS' if fails else '\nALL PASS', fails)
