from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*a,**kw): super().__init__(*a,directory=str(root),**kw)
server=ThreadingHTTPServer(("127.0.0.1",0),Handler)
Thread(target=server.serve_forever,daemon=True).start()
Path("test-results").mkdir(exist_ok=True)
with sync_playwright() as p:
    for engine in (p.chromium,p.webkit):
        browser=engine.launch()
        for width in (320,390,1280):
            page=browser.new_page(viewport={"width":width,"height":900})
            errors=[]
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.goto(f"http://127.0.0.1:{server.server_port}/toilet-paper-nine-slice-preview.html")
            page.wait_for_function("()=>document.querySelectorAll('.roll.ready').length===5")
            g=page.locator("#single").bounding_box()
            assert 47<=g["width"]<=49 and 47<=g["height"]<=49,g
            page.screenshot(path=f"test-results/toilet-paper-{engine.name}-{width}.png",full_page=True)
            def geometry():
                page.wait_for_function("()=>{const e=document.querySelector('#custom'),c=e.querySelector('canvas');return c&&c.width===e.clientWidth&&c.height===e.clientHeight}")
                return page.locator("#custom").evaluate("e=>{const c=e.querySelector('canvas'),g=c.getContext('2d'),r=e.getBoundingClientRect(),t=e.querySelector('p').getBoundingClientRect();return {w:r.width,h:r.height,lane:e.parentElement.clientWidth,fit:t.left>=r.left-1&&t.right<=r.right+1&&t.top>=r.top-1&&t.bottom<=r.bottom+1,core:Array.from(g.getImageData(Math.round((c.width-18)/2),2,18,12).data),corners:[[0,0,18,18],[c.width-18,0,18,18],[0,c.height-12,18,12],[c.width-18,c.height-12,18,12]].map(a=>Array.from(g.getImageData(...a).data))}}")
            page.locator("#message").fill("I")
            short=geometry()
            for msg in ("Hey!","Anyone want to hang out tonight?","First line\nSecond line","A"*220):
                page.locator("#message").fill(msg)
                a=geometry()
                assert a["w"]<=a["lane"]+1 and a["fit"],a
                # The cardboard core overlaps the top corners in the smallest roll.
                assert a["core"]==short["core"],"Cardboard opening changed"
                assert a["corners"][2:]==short["corners"][2:],"Bottom corners changed"
            page.locator("#width").evaluate("e=>{e.value=40;e.dispatchEvent(new Event('input'))}")
            assert geometry()["w"]<=geometry()["lane"]+1
            assert not errors,errors
            page.close()
        browser.close()
server.shutdown()
print("Toilet Paper fixed core and responsive geometry passed; visual review required.")
