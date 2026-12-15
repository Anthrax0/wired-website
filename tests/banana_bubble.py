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
    assert short['w']<=76 and 44<=short['h']<=59,short
    for text in ('Hi!','Hey, how are you doing?','This is a longer message that wraps onto multiple lines without warping. '*5):
     bubble.locator('p').evaluate('(e,t)=>e.textContent=t',text)
     long=metrics()
     assert long['art']==short['art'],(short,long)
     assert long['right']<=viewport,long
    assert long['h']>short['h']
    page.screenshot(path=str(out/f'banana-{name}-{viewport}.png'))
    # The actual shop card is narrow; the thumbnail must show all artwork and Hi! on one line.
    page.add_style_tag(url=f'http://127.0.0.1:{server.server_port}/styles.css')
    for card_width in (86, 100, 140):
     page.evaluate("""width => {
      document.querySelector('#shop-preview')?.remove();
      const card=document.createElement('div');card.id='shop-preview';card.className='store-item-art';
      card.style.cssText='box-sizing:border-box;width:'+width+'px;height:91px;padding:4px;display:flex;align-items:center;justify-content:center;overflow:hidden';
      const sample=document.createElement('span');sample.className='wired-bubble-sample profile-chat-text banana-chat-text';sample.textContent='Hi!';card.append(sample);document.body.append(card);
     }""",card_width)
     sample=page.locator('#shop-preview .wired-bubble-sample')
     sample.locator('[aria-hidden=true]').wait_for(state='attached')
     page.wait_for_function("Array.from(document.querySelectorAll('#shop-preview .banana-tile')).every(e=>getComputedStyle(e).backgroundImage.startsWith('url('))")
     thumb=sample.evaluate("""e=>{
      const card=e.parentElement.getBoundingClientRect(),b=e.getBoundingClientRect();
      const pieces=[b,...Array.from(e.querySelectorAll('.banana-tile'),x=>x.getBoundingClientRect())];
      const r=document.createRange();r.selectNodeContents(Array.from(e.childNodes).find(n=>n.nodeType===3));
      const text=Array.from(r.getClientRects()).filter(x=>x.width>0);
      return {width:Math.max(...pieces.map(x=>x.right))-Math.min(...pieces.map(x=>x.left)),
       fits:pieces.every(x=>x.left>=card.left-1&&x.right<=card.right+1&&x.top>=card.top-1&&x.bottom<=card.bottom+1),
       line:text.length,word:e.textContent,transform:getComputedStyle(e).transform};
     }""")
     assert thumb['fits'] and thumb['width']<=82 and thumb['line']==1 and thumb['word']=='Hi!' and thumb['transform']=='none',thumb
    assert bubble.evaluate("e=>getComputedStyle(e).transform")=='none'
    page.screenshot(path=str(out/f'banana-shop-{name}-{viewport}.png'))
    page.locator('#shop-preview').evaluate('e=>e.remove()')
    bubble.evaluate("e=>e.classList.remove('banana-chat-text')")
    page.wait_for_function("!document.querySelector('.wired-banana-art')")
    page.close()
   browser.close()
finally:
 server.shutdown()
