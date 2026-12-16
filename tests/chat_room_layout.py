from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright
import os,re

root=Path(__file__).resolve().parents[1]
os.chdir(root)
out=root/'test-results'
out.mkdir(exist_ok=True)
links=''.join(re.findall(r'<link[^>]+rel="stylesheet"[^>]+>',(root/'index.html').read_text()))
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+links+'''<div id="view"><section class="chat-window"><header class="chat-window-header"><button class="chat-back">‹</button><div class="chat-window-title"><button id="wiredChatRoomTitle"><span class="chat-window-avatar">W</span><span><strong>A very long chatroom title for narrow phones</strong><small>Public chat · Room info ›</small></span></button></div><div class="chat-window-actions"><details><summary aria-label="Chat Options">⋯</summary><div data-wired-media-menu><button>Room Information</button></div></details></div></header><div class="chat-log" id="chatLog"></div><details class="chat-attachments"><summary>Attachments</summary><button>Photo / GIF</button></details><form class="chat-composer" id="messageForm"><button class="wired-chat-shortcut" data-chat-shortcut="attachments" type="button">+</button><textarea id="messageBody" rows="1"></textarea><button class="wired-chat-send" type="submit">➤</button></form></section></div><script>document.querySelector('#chatLog').innerHTML=Array.from({length:40},(_,i)=>'<article class="message-bubble"><div class="meta">Member</div><p>Message '+i+'</p></article>').join('');</script>'''
server=ThreadingHTTPServer(('127.0.0.1',0),SimpleHTTPRequestHandler)
Thread(target=server.serve_forever,daemon=True).start()
try:
 with sync_playwright() as p:
  for engine in ('chromium','webkit'):
   browser=getattr(p,engine).launch()
   for width in (320,390,768,1280):
    page=browser.new_page(viewport={'width':width,'height':844})
    page.route('**/room-layout-test',lambda route:route.fulfill(body=html,content_type='text/html; charset=utf-8'))
    page.goto(f'http://127.0.0.1:{server.server_port}/room-layout-test')
    assert page.locator('.chat-back').inner_text()=='‹'
    assert page.locator('.wired-chat-send').inner_text()=='➤'
    for community in (False,True):
     page.evaluate("""c=>{document.body.classList.toggle('wired-community-space',c);document.querySelector('.chat-window').classList.toggle('community-chat-window',c)}""",community)
     m=page.evaluate("""()=>{
      const rect=s=>document.querySelector(s).getBoundingClientRect();
      const h=rect('.chat-window-header'),b=rect('.chat-back'),a=rect('.chat-window-actions'),t=rect('.chat-window-title'),l=rect('#chatLog'),f=rect('#messageForm');
      const log=document.querySelector('#chatLog');
      return {header:h.height,row:b.top>=h.top&&b.bottom<=h.bottom&&a.top>=h.top&&a.bottom<=h.bottom&&t.right<=a.left+1,history:l.height,scroll:log.scrollHeight>log.clientHeight,composer:f.top>=l.bottom-1,hidden:getComputedStyle(document.querySelector('.chat-attachments')).display==='none'}
     }""")
     assert m['header']<=75 and m['row'] and m['history']>=100 and m['scroll'] and m['composer'] and m['hidden'],m
     page.locator('.chat-attachments').evaluate('e=>e.open=true')
     assert page.locator('#messageForm').bounding_box()['y']>=page.locator('.chat-attachments').bounding_box()['y']
     page.locator('.chat-attachments').evaluate('e=>e.open=false')
     if width<=600:
      page.locator('.chat-window').evaluate("""e=>{e.classList.add('chat-keyboard-open');e.style.setProperty('--chat-viewport-height','380px');e.style.setProperty('--chat-viewport-top','0px')}""")
      assert page.locator('#messageForm').bounding_box()['y']+page.locator('#messageForm').bounding_box()['height']<=381
      page.locator('.chat-window').evaluate("e=>e.classList.remove('chat-keyboard-open')")
     page.screenshot(path=str(out/f'room-{engine}-{width}-{community}.png'),full_page=True)
    page.close()
   browser.close()
finally:
 server.shutdown()
