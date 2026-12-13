"""Pink Pig responsive smoke, with original frame and real app styles."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[1]
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory=str(ROOT),**kwargs)
    def do_GET(self):
        if self.path == "/pig-smoke":
            html = """<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/wired-layout.css"><link rel="stylesheet" href="/wired-social.css"><link rel="stylesheet" href="/wired-livewire.css"><link rel="stylesheet" href="/wired-pink-pig.css">
<style>body{padding:12px}#lane{width:80%;max-width:500px;display:block}.profile-chat-text{margin:0 0 12px}</style>
<div id="lane"><div id="bubble" class="profile-chat-text pink-pig-chat-text"><p>I</p></div></div>
<script defer src="/wired-pink-pig.js"></script>"""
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
            page.goto(f"http://127.0.0.1:{server.server_port}/pig-smoke")
            bubble=page.locator("#bubble")
            page.wait_for_selector("#bubble[data-wired-pink-pig-ready]",state="attached")
            def geometry():
                page.wait_for_function("""() => {const e=document.querySelector('#bubble'),c=e.querySelector('canvas');return c && c.width===e.clientWidth && c.height===e.clientHeight}""")
                return bubble.evaluate("""e=>{const c=e.querySelector('canvas'),g=c.getContext('2d'),p=e.querySelector('p'),r=e.getBoundingClientRect(),t=p.getBoundingClientRect();return {w:r.width,h:r.height,cw:c.width,ch:c.height,lane:e.parentElement.clientWidth,fit:t.left>=r.left-1&&t.right<=r.right+1&&t.top>=r.top-1&&t.bottom<=r.bottom+1,corner:Array.from(g.getImageData(0,0,30,28).data),right:Array.from(g.getImageData(c.width-30,0,30,28).data),clean:Array.from(g.getImageData(c.width-27,0,4,3).data).every((v,i)=>i%4!==3||v===0),painted:g.getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v>0),count:e.querySelectorAll('canvas').length}}""")
            short=geometry()
            assert 66<=short["w"]<=69 and 58<=short["h"]<=65 and short["painted"] and short["clean"],short
            for msg in ("Hey!","Anyone want to hang out tonight?","A"*200,"Hey, everyone!\\nI'm bringing my dog along.\\nSee you later!","A long message that wraps naturally. "*8):
                bubble.locator("p").evaluate("(el,msg)=>el.textContent=msg",msg)
                result=geometry()
                assert result["w"]<=result["lane"]+1 and result["fit"] and result["count"]==1,result
                assert result["corner"]==short["corner"] and result["right"]==short["right"] and result["clean"],"Fixed ears or transparent pixels changed"
                assert result["painted"]
            assert result["h"]>short["h"]
            page.goto(f"http://127.0.0.1:{server.server_port}/pink-pig-nine-slice-preview.html")
            page.wait_for_function("()=>document.querySelectorAll('.pig.ready').length===5")
            page.screenshot(path=f"test-results/pink-pig-{engine.name}-{width}.png",full_page=True)
            page.goto(f"http://127.0.0.1:{server.server_port}/pig-smoke")
            page.wait_for_selector("#bubble[data-wired-pink-pig-ready]",state="attached")
            bubble.evaluate("e=>e.classList.remove('pink-pig-chat-text')")
            page.wait_for_function("()=>!document.querySelector('#bubble canvas')")
            bubble.evaluate("e=>e.classList.add('pink-pig-chat-text')")
            page.wait_for_selector("#bubble[data-wired-pink-pig-ready]",state="attached")
            assert bubble.locator('canvas').count()==1
            assert not errors,errors
            page.close()
        browser.close()
server.shutdown()
print("Pink Pig: Chromium and WebKit responsive integration passed.")
