"""모든 경로 × 4 화면 스크린샷 + 반응형 점검 데이터. 사용: python3 tests/perf/shots.py <출력폴더> [화면,...]
 점검: 가로 넘침, 화면 밖으로 삐져나온 요소, 글자 잘림(scrollWidth>clientWidth, 줄임표 제외), 터치 대상 < 32px(터치 화면), 본문 글자 < 11px, 하단 탭바에 가린 마지막 콘텐츠"""
import sys, json, os
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(__file__)); import measure as M
AUDIT = """() => { const vw = innerWidth, vh = innerHeight; const out = { overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth, offscreen: [], clipped: [], tiny: [], smallTap: [], hiddenByTab: 0 };
  const desc = (e) => (e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\\s+/).slice(0, 2).join('.') : '')).slice(0, 60);
  const vis = (e) => { const s = getComputedStyle(e); const b = e.getBoundingClientRect(); return s.visibility !== 'hidden' && s.display !== 'none' && b.width > 0 && b.height > 0 && s.opacity !== '0'; };
  const root = document.querySelector('#app') || document.body; const tabbar = document.querySelector('#tabbar'); const tb = tabbar && !tabbar.hidden ? tabbar.getBoundingClientRect() : null;
  for (const e of root.querySelectorAll('*')) { if (!vis(e)) continue; const b = e.getBoundingClientRect(); const s = getComputedStyle(e);
    if (s.position !== 'fixed' && (b.right > vw + 1 || b.left < -1) && !e.closest('[data-scroll-x],.pl-news-list,.chips-scroll,.scroll-x,svg,canvas')) { let sc = e.parentElement, ok = false; while (sc && sc !== document.body) { const o = getComputedStyle(sc).overflowX; if ((o === 'auto' || o === 'scroll' || o === 'hidden') && sc.getBoundingClientRect().right <= vw + 1) { ok = true; break; } sc = sc.parentElement; } if (!ok && out.offscreen.length < 6) out.offscreen.push(desc(e) + ' r=' + Math.round(b.right)); }
    if (e.children.length === 0 && e.textContent.trim() && e.scrollWidth > e.clientWidth + 2 && s.textOverflow !== 'ellipsis' && s.overflow !== 'visible' && out.clipped.length < 6) out.clipped.push(desc(e));
    if (e.children.length === 0 && e.textContent.trim().length > 1 && parseFloat(s.fontSize) < 11 && out.tiny.length < 6) out.tiny.push(desc(e) + ' ' + s.fontSize);
    if (matchMedia('(pointer: coarse)').matches && /^(A|BUTTON|SELECT|INPUT)$/.test(e.tagName) && (b.height < 32 || b.width < 32) && !(e.tagName === 'INPUT' && /checkbox|radio|hidden/.test(e.type)) && out.smallTap.length < 8) out.smallTap.push(desc(e) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height)); }
  const v = document.querySelector('#view'); if (v && tb) { const last = [...v.querySelectorAll('*')].filter(vis).map((e) => e.getBoundingClientRect().bottom).sort((a, b) => b - a)[0]; const sc = v.scrollHeight > v.clientHeight; out.hiddenByTab = sc ? 0 : Math.max(0, Math.round((last || 0) - tb.top)); }
  return out; }"""
def run(outdir, views):
    os.makedirs(outdir, exist_ok=True); res = {}
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); st = M.onboard(b)
        for vw in views:
            w, h, _ = M.VIEWS[vw]
            for r in M.ROUTES + ['chat/demo-q1']:
                ctx = b.new_context(locale='ko-KR', timezone_id='Asia/Seoul', viewport={'width': w, 'height': h}, storage_state=st, permissions=['geolocation'], geolocation={'latitude': -6.2088, 'longitude': 106.8456}, has_touch=vw in ('phone', 'tablet'), is_mobile=vw == 'phone', reduced_motion='reduce'); p = ctx.new_page()
                p.route('**/*', lambda q: q.abort() if not q.request.url.startswith(M.BASE) else q.continue_())
                try:
                    p.goto(M.BASE + '?member=1&demo=3#/' + r); p.wait_for_function("() => { const v = document.querySelector('#view'); return v && v.children.length > 0 && !v.querySelector('.spinner') && v.innerText.trim().length > 20; }", timeout=15000)
                except Exception: pass
                p.wait_for_timeout(1200); p.add_style_tag(content='*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}'); p.wait_for_timeout(200)
                name = f"{vw}-{r.replace('/', '_')}"; p.screenshot(path=f'{outdir}/{name}.png'); res[name] = p.evaluate(AUDIT); ctx.close()
        b.close()
    json.dump(res, open(f'{outdir}/audit.json', 'w'), indent=1, ensure_ascii=False); return res
if __name__ == '__main__':
    res = run(sys.argv[1], sys.argv[2].split(',') if len(sys.argv) > 2 else list(M.VIEWS))
    for k, v in res.items():
        flags = [f'ovX={v["overflowX"]}'] if v['overflowX'] > 0 else []
        for key in ('offscreen', 'clipped', 'tiny', 'smallTap'):
            if v[key]: flags.append(f'{key}={v[key][:3]}')
        if v['hiddenByTab'] > 0: flags.append(f'tabHides={v["hiddenByTab"]}')
        print(k, 'OK' if not flags else ' | '.join(flags))
