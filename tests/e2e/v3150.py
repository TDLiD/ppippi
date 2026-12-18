"""v3.15.0: 앱 설치 버튼 + 알림 켜기."""
from playwright.sync_api import sync_playwright
S="window.__ppippi.store.get()"; fails=[]
def check(n,ok,d=''):
    print(('PASS ' if ok else 'FAIL ')+n, d if not ok else '')
    if not ok: fails.append(n)
with sync_playwright() as pw:
    b=pw.chromium.launch(); ctx=b.new_context(viewport={"width":1280,"height":900},geolocation={"latitude":-6.2088,"longitude":106.8456},permissions=["geolocation","notifications"],locale="ko-KR", timezone_id="Asia/Seoul")
    # 헤드리스 크롬은 알림 권한이 항상 denied → 권한 API 를 모의
    ctx.add_init_script("""(()=>{let perm=sessionStorage.getItem('mp')||'default';const N=function(t,o){window.__notes=(window.__notes||[]);window.__notes.push([t,o&&o.body])};Object.defineProperty(N,'permission',{get:()=>perm});N.requestPermission=async()=>{perm='granted';sessionStorage.setItem('mp',perm);return perm};window.Notification=N;})()""")
    p=ctx.new_page(); errs=[]; p.on("pageerror",lambda e:errs.append(str(e)))
    p.goto("http://localhost:5173/?demo=1&member=1"); p.wait_for_selector("#agree"); p.check("#agree")
    p.click("text=게스트로 시작하기"); p.wait_for_selector("#pf-name"); p.fill("#pf-name","설치"); p.click("[data-gd=m]"); p.click("form button[type=submit]"); p.wait_for_selector("#tabbar",state="visible")
    p.click("#tabbar a[data-tab=profile]"); p.wait_for_selector(".page-profile"); p.evaluate("document.querySelector(\".ptab[data-ptab='set']\")?.click()"); p.wait_for_selector("#app-panel")
    check("설치 불가 환경: 설치 버튼 숨김 + 안내", p.is_hidden("#app-install") and len(p.inner_text("#app-state"))>5)
    # beforeinstallprompt 모의 발생 → 설치 버튼 표시, 클릭 시 prompt() 호출
    p.evaluate("""()=>{const e=new Event('beforeinstallprompt'); e.prompt=()=>{window.__prompted=true;return Promise.resolve()}; e.userChoice=Promise.resolve({outcome:'accepted'}); dispatchEvent(e);}""")
    p.wait_for_selector("#app-install",state="visible",timeout=2000)
    check("beforeinstallprompt → 설치 버튼 표시", True)
    p.click("#app-install"); p.wait_for_timeout(300)
    check("버튼 클릭 → 설치 프롬프트 호출", p.evaluate("window.__prompted===true"))
    check("설치 후 버튼 다시 숨김", p.is_hidden("#app-install"))
    # 알림
    check("알림 초기 상태 off", p.get_attribute("#app-notify","data-state")=="off")
    p.click("#app-notify"); p.wait_for_function("document.querySelector('#app-notify').dataset.state==='on'",timeout=3000)
    check("알림 켜기 → on, 테스트 버튼 표시", p.is_visible("#app-notify-test"))
    p.reload(); p.wait_for_selector("#tabbar",state="visible"); p.click("#tabbar a[data-tab=profile]"); p.wait_for_selector(".page-profile"); p.evaluate("document.querySelector(\".ptab[data-ptab='set']\")?.click()"); p.wait_for_selector("#app-panel")
    check("새로고침 후에도 알림 on 유지", p.get_attribute("#app-notify","data-state")=="on")
    p.click("#app-notify"); p.wait_for_function("document.querySelector('#app-notify').dataset.state==='off'",timeout=3000)
    check("끄기 → off", not p.is_visible("#app-notify-test"))
    # 서비스 워커 등록
    reg=p.evaluate("navigator.serviceWorker.getRegistration().then(r=>!!r)")
    check("서비스 워커 등록됨", reg)
    check("페이지 오류 없음", not errs, str(errs))
    b.close()
print("ALL PASS" if not fails else f"FAILED {fails}")
raise SystemExit(1 if fails else 0)
