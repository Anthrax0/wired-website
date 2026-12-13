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
            page.goto(f"http://127.0.0.1:{server.server_port}/green-iguana-nine-slice-preview.html")
            page.wait_for_function("()=>document.querySelectorAll('.iguana.ready').length===5")
            single=page.locator("#single")
            g=single.bounding_box()
            assert 67<=g["width"]<=69 and 43<=g["height"]<=45,g
            page.screenshot(path=f"test-results/green-iguana-{engine.name}-{width}.png",full_page=True)
            page.locator("#message").fill("I")
            page.wait_for_function("()=>{const e=document.querySelector('#custom'),c=e.querySelector('canvas');return c&&c.width===e.clientWidth&&c.height===e.clientHeight}")
            fixed=page.locator("#custom").evaluate("e=>Array.from(e.querySelector('canvas').getContext('2d').getImageData(0,0,28,22).data)")
            right_fixed=page.locator("#custom").evaluate("e=>{const c=e.querySelector('canvas');return Array.from(c.getContext('2d').getImageData(c.width-30,0,28,22).data)}")
            def corners():
                return page.locator("#custom").evaluate("e=>{const c=e.querySelector('canvas'),g=c.getContext('2d');return [[0,0,28,22],[c.width-23,0,23,22],[0,c.height-20,28,20],[c.width-23,c.height-20,23,20]].map(a=>Array.from(g.getImageData(...a).data))}")
            fixed_limbs=corners()
            for msg in ("I","Hey!","Anyone want to hang out tonight?","First line\\nSecond line","A"*220):
                page.locator("#message").fill(msg)
                page.wait_for_function("()=>{const e=document.querySelector('#custom'),c=e.querySelector('canvas');return c&&c.width===e.clientWidth&&c.height===e.clientHeight}")
                v=page.locator("#custom").evaluate("e=>{const t=e.querySelector('p').getBoundingClientRect(),r=e.getBoundingClientRect();return {width:r.width,lane:e.parentElement.clientWidth,fit:t.left>=r.left-1&&t.right<=r.right+1&&t.top>=r.top-1&&t.bottom<=r.bottom+1}}")
                assert v["width"]<=v["lane"]+1 and v["fit"],v
                assert page.locator("#custom").evaluate("e=>Array.from(e.querySelector('canvas').getContext('2d').getImageData(0,0,28,22).data)")==fixed,"Fixed head changed during resize"
                assert page.locator("#custom").evaluate("e=>{const c=e.querySelector('canvas');return Array.from(c.getContext('2d').getImageData(c.width-30,0,28,22).data)}")==right_fixed,"Fixed tail changed during resize"
                assert corners()==fixed_limbs,"A fixed limb corner changed during resize"
            page.locator("#width").evaluate("e=>{e.value=40;e.dispatchEvent(new Event('input'))}")
            page.wait_for_function("()=>{const e=document.querySelector('#custom'),c=e.querySelector('canvas');return c&&c.width===e.clientWidth&&c.height===e.clientHeight}")
            assert page.locator("#custom").evaluate("e=>e.clientWidth<=e.parentElement.clientWidth+1")
            assert not errors,errors
            page.close()
        browser.close()
server.shutdown()
print("Green Iguana candidate geometry passed; screenshots still require visual review.")
