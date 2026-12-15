from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright
import os
ROOT = Path(__file__).resolve().parents[1]
os.chdir(ROOT)
out=ROOT/'test-results'
out.mkdir(exist_ok=True)
html='''<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/wired-banana.css"><style>body{margin:16px;background:#17151d}#lane{max-width:500px}.profile-chat-text{font-family:system-ui}</style><div id="lane"><div id="bubble" class="profile-chat-text banana-chat-text"><p>I</p></div></div><script src="/wired-banana.js"></script>'''
server=ThreadingHTTPServer(('127.0.0.1',0),SimpleHTTPRequestHandler)
Thread(target=server.serve_forever,daemon=True).start()
try:
 with sync_playwright() as p:
  for name in ('chromium','webkit'):
   browser=getattr(p,name).launch()
   for viewport in (320,390,1280):
    page=browser.new_page(viewport={'width':viewport,'height':800})
    page.route('**/banana-test',lambda route: route.fulfill(body=html,content_type='text/html'))
    page.goto(f'http://127.0.0.1:{server.server_port}/banana-test')
    bubble=page.locator('#bubble')
    page.wait_for_selector('[data-banana-ready]',state='attached')
    assert bubble.locator('.banana-tile').count()==9
    page.wait_for_function("Array.from(document.querySelectorAll('.banana-tile')).every(e=>getComputedStyle(e).backgroundImage.startsWith('url('))")
    def metrics():
     return bubble.evaluate("""e=>({w:e.clientWidth,h:e.clientHeight,art:[...e.querySelectorAll('.banana-tl,.banana-tr,.banana-bl,.banana-br')].map(x=>[x.offsetWidth,x.offsetHeight]),right:e.getBoundingClientRect().right})""")
    short=metrics()
    assert short['w']<=140 and short['h']>=64,short
    for text in ('Hi!','Hey, how are you doing?','This is a longer message that wraps onto multiple lines without warping. '*5):
     bubble.locator('p').evaluate('(e,t)=>e.textContent=t',text)
     long=metrics()
     assert long['art']==short['art'],(short,long)
     assert long['right']<=viewport,long
    assert long['h']>short['h']
    page.screenshot(path=str(out/f'banana-{name}-{viewport}.png'))
    bubble.evaluate("e=>e.classList.remove('banana-chat-text')")
    page.wait_for_function("!document.querySelector('.wired-banana-art')")
    page.close()
   browser.close()
finally:
 server.shutdown()
