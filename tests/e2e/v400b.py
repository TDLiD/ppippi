"""v4.0.0-B/C: 메시지 안전 점검(보내기 전 확인, 받은 경고+신고) + 맞춤 첫 마디 추천."""
from playwright.sync_api import sync_playwright
S="window.__ppippi.store.get()"; fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
with sync_playwright() as pw:
    b=pw.chromium.launch(); ctx=b.new_context(viewport={"width":1280,"height":900},geolocation={"latitude":-6.2088,"longitude":106.8456},permissions=["geolocation"],locale="ko-KR", timezone_id="Asia/Seoul")
    p=ctx.new_page(); errs=[]; p.on("pageerror",lambda e:errs.append(str(e)))
    p.goto("http://localhost:5173/?demo=1&member=1"); p.wait_for_selector("#agree"); p.check("#agree")
    p.click("text=게스트로 시작하기"); p.wait_for_selector("#pf-name"); p.fill("#pf-name","안전"); p.click("[data-gd=m]")
    for i in ["cafe","food","walk"]:
        p.click(f"#pf-form [data-i={i}], .chips .chip:has-text('카페')") if False else None
    p.click("[data-plan=goal][data-id=cafe]"); p.click("[data-plan=goal][data-id=walk]")
    p.click("form button[type=submit]"); p.wait_for_selector("#tabbar",state="visible")
    p.click("#tabbar a[data-tab=nearby]"); p.wait_for_selector(".person",timeout=10000)
    p.click(".person [data-act=wave]"); p.wait_for_function(f"{S}.chats.length>0",timeout=10000)
    cid=p.evaluate(f"{S}.chats[0].id")
    p.evaluate(f"location.hash='#/chat/{cid}'"); p.wait_for_selector(".composer input")
    n=p.locator(".icebreakers button").count(); check("첫 마디 추천 최대 4개", 1<=n<=4, str(n))
    # 보내기 전 확인: 송금 → 취소하면 안 보내짐
    before=p.locator(".msg.mine").count()
    p.fill(".composer input","급해서 그런데 송금 좀 해줘요"); p.press(".composer input","Enter")
    p.wait_for_selector(".sheet, dialog[open], [role=dialog]",timeout=3000)
    check("송금 문구는 보내기 전 확인창", "확인" in p.inner_text("body"))
    p.keyboard.press("Escape"); p.wait_for_timeout(400)
    check("취소하면 전송 안 됨", p.locator(".msg.mine").count()==before)
    # 평범한 문장은 바로 전송
    p.fill(".composer input","안녕하세요 반가워요"); p.press(".composer input","Enter"); p.wait_for_selector(".msg.mine",timeout=3000)
    check("평범한 문장은 확인 없이 전송", p.locator(".msg.mine").count()==before+1)
    # 받은 메시지 경고
    p.evaluate(f"window.__ppippi.backend._test.say('{cid}','카톡으로 얘기해요 https://x.example')"); p.wait_for_selector(".msg-warn[data-risk=link]",timeout=3000)
    check("외부 유도 수신 → 경고 표시", True)
    p.evaluate(f"window.__ppippi.backend._test.say('{cid}','인증번호 알려주세요')"); p.wait_for_selector(".msg-warn[data-risk=code]",timeout=3000)
    check("인증번호 요구 → 경고 표시", p.locator(".msg-warn").count()==2)
    check("경고에 신고 버튼", p.locator(".msg-warn [data-act=mg-report]").count()==2)
    p.evaluate(f"window.__ppippi.backend._test.say('{cid}','오늘 날씨 좋네요')"); p.wait_for_timeout(500)
    check("평범한 수신 메시지는 경고 없음", p.locator(".msg-warn").count()==2)
    check("페이지 오류 없음", not errs, str(errs))
    b.close()
import sys; sys.exit(1 if fails else 0)
