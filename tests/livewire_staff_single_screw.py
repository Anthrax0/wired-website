from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from tempfile import NamedTemporaryFile
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
Path("test-results").mkdir(exist_ok=True)
server=ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
base=f"http://127.0.0.1:{server.server_port}/"
fixture=NamedTemporaryFile(mode="w",suffix=".html",dir=root,delete=False)
fixture.write("""<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="styles.css"><link rel="stylesheet" href="wired-livewire-staff-bubble.css"><script defer src="wired-livewire-staff-bubble.js"></script><body style="margin:16px;background:#171519"><div id="host" style="max-width:240px"><div id="a" class="profile-chat-text wired-staff-livewire-chat-text"><p>1</p></div><div id="b" class="profile-chat-text wired-staff-livewire-chat-text"><p>Get connected!</p></div><div id="c" class="profile-chat-text wired-staff-livewire-chat-text"><p>A long message to verify the approved frame expands in both dimensions without changing the original vents or corners.</p></div><div id="other" class="profile-chat-text wired-staff-chat-text"><p>1</p></div></div></body>""")
fixture.close()
with sync_playwright() as p:
    for engine in (p.chromium,p.webkit):
        browser=engine.launch()
        for width in (320,390,1280):
            page=browser.new_page(viewport={"width":width,"height":900})
            page.goto(base+"staff-livewire-single-screw-preview.html")
            page.wait_for_function("document.querySelectorAll('.bubble.ready').length === 6")
            sizes=page.locator(".bubble").evaluate_all("""els=>els.map(e=>({w:e.clientWidth,h:e.clientHeight,cw:e.querySelector('canvas').clientWidth,ch:e.querySelector('canvas').clientHeight,overflow:e.scrollWidth>e.clientWidth}))""")
            assert sizes[0]["w"]<=56 and sizes[2]["w"]>sizes[0]["w"],sizes
            assert sizes[4]["h"]>sizes[2]["h"],sizes
            assert all(s["w"]==s["cw"] and s["h"]==s["ch"] and not s["overflow"] for s in sizes),sizes
            assert page.evaluate("cache.master.width===288 && cache.master.height===192")
            assert page.evaluate("""()=>{const m=cache.master,d=m.getContext('2d').getImageData(0,0,m.width,m.height).data;for(let y=0;y<m.height;y++)for(let x=0;x<m.width;x++){const X=Math.min(x+.5,m.width-x-.5)/4,Y=Math.min(y+.5,m.height-y-.5)/4;if(X<1.5||Y<3.4||X+Y<13.8){const i=(y*m.width+x)*4;if(d[i+3]>100&&Math.max(d[i],d[i+1],d[i+2])>100)return false}}return true}"""), "No bright metal protrusions beyond the continuous chamfered frame"

            assert page.evaluate("""()=>{const m=cache.master,d=m.getContext('2d').getImageData(0,0,m.width,m.height).data;for(let x=0;x<m.width;x++){let top=0,bottom=0;for(let y=0;y<8;y++){top+=d[(y*m.width+x)*4+3];bottom+=d[((m.height-1-y)*m.width+x)*4+3]}if(Math.abs(top-bottom)>255)return false}return true}"""), "Lower corners must not extend further than upper corners"
            assert page.evaluate("""()=>{const m=cache.master, d=m.getContext('2d').getImageData(0,0,m.width,m.height).data;for(let i=0;i<d.length;i+=4)if(d[i+3]>128&&d[i]>d[i+1]+12&&d[i]>d[i+2]+12)return false;return true}"""), "Metal frame must contain no red triangular inserts before cables are drawn"
            page.locator("#msg").fill("This is a longer test message that should wrap without changing the corner artwork.")
            page.wait_for_timeout(200)
            assert page.locator("#live").inner_text().startswith("This is a longer")
            page.screenshot(path=f"test-results/livewire-single-screw-{engine.name}-{width}.png",full_page=True)
            page.close()
            live=browser.new_page(viewport={"width":width,"height":900})
            live.goto(base+Path(fixture.name).name)
            live.wait_for_function("document.querySelectorAll('[data-wired-livewire-staff-ready]').length===3")
            a,b,c=live.locator("[data-wired-livewire-staff-ready]").evaluate_all("""els=>els.map(e=>{const c=e.querySelector('canvas');return {w:e.clientWidth,h:e.clientHeight,cw:c.clientWidth,ch:c.clientHeight,overflow:e.querySelector('p').scrollWidth>e.querySelector('p').clientWidth}})""")
            assert a["w"]<=56 and b["w"]>a["w"] and c["h"]>b["h"],(a,b,c)
            assert all(n["w"]==n["cw"] and n["h"]==n["ch"] and not n["overflow"] for n in (a,b,c)),(a,b,c)
            assert live.locator("#other canvas").count()==0
            live.screenshot(path=f"test-results/livewire-production-{engine.name}-{width}.png",full_page=True)
            live.locator("#a").evaluate("e=>e.className='profile-chat-text wired-staff-chat-text'")
            live.wait_for_function("document.querySelector('#a canvas')===null")
            live.close()
        browser.close()

Path(fixture.name).unlink(missing_ok=True)
server.shutdown()
