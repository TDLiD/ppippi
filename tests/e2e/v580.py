"""v5.8.0: 모임 후기 → 재추천 · 인증 배지(필터·안내·라벨)"""
import sys
from playwright.sync_api import sync_playwright
fails = []
def chk(n, ok, d=''):
    print(('PASS ' if ok else 'FAIL ') + n, d if not ok else ''); (None if ok else fails.append(n))
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(locale='id-ID', timezone_id='Asia/Jakarta', viewport={'width': 390, 'height': 800}, permissions=['geolocation'], geolocation={'latitude': -6.2088, 'longitude': 106.8456}); p = ctx.new_page(); errs = []
    p.on('pageerror', lambda e: errs.append(str(e)))
    p.goto('http://localhost:5173/?member=1&demo=40'); p.wait_for_selector('#agree'); p.check('#agree'); p.click('text=Mulai sebagai tamu'); p.wait_for_selector('#pf-name'); p.fill('#pf-name', 'Tester'); p.click('[data-gd=m]'); p.fill('#pf-bio', 'Halo'); p.click(".chip:has-text('Kafe')"); p.click("button:has-text('Mulai')")
    p.wait_for_selector('.page-dash .dash-hero', timeout=8000); p.wait_for_function('window.__ppippi.store.get().nearby.length>0', timeout=10000)
    # ② 인증 배지: 필터 · 라벨 · (게스트는 안내 없음)
    p.evaluate("location.hash='#/nearby'"); p.wait_for_selector('.person'); p.wait_for_timeout(500)
    total = p.locator('.person').count(); vis = p.locator('.person .vbadge:not([hidden])').count()
    chk('인증한 사람 카드에 글자 배지(✔ 인증)', vis > 0 and 'Terverifikasi' in p.locator('.person .vbadge:not([hidden])').first.inner_text(), (total, vis))
    p.check('[data-flt=verified]'); p.wait_for_timeout(700)
    n = p.locator('.person').count()
    chk('인증된 사람만 필터: 전부 배지가 있다', n > 0 and n == p.locator('.person .vbadge:not([hidden])').count() and n <= total, (n, total))
    p.click('[data-act=fltReset]'); p.wait_for_timeout(500)
    chk('필터 초기화로 다시 전체', p.locator('.person').count() >= n and not p.is_checked('[data-flt=verified]'))
    p.evaluate("window.__ppippi.store.set({ user: { ...window.__ppippi.store.get().user, anonymous: true, phone: '' } })"); p.wait_for_timeout(400)
    chk('게스트(익명)에게는 인증 안내 배너가 뜨지 않는다', not p.locator('.ver-nudge').is_visible())
    p.evaluate("window.__ppippi.store.set({ user: { ...window.__ppippi.store.get().user, anonymous: false, phone: '' } })"); p.wait_for_timeout(400)
    chk('가입 회원(미인증)에게는 안내 배너', p.locator('.ver-nudge').is_visible())
    p.click('.ver-nudge [data-act=nudgeOff]'); chk('닫으면 숨김', not p.locator('.ver-nudge').is_visible())
    p.evaluate("location.hash='#/profile'"); p.wait_for_selector('.phone-perks'); chk('프로필에 인증 혜택 설명', 'Verifikasi ponsel' in p.inner_text('.phone-perks'))
    # ① 모임 후기
    p.evaluate("""window.__ppippi.actions.eventsLoad = async () => ({ noLoc: false, list: [
        { id: 'f1', t: 'Ngopi bareng', p: 'Kafe', at: Date.now() + 5*3600e3, cap: 6, m: 1, h: 'h9', hn: 'Sari', he: 'f01', i: 'cafe', my: '' },
        { id: 'f2', t: 'Jalan pagi', p: 'Taman', at: Date.now() + 6*3600e3, cap: 6, m: 1, h: 'h8', hn: 'Rudi', he: 'm01', i: 'walk', my: '' }],
      ended: [{ id: 'old1', t: 'Ngopi kemarin', p: 'Kafe', at: Date.now() - 20*3600e3, cap: 6, h: 'h9', hn: 'Sari', he: 'f01', i: 'cafe', my: 'ok' },
              { id: 'old2', t: 'Acara saya', p: 'Taman', at: Date.now() - 30*3600e3, cap: 6, h: 'me', hn: 'Tester', he: 'm01', i: 'walk', my: 'host' }] })""")
    p.evaluate("location.hash='#/events'"); p.wait_for_selector('#ev-reviews:not([hidden])', timeout=6000)
    chk('끝난 모임 2건 후기 요청 표시', p.locator('.ev-rv').count() == 2)
    chk('주최한 모임에는 다시 열기', p.locator('.ev-rv[data-id=old2] [data-act=ev-rehost]').count() == 1 and p.locator('.ev-rv[data-id=old1] [data-act=ev-rehost]').count() == 0)
    p.click('.ev-rv[data-id=old1] [data-rv="1"]'); p.wait_for_timeout(400)
    chk('후기를 남기면 그 항목은 사라진다', p.locator('.ev-rv').count() == 1)
    saved = p.evaluate("window.__ppippi.store.get().evRev")
    chk('후기가 기기에 저장(주제·주최자 포함)', saved.get('old1', {}).get('r') == 1 and saved['old1'].get('h') == 'h9' and saved['old1'].get('i') == 'cafe', saved)
    chk('좋았던 주제의 모임에 "후기 기준 추천" 표시', p.locator('.ev-card[data-id=f1] .pill-rec').count() == 1 and p.locator('.ev-card[data-id=f2] .pill-rec').count() == 0)
    order = p.eval_on_selector_all('.ev-card', 'els => els.map(e => e.dataset.id)')
    chk('같은 날이면 추천 모임이 앞', order.index('f1') < order.index('f2'), order)
    p.reload(); p.wait_for_timeout(1200)
    chk('새로고침 후에도 후기 유지', p.evaluate("Object.keys(window.__ppippi.store.get().evRev||{})").count('old1') == 1 if False else 'old1' in (p.evaluate("window.__ppippi.store.get().evRev") or {}))
    chk('JS 오류 없음', not errs, errs)
    b.close()
print('FAILS:', fails); sys.exit(1 if fails else 0)
