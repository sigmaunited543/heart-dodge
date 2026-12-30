"""Real headless Chromium smoke test. Requires: pip install playwright; playwright install chromium.
Run: python tests/browser_smoke.py. Telegram SDK is stubbed only for browser CI.
"""
import os,sys,subprocess,tempfile,time,socket,urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
def main():
    with tempfile.TemporaryDirectory() as tmp:
        with socket.socket() as sock:
            sock.bind(("127.0.0.1",0));port=sock.getsockname()[1]
        url=f"http://127.0.0.1:{port}"
        env={**os.environ,"HEART_DB":str(Path(tmp)/"smoke.sqlite3"),"NO_PROXY":"localhost,127.0.0.1","no_proxy":"localhost,127.0.0.1"}
        server=subprocess.Popen([sys.executable,"server.py","--port",str(port)],cwd=ROOT,env=env)
        try:
            for _ in range(50):
                try:
                    with urllib.request.urlopen(url+"/api/status",timeout=.4) as r:
                        if r.status==200:break
                except OSError:time.sleep(.1)
            else:raise RuntimeError("Server startup failed")
            with sync_playwright() as pw:
                args={"headless":True}
                if os.getenv("HEART_CHROMIUM"):args["executable_path"]=os.environ["HEART_CHROMIUM"]
                browser=pw.chromium.launch(**args)
                contexts=[browser.new_context(viewport={"width":1280,"height":900}) for _ in range(2)]
                errors=[]
                pages=[]
                for ctx in contexts:
                    ctx.route("https://telegram.org/js/telegram-web-app.js",lambda r:r.fulfill(status=200,content_type="text/javascript",body="window.Telegram={WebApp:{ready(){},expand(){},initData:''}};"))
                    page=ctx.new_page();page.on("pageerror",lambda e:errors.append(str(e)));page.goto(url+"/webapp/");page.wait_for_function("!document.querySelector('#overlay').classList.contains('hidden')");pages.append(page)
                a,b=pages
                a.get_by_role("button",name="Настройки",exact=False).first.click()
                a.locator("select").first.select_option("en")
                a.get_by_role("button",name="Back",exact=True).click()
                a.get_by_role("button",name="Start game",exact=False).click()
                a.locator(".race-card").first.click()
                a.wait_for_function("s && !paused")
                x=a.evaluate("p.x")
                a.keyboard.down("d");a.wait_for_timeout(500);a.keyboard.up("d")
                assert a.evaluate("p.x")>x+15,"Solo movement failed"
                a.keyboard.press("Escape")
                # Browser accounts from two separate browser contexts.
                a.get_by_role("button",name="Servers",exact=False).first.click()
                a.locator(".server-option").first.click()
                a.wait_for_function("networkActive()")
                token=a.evaluate("netBrowserToken");assert len(token)>20
                b.get_by_role("button",name="Серверы",exact=False).first.click()
                b.locator(".server-option").first.click()
                b.locator(".race-card").first.click()
                b.wait_for_function("networkActive()")
                a.wait_for_function("onlinePlayers().length===1")
                b.wait_for_function("onlinePlayers().length===1")
                x=a.evaluate("s.x")
                a.keyboard.down("d");a.wait_for_timeout(700);a.keyboard.up("d");a.wait_for_timeout(200)
                assert a.evaluate("s.x")>x+15,"Server movement failed"
                a.evaluate("sendNet({type:'state',transition:true,profile:{level:100,gold:999999,x:9000}})")
                a.wait_for_timeout(200);assert a.evaluate("s.level===1 && s.gold===0 && s.x<800")
                a.keyboard.press("Escape");a.get_by_role("button",name="Servers",exact=False).first.click()
                a.locator(".server-option").first.click();a.wait_for_function("networkActive()")
                assert a.evaluate("netBrowserToken")==token
                assert not errors,errors
                browser.close()
            print("PASS real browser: language, offline movement, two online accounts, authoritative movement, reconnection")
        finally:server.terminate();server.wait(timeout=10)
if __name__=="__main__":main()
