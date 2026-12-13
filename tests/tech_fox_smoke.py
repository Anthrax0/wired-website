"""Tech Fox integration smoke, using the actual original asset and app CSS."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory=str(ROOT),**kwargs)
    def do_GET(self):
        if self.path == "/fox-smoke":
            html = """<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/wired-layout.css"><link rel="stylesheet" href="/wired-social.css"><link rel="stylesheet" href="/wired-livewire.css"><link rel="stylesheet" href="/wired-tech-fox.css">
<style>body{padding:12px}#lane{width:80%;max-width:500px;display:block}.profile-chat-text{margin:0 0 12px}</style>
<div id="lane"><div id="bubble" class="profile-chat-text tech-fox-chat-text"><p>1</p></div></div>
<script defer src="/wired-tech-fox.js"></script>"""
            self.send_response(200); self.send_header("Content-Type","text/html"); self.end_headers(); self.wfile.write(html.encode())
        else: super().do_GET()
server=ThreadingHTTPServer(("127.0.0.1",0),Handler)
Thread(target=server.serve_forever,daemon=True).start()
Path("test-results").mkdir(exist_ok=True)
with sync_playwright() as p:
    for engine in (p.chromium,p.webkit):
        browser=engine.launch()
        for width in (320,390,1280):
            page=browser.new_page(viewport={"width":width,"height":844},device_scale_factor=1)
            errors=[]
            page.on("pageerror",lambda err:errors.append(str(err)))
            page.goto(f"http://127.0.0.1:{server.server_port}/fox-smoke")
            bubble=page.locator("#bubble")
            bubble.wait_for()
            page.wait_for_selector("#bubble[data-wired-tech-fox-ready]",state="attached")
            def geometry():
                page.wait_for_function("""() => {const e=document.querySelector('#bubble'),c=e.querySelector('canvas');return c && c.width===e.clientWidth && c.height===e.clientHeight}""")
                return bubble.evaluate("""e=>{const c=e.querySelector('canvas'),g=c.getContext('2d'),p=e.querySelector('p'),r=e.getBoundingClientRect(),t=p.getBoundingClientRect();return {w:r.width,h:r.height,cw:c.width,ch:c.height,lane:e.parentElement.clientWidth,emblem:e.querySelector('.wired-tech-fox-emblem').getBoundingClientRect().width,fit:t.left>=r.left-1&&t.right<=r.right+1&&t.top>=r.top-1&&t.bottom<=r.bottom+1,corner:Array.from(g.getImageData(0,0,18,11).data),painted:g.getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v>0)}}""")
            short=geometry()
            assert 58<=short["w"]<=80 and 47<=short["h"]<=75 and short["painted"],short
            for msg in ("Hey!","Are you coming tonight?","A"*200,"A long message that wraps naturally. "*8):
                bubble.locator("p").evaluate("(el,msg)=>el.textContent=msg",msg)
                result=geometry()
                assert result["w"]<=result["lane"]+1 and result["fit"],result
                assert result["corner"]==short["corner"],"Top-left corner changed scale"
                assert result["painted"] and result["emblem"]==short["emblem"]==26
            assert result["h"]>short["h"]
            page.screenshot(path=f"test-results/tech-fox-{engine.name}-{width}.png")
            bubble.evaluate("e=>e.classList.remove('tech-fox-chat-text')")
            page.wait_for_function("()=>!document.querySelector('#bubble canvas')")
            bubble.evaluate("e=>e.classList.add('tech-fox-chat-text')")
            page.wait_for_selector("#bubble[data-wired-tech-fox-ready]",state="attached")
            assert bubble.locator('.wired-tech-fox-emblem').count()==1
            assert not errors,errors
            page.close()
        browser.close()
server.shutdown()
print("Tech Fox: Chromium and WebKit responsive integration passed.")
