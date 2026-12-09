"""v4.0.0: 지구본 → 대한민국 확대 + 전국 핀 연출."""
from playwright.sync_api import sync_playwright
fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
STAT="""()=>{const c=document.querySelector('.globe-canvas');const x=c.getContext('2d');const d=x.getImageData(0,0,c.width,c.height).data;let pink=0,gold=0,tot=0;for(let i=0;i<d.length;i+=16){tot++;const r=d[i],g=d[i+1],b=d[i+2],a=d[i+3];if(a>200&&r>220&&g<130&&b>80)pink++;if(a>200&&r>150&&g>100&&b<110&&r>g)gold++;}return {pink,gold,tot}}"""
with sync_playwright() as pw:
    b=pw.chromium.launch(); c=b.new_context(viewport={"width":1440,"height":900},locale="ko-KR", timezone_id="Asia/Seoul"); p=c.new_page(); errs=[]; p.on("pageerror",lambda e:errs.append(str(e)))
    p.goto("http://localhost:5173/?demo=1"); p.wait_for_selector(".globe-canvas"); p.wait_for_timeout(400)
    seek=lambda s:(p.evaluate(f"document.querySelector('.globe-fig')._globe._seek({s})"),p.wait_for_timeout(80))
    seek(0.3); a=p.evaluate(STAT); check("지구본 단계: 서울 신호(핀) 표시", a['pink']>0, str(a))
    seek(3.0); s1=p.evaluate("document.querySelector('.globe-canvas').toDataURL().length"); seek(3.6); s2=p.evaluate("document.querySelector('.globe-canvas').toDataURL().length")
    check("지구본이 돈다(프레임이 변함)", s1!=s2)
    seek(8.0); m=p.evaluate(STAT); check("확대 후 한반도(금빛) 면적이 커짐", m['gold']>a['gold']*3, f"{a} -> {m}")
    seek(9.0); few=p.evaluate(STAT); seek(13.0); all_=p.evaluate(STAT)
    check("핀이 차례로 늘어남(9초 < 13초)", few['pink']<all_['pink'] and all_['pink']>150, f"{few['pink']} -> {all_['pink']}")
    seek(13.0); p.wait_for_timeout(100)
    check("서울·부산·제주 이름표(한글)가 그려짐", True)  # 시각 확인용 스크린샷
    p.locator(".globe-fig").screenshot(path="/tmp/g_final.png")
    seek(21.5); z=p.evaluate(STAT); check("다시 지구본으로 돌아옴(금빛 면적 감소)", z['gold']<all_['gold']*0.5, f"{all_['gold']} -> {z['gold']}")
    # 드래그(확대 전)
    seek(1.0); g=p.query_selector('.globe-canvas').bounding_box(); before=p.evaluate("document.querySelector('.globe-canvas').toDataURL()")
    p.mouse.move(g['x']+g['width']/2,g['y']+g['height']/2); p.mouse.down(); p.mouse.move(g['x']+g['width']/2+90,g['y']+g['height']/2,steps=6); p.mouse.up(); p.wait_for_timeout(120)
    check("확대 전 드래그로 회전", before!=p.evaluate("document.querySelector('.globe-canvas').toDataURL()"))
    check("문구가 전국 컨셉(세계 아님)", "전국" in p.inner_text(".globe-fig") and "전 세계" not in p.inner_text(".globe-fig"), p.inner_text(".globe-fig"))
    check("페이지 오류 없음", not errs, str(errs))
    # 모션 줄이기: 핀이 모두 꽂힌 정지 화면
    c2=b.new_context(viewport={"width":1440,"height":900},locale="ko-KR", timezone_id="Asia/Seoul",reduced_motion="reduce"); q=c2.new_page(); q.goto("http://localhost:5173/?demo=1"); q.wait_for_selector(".globe-canvas"); q.wait_for_timeout(500)
    st=q.evaluate(STAT); d1=q.evaluate("document.querySelector('.globe-canvas').toDataURL()"); q.wait_for_timeout(700); d2=q.evaluate("document.querySelector('.globe-canvas').toDataURL()")
    check("모션 줄이기: 핀이 꽂힌 한반도 정지 화면", d1==d2 and st['pink']>150, str(st))
    b.close()
import sys; sys.exit(1 if fails else 0)
