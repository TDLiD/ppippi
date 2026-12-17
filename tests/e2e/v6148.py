"""v6.14.8: 시작 감시 — 시작 파일을 못 받거나(404) 문법 오류로 시작이 안 끝나면: 캐시 비우고 1회 새로고침 → 안내 + 새로고침 단추(무한 반복 없음)."""
import os, sys
from playwright.sync_api import sync_playwright
URL = os.environ.get('PPIPPI_URL', 'http://localhost:5173/')
fails = []
def check(n, ok, d=''):
    print(('PASS' if ok else 'FAIL'), n, d if not ok else '')
    if not ok: fails.append(n)
def scenario(b, name, handler, wait_ms):
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='ko-KR', timezone_id='Asia/Seoul')
    ctx.add_init_script('window.__PPIPPI_BOOT_MS = 3000;')
    p = ctx.new_page(); docs = []
    p.on('request', lambda r: docs.append(r.url) if r.resource_type == 'document' else None)
    p.route(lambda u: ('/main.js' in u) or ('/js/app-' in u), handler)
    p.goto(URL); p.wait_for_timeout(wait_ms)
    check(f'[{name}] 1회 새로고침', len(docs) == 2, str(len(docs)))
    check(f'[{name}] 이어서 안내 + 새로고침 단추', p.locator('#boot-reload').count() == 1)
    n = len(docs); p.wait_for_timeout(5000)
    check(f'[{name}] 반복 새로고침 없음', len(docs) == n, f'{len(docs)} vs {n}')
    ctx.close()
with sync_playwright() as pw:
    b = pw.chromium.launch()
    scenario(b, '404', lambda r: r.fulfill(status=404, body='nope'), 9000)
    scenario(b, '문법 오류', lambda r: r.fulfill(status=200, content_type='text/javascript', body='export const x = ;'), 12000)
    b.close()
print('FAILS', fails); sys.exit(1 if fails else 0)
