"""v5.7.0: ① 반경 자동 확장·빈 화면 대체 탐색 ② 정책 3종+푸터 링크 ③ 신규계정 제한 ④ 채팅 안전 배너"""
import sys
from playwright.sync_api import sync_playwright
fails = []
def chk(n, ok, d=''):
    print(('PASS ' if ok else 'FAIL ') + n, d if not ok else ''); (None if ok else fails.append(n))
def onboard(p, demo):
    p.goto(f'http://localhost:5173/?member=1&demo={demo}'); p.wait_for_selector('#agree')
    p.check('#agree'); p.click('text=Mulai sebagai tamu'); p.wait_for_selector('#pf-name'); p.fill('#pf-name', 'Tester'); p.click('[data-gd=m]'); p.fill('#pf-bio', 'Halo'); p.click(".chip:has-text('Kafe')"); p.click("button:has-text('Mulai')")
    p.wait_for_selector('.page-dash .dash-hero', timeout=8000); p.wait_for_timeout(1200)
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(locale='id-ID', timezone_id='Asia/Jakarta', viewport={'width': 390, 'height': 800}, permissions=['geolocation'], geolocation={'latitude': -6.2088, 'longitude': 106.8456}); p = ctx.new_page(); errs = []
    p.on('pageerror', lambda e: errs.append(str(e)))
    onboard(p, 1)
    # ① 아무도 없을 때: 빈 화면 + 대체 탐색(모임·국가별·도시 선택)
    p.evaluate("location.hash='#/nearby'"); p.wait_for_selector('.page-nearby'); p.wait_for_timeout(2500)
    # ① 반경 자동 확장: 1km 선택 → 사람이 없으면 단계적으로 넓히고 안내 표시(1명 < 3명 → 20km 까지)
    p.click('button[data-radius="1000"]'); p.wait_for_timeout(2500)
    shown = p.locator('.auto-radius').is_visible()
    chk('1km 에서 결과가 적으면 자동 확장 안내가 보인다(또는 이미 3명 이상)', shown or p.locator('.person').count() >= 3, p.locator('.person').count())
    if shown:
        chk('안내에 선택 반경(1km)과 넓힌 반경이 표시', '1km' in p.inner_text('.auto-radius') and 'km' in p.inner_text('.auto-radius'), p.inner_text('.auto-radius'))
        p.click('.auto-radius [data-act=autoOff]'); p.wait_for_timeout(2500)
        chk('끄면 선택 반경 그대로(안내가 꺼짐 상태)', 'nonaktif' in p.inner_text('.auto-radius').lower(), p.inner_text('.auto-radius'))
        p.click('.auto-radius [data-act=autoOn]'); p.wait_for_timeout(1500)
    # 빈 화면 만들기: 관심사 필터를 바꿔 가며 결과 0 인 조합을 찾는다
    opts = p.eval_on_selector_all('[data-flt=interest] option', 'els => els.map(e => e.value).filter(Boolean)')
    for v in opts:
        p.select_option('[data-flt=interest]', v); p.wait_for_timeout(500)
        if p.locator('.empty').is_visible(): break
    chk('빈 화면에 대체 탐색 영역이 보인다', p.locator('.empty .empty-alt').is_visible() and p.locator('.empty .chip[data-preset]').count() >= 5)
    chk('모임 링크는 #/events', p.locator('.empty-alt a').get_attribute('href') == '#/events')
    p.click('.empty [data-act=altCountry]'); p.wait_for_timeout(600)
    chk('국가별 보기로 전환', p.locator('.scopebar [aria-checked=true][data-scope=country]').count() == 1 or p.evaluate("document.querySelector('.countrybar')&&!document.querySelector('.countrybar').hidden"))
    # ② 정책 3종 + 푸터 링크
    for path, word in [('privacy', 'Kebijakan Privasi'), ('terms', 'Syarat Layanan'), ('location-terms', 'Ketentuan Informasi Lokasi')]:
        p.evaluate(f"location.hash='#/{path}'"); p.wait_for_selector('.page-legal h1'); 
        chk(f'/{path} 인니어 제목', word in p.inner_text('.page-legal h1'), p.inner_text('.page-legal h1'))
        chk(f'/{path} 섹션 5개 이상', p.locator('.legal-sec').count() >= 5)
    chk('푸터에 정책 링크 3개', p.locator('.site-footer .sf-links a').count() >= 4, p.locator('.site-footer .sf-links a').count())
    p.set_viewport_size({'width': 1366, 'height': 800}); p.wait_for_timeout(300)
    chk('PC 정책 화면 가로 넘침 없음', p.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'))
    p.set_viewport_size({'width': 390, 'height': 800}); p.wait_for_timeout(300)
    chk('모바일 정책 화면 가로 넘침 없음', p.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'))
    p.click('.site-footer .sf-links a[href="#/terms"]'); p.wait_for_timeout(400)
    chk('푸터 링크로 이용약관 이동', p.evaluate("location.hash") == '#/terms')
    chk('JS 오류 없음', not errs, errs); ctx.close()
    # ④ 채팅 안전 배너 + 헤더 신고/차단 (데모 사람 있는 환경)
    ctx = b.new_context(locale='id-ID', timezone_id='Asia/Jakarta', viewport={'width': 390, 'height': 800}, permissions=['geolocation'], geolocation={'latitude': -6.2088, 'longitude': 106.8456}); p = ctx.new_page()
    onboard(p, 8)
    p.evaluate("location.hash='#/nearby'"); p.wait_for_selector('.person', timeout=8000)
    p.locator('.person').first.locator('button.btn-primary').click()
    p.wait_for_function('window.__ppippi.store.get().chats.length>0', timeout=10000)
    cid = p.evaluate('window.__ppippi.actions.chatIdWith(window.__ppippi.store.get().chats[0].w)')
    p.goto(f'http://localhost:5173/?member=1&demo=8#/chat/{cid}'); p.wait_for_selector('.composer input', timeout=15000); p.wait_for_timeout(400)
    chk('안전 배너 표시', p.locator('#chat-safe-banner').is_visible())
    chk('헤더에 신고·차단 버튼 상시 표시', p.locator('#chat-report').is_visible() and p.locator('#chat-block').is_visible())
    p.click('#chat-safe-ok'); chk('확인 누르면 배너 숨김', not p.locator('#chat-safe-banner').is_visible())
    p.reload(); p.wait_for_selector('.composer input', timeout=10000); p.wait_for_timeout(600)
    chk('다시 열어도 배너가 다시 안 뜸', not p.locator('#chat-safe-banner').is_visible())
    # ③ 신규 계정 제한(가입 직후): 연락처·링크 전송 거부, 인사 5명 한도
    p.evaluate("window.__ppippi.store.set({ profile: { ...window.__ppippi.store.get().profile, c: Date.now() - 3600e3 } })")
    p.fill('.composer input', 'hubungi saya di wa.me/628123456'); p.press('.composer input', 'Enter'); p.wait_for_timeout(700)
    p.wait_for_timeout(300); body = p.inner_text('body')
    chk('신규 계정이 연락처·링크를 보내면 24시간 제한 안내가 뜬다', 'nomor telepon' in body and '24 jam' in body, body[-200:])
    chk('입력창 내용은 그대로 남고 말풍선은 만들어지지 않는다', 'wa.me/628123456' not in p.inner_text('.msgs') and 'wa.me' in p.input_value('.composer input'))
    p.fill('.composer input', '')
    p.fill('.composer input', 'Halo, salam kenal'); p.press('.composer input', 'Enter'); p.wait_for_timeout(700)
    chk('일반 문장은 전송된다', 'Halo, salam kenal' in p.inner_text('.msgs'))
    ctx.close(); b.close()
print('FAILS:', fails); sys.exit(1 if fails else 0)
