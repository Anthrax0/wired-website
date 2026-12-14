from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from tempfile import NamedTemporaryFile
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
server=ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
base=f"http://127.0.0.1:{server.server_port}/"
fixture=NamedTemporaryFile(mode="w",suffix=".html",dir=root,delete=False)
fixture.write("""<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="styles.css"><link rel="stylesheet" href="wired-layout.css"><link rel="stylesheet" href="wired-social.css"><link rel="stylesheet" href="wired-livewire.css"><link rel="stylesheet" href="wired-original-staff.css"><link rel="stylesheet" href="wired-anarchy-staff-bubble.css"><body style="margin:16px;background:#171519"><div style="width:80%;max-width:230px"><div class="profile-chat-text wired-staff-anarchy-chat-text" id="a"><p>A</p></div><div class="profile-chat-text wired-staff-anarchy-chat-text" id="b"><p>Get connected!</p></div><div class="profile-chat-text wired-staff-anarchy-chat-text" id="c"><p>This longer message checks that the crimson paint border and original W stay fixed as the bubble grows.</p></div><div class="profile-chat-text wired-staff-chat-text" id="other"><p>A</p></div></div></body>""")
fixture.close()
Path("test-results").mkdir(exist_ok=True)
with sync_playwright() as p:
    for engine in (p.chromium,p.webkit):
        browser=engine.launch()
        for width in (320,390,1280):
            page=browser.new_page(viewport={"width":width,"height":850})
            page.goto(base+Path(fixture.name).name)
            page.evaluate("""async()=>{for(const src of ['assets/profile/wired-staff/anarchy-background-v3.svg','assets/wired-anarchy-w.svg?v=2']){const i=new Image();i.src=src;await i.decode();if(!i.naturalWidth)throw Error(src)}}""")
            data=page.locator(".wired-staff-anarchy-chat-text").evaluate_all("""els=>els.map(e=>{const s=getComputedStyle(e,'::before'),a=getComputedStyle(e,'::after'),r=e.getBoundingClientRect();return {w:r.width,h:r.height,slice:s.borderImageSlice,border:s.borderImageWidth,repeat:s.borderImageRepeat,logo:a.backgroundImage,lw:a.width,lh:a.height,texture:s.backgroundImage,fit:e.querySelector('p').scrollWidth<=e.querySelector('p').clientWidth}})""")
            a,b,c=data
            assert a['w']<=50 and b['w']>a['w'] and c['h']>b['h'],data
            assert all(n['slice']=='12' and n['border']=='9px' and n['repeat']=='stretch' and n['lw']=='19px' and n['lh']=='19px' and 'wired-anarchy-w.svg' in n['logo'] and 'anarchy-background-v3.svg' in n['texture'] and n['fit'] for n in data),data
            assert 'wired-anarchy-w.svg' not in page.locator('#other').evaluate("e=>getComputedStyle(e,'::after').backgroundImage")
            page.screenshot(path=f'test-results/anarchy-production-{engine.name}-{width}.png',full_page=True)
            page.close()
        browser.close()
Path(fixture.name).unlink(missing_ok=True)
server.shutdown()
