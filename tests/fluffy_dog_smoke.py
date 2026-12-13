"""Fluffy Dog responsive smoke, with original frame and real app styles."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[1]
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory=str(ROOT),**kwargs)
    def do_GET(self):
        if self.path == "/dog-smoke":
            html = """<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/wired-layout.css"><link rel="stylesheet" href="/wired-social.css"><link rel="stylesheet" href="/wired-livewire.css"><link rel="stylesheet" href="/wired-fluffy-dog.css">
<style>body{padding:12px}#lane{width:80%;max-width:500px;display:block}.profile-chat-text{margin:0 0 12px}</style>
<div id="lane"><div id="bubble" class="profile-chat-text fluffy-dog-chat-text"><p>I</p></div></div>
<script defer src="/wired-fluffy-dog.js"></script>"""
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
            page.goto(f"http://127.0.0.1:{server.server_port}/dog-smoke")
            bubble=page.locator("#bubble")
            page.wait_for_selector("#bubble[data-wired-fluffy-dog-ready]",state="attached")
            def geometry():
                page.wait_for_function("""() => {const e=document.querySelector('#bubble'),c=e.querySelector('canvas');return c && c.width===e.clientWidth && c.height===e.clientHeight}""")
                return bubble.evaluate("""e=>{const c=e.querySelector('canvas'),g=c.getContext('2d'),p=e.querySelector('p'),r=e.getBoundingClientRect(),t=p.getBoundingClientRect();return {w:r.width,h:r.height,cw:c.width,ch:c.height,lane:e.parentElement.clientWidth,fit:t.left>=r.left-1&&t.right<=r.right+1&&t.top>=r.top-1&&t.bottom<=r.bottom+1,corner:Array.from(g.getImageData(0,0,8,10).data),painted:g.getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v>0),count:e.querySelectorAll('canvas').length}}""")
            short=geometry()
            assert 74<=short["w"]<=90 and 65<=short["h"]<=85 and short["painted"],short
            for msg in ("Hey!","Anyone want to hang out tonight?","A"*200,"Hey, everyone!\\nI'm bringing my dog along.\\nSee you later!","A long message that wraps naturally. "*8):
                bubble.locator("p").evaluate("(el,msg)=>el.textContent=msg",msg)
                result=geometry()
                assert result["w"]<=result["lane"]+1 and result["fit"] and result["count"]==1,result
                assert result["corner"]==short["corner"],"Outer fixed corner changed"
                assert result["painted"]
            assert result["h"]>short["h"]
            page.goto(f"http://127.0.0.1:{server.server_port}/fluffy-dog-tag-free-preview.html")
            page.wait_for_function("()=>document.querySelectorAll('[data-wired-fluffy-dog-ready]').length===5")
            page.screenshot(path=f"test-results/fluffy-dog-{engine.name}-{width}.png",full_page=True)
            page.goto(f"http://127.0.0.1:{server.server_port}/dog-smoke")
            page.wait_for_selector("#bubble[data-wired-fluffy-dog-ready]",state="attached")
            bubble.evaluate("e=>e.classList.remove('fluffy-dog-chat-text')")
            page.wait_for_function("()=>!document.querySelector('#bubble canvas')")
            bubble.evaluate("e=>e.classList.add('fluffy-dog-chat-text')")
            page.wait_for_selector("#bubble[data-wired-fluffy-dog-ready]",state="attached")
            assert bubble.locator('canvas').count()==1
            assert not errors,errors
            page.close()
        browser.close()
server.shutdown()
print("Fluffy Dog: Chromium and WebKit responsive integration passed.")
