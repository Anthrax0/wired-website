from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright
import os, re
ROOT = Path(__file__).resolve().parents[1]
os.chdir(ROOT)
source=(ROOT/'app.js').read_text()
assert re.search(r"if\(bubble\)return [^\n]+>Hi!</span>",source)
index=(ROOT/'index.html').read_text()
links=re.findall(r'<link[^>]+rel="stylesheet"[^>]*>',index)
scripts=re.findall(r'<script defer src="wired-[^"]+"></script>',index)
families=['thorn-garden','glitched','emo-kitty','citrus','red-tech','toilet-paper','orange-cat','banana']
cards=''.join(f'<div class="store-item"><div class="store-item-art"><span class="wired-bubble-sample profile-chat-text {family}-chat-text" data-family="{family}">Hi!</span></div></div>' for family in families)
html='<!doctype html><html data-wired-theme="livewire"><meta name="viewport" content="width=device-width,initial-scale=1">'+''.join(links)+''.join(scripts)+'<style>body{margin:0}.store-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:4px}.store-item-art{padding:4px!important;box-sizing:border-box}</style><div id="view"><div class="wired-shop-content"><section class="store-category-section"><div class="store-grid">'+cards+'</div></section></div></div></html>'
server=ThreadingHTTPServer(('127.0.0.1',0),SimpleHTTPRequestHandler)
Thread(target=server.serve_forever,daemon=True).start()
out=ROOT/'test-results'
out.mkdir(exist_ok=True)
try:
 with sync_playwright() as p:
  for name in ('chromium','webkit'):
   browser=getattr(p,name).launch()
   for width in (320,390,1280):
    page=browser.new_page(viewport={'width':width,'height':800})
    page.route('**/shop-preview-test',lambda route:route.fulfill(body=html,content_type='text/html'))
    page.goto(f'http://127.0.0.1:{server.server_port}/shop-preview-test')
    for family in families:
     sample=page.locator(f'[data-family="{family}"]')
     assert sample.evaluate("e=>[...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join('').trim()")=='Hi!'
     m=sample.evaluate("e=>({width:e.getBoundingClientRect().width,parent:e.parentElement.getBoundingClientRect().width,height:e.getBoundingClientRect().height})")
     assert 0<m['width']<=m['parent']+1 and m['height']>0,(family,width,m)
     if width==1280:
      assert m['width']<m['parent']/2,(family,m)
    page.screenshot(path=str(out/f'compact-shop-{name}-{width}.png'))
    page.close()
   browser.close()
finally:
 server.shutdown()
