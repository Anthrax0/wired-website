from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright
import os, re

ROOT = Path(__file__).resolve().parents[1]
os.chdir(ROOT)
out = ROOT / 'test-results'
out.mkdir(exist_ok=True)
index = (ROOT / 'index.html').read_text()
links = ''.join(re.findall(r'<link[^>]+rel="stylesheet"[^>]+>', index))
scripts = ''.join(re.findall(r'<script defer src="wired-[^"]+\.js[^"]*"[^>]*></script>', index))
app = (ROOT / 'app.js').read_text()
# Use the production bubble catalog and shop art renderer rather than inventing mock chat styles.
catalog = re.search(r'const chatBubbleStyles=\[.*?\n\];', app, re.S).group()
renderer = app[app.index('function storeItemArt(item){'):app.index('function equippedCosmeticClass(itemId,kind){')]
helpers = app[app.index('function profileArtworkFamily(item,slot){'):app.index('function storeItemArt(item){')]
# Citrus has a full approved five-piece collection; the other samples use the actual style catalog.
fixture = r"""
const escapeHTML=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const item=(sku)=>({sku,name:sku.replaceAll('-',' ')});
const set={theme_set:true,pieces:['profile-frame','nameplate','profile-banner','profile-background','chat-bubble'].map(x=>item('citrus-'+x))};
const card=(art,kind)=>'<article class="wired-compact-cosmetic store-item" data-shop-kind="'+kind+'"><button class="wired-cosmetic-art-button"><div class="store-item-art">'+art+'</div></button></article>';
document.querySelector('.store-grid').innerHTML=card(storeItemArt(set),'theme-set')+['orange-cat','banana','citrus','watermelon','emo-kitty'].map(x=>card(storeItemArt(item(x+'-chat-bubble')),'chat-bubble')).join('');
document.querySelector('.wired-shop-shelf-track').innerHTML='<button class="wired-shop-shelf-item"><div class="store-item-art">'+storeItemArt(set)+'</div></button>';
const families=['glitched','emo-kitty','thorn-garden','citrus','red-tech','fluffy-dog','neon-punk','crimson-bloom','neon-splatter','watermelon','green-iguana','pink-pig','boneyard','electric-aura','tech-fox'];
const frameCard=(f)=>'<button class="wired-shop-shelf-item"><div class="store-item-art">'+storeItemArt(item(f+'-profile-frame'))+'</div></button>';
document.querySelector('.store-grid').insertAdjacentHTML('beforeend',families.map(f=>card(storeItemArt(item(f+'-profile-frame')),'frame')).join(''));
document.querySelector('#view').insertAdjacentHTML('beforeend','<section class="wired-shop-shelf" id="frame-shelf"><div class="wired-shop-shelf-track">'+families.map(frameCard).join('')+'</div></section>');
const otherSets=['glitched','emo-kitty','thorn-garden'].map(f=>({theme_set:true,pieces:['profile-frame','nameplate','profile-banner','profile-background','chat-bubble'].map(x=>item(f+'-'+x))}));
document.querySelector('.wired-shop-shelf-track').insertAdjacentHTML('beforeend',otherSets.map(s=>'<button class="wired-shop-shelf-item"><div class="store-item-art">'+storeItemArt(s)+'</div></button>').join(''));

"""
html='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">'+links+'<style>body{margin:0}#view{padding:10px}</style><div id="view"><div class="wired-cosmetics-catalog"><div class="store-grid"></div></div><div class="wired-shop-shelf-track"></div></div><script>'+catalog+helpers+renderer+fixture+'</script>'+scripts
server=ThreadingHTTPServer(('127.0.0.1',0),SimpleHTTPRequestHandler)
Thread(target=server.serve_forever,daemon=True).start()
try:
 with sync_playwright() as p:
  for engine in ('chromium','webkit'):
   browser=getattr(p,engine).launch()
   for width in (320,390,768,1280):
    page=browser.new_page(viewport={'width':width,'height':1000})
    page.route('**/shop-preview-test',lambda route: route.fulfill(body=html,content_type='text/html'))
    page.goto(f'http://127.0.0.1:{server.server_port}/shop-preview-test')
    page.wait_for_selector('.wired-theme-set-piece.piece-4')
    page.wait_for_selector('[data-orange-cat-ready]',state='attached')
    page.wait_for_selector('[data-banana-ready]',state='attached')

    # Inspect real visible alpha bounds, not just matching element dimensions.
    page.wait_for_function("document.querySelectorAll('.store-frame-preview[data-frame-preview-ready]').length === document.querySelectorAll('.store-frame-preview').length",timeout=30000)
    assert page.locator('.store-frame-preview').count()==35
    for selector in ('#frame-shelf .store-frame-preview','.wired-theme-set-piece.piece-0 .store-frame-preview','.store-item[data-shop-kind="frame"] .store-frame-preview'):
     samples=page.locator(selector).evaluate_all("""els=>els.map(e=>{
      const c=e.querySelector('canvas'),w=c.width,h=c.height,d=c.getContext('2d').getImageData(0,0,w,h).data;
      let x0=w,y0=h,x1=-1,y1=-1;
      for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(d[(y*w+x)*4+3]>0){x0=Math.min(x,x0);y0=Math.min(y,y0);x1=Math.max(x,x1);y1=Math.max(y,y1)}
      const r=c.getBoundingClientRect();
      return {name:e.getAttribute('aria-label'),width:r.width,height:r.height,visible:Math.max((x1-x0+1)*r.width/w,(y1-y0+1)*r.height/h),alpha:Math.max(x1-x0+1,y1-y0+1),inside:x0>=1&&y0>=1&&x1<w-1&&y1<h-1}
     })""")
     assert samples and all(s['inside'] and 372<=s['alpha']<=380 and abs(s['width']-s['height'])<1 for s in samples),(selector,width,engine,samples)
     # Compare like-sized preview surfaces: catalog and shelf use the same target size, theme-set slots a smaller one.
     if selector.startswith('#frame-shelf') or selector.startswith('.store-item'):
      assert max(s['visible'] for s in samples)-min(s['visible'] for s in samples)<=1.5,(selector,width,engine,samples)

    for grid in page.locator('.wired-theme-set-art').all():
     assert grid.locator('.wired-theme-set-piece').count()==5
     m=grid.evaluate("""e=>{
      const r=e.getBoundingClientRect(),p=e.querySelector('.piece-4').getBoundingClientRect();
      const b=e.querySelector('.wired-bubble-sample').getBoundingClientRect();
      return {height:r.height,width:r.width,row:p.width,fits:b.left>=p.left&&b.right<=p.right&&b.top>=p.top&&b.bottom<=p.bottom}
     }""")
     assert m['height']>=160 and m['row']>=m['width']-2 and m['fits'],m
    for sample in page.locator('.store-item-art > .wired-bubble-sample').all():
     m=sample.evaluate("""e=>{
      const c=e.parentElement.getBoundingClientRect(),r=e.getBoundingClientRect();
      const t=document.createRange();t.selectNodeContents(Array.from(e.childNodes).find(n=>n.nodeType===3));
      return {text:e.textContent,lines:[...t.getClientRects()].filter(x=>x.width>0).length,fit:r.left>=c.left-1&&r.right<=c.right+1,transform:getComputedStyle(e).transform}
     }""")
     assert m['text']=='Hi!' and m['lines']==1 and m['fit'] and m['transform']=='none',m
    page.screenshot(path=str(out/f'shop-{engine}-{width}.png'),full_page=True)
    # Exercise the real preview artwork inside the Livewire Store navigation.
    page.evaluate("""() => {
      document.documentElement.setAttribute('data-wired-theme','livewire');
      const view=document.querySelector('#view');
      const content=document.createElement('div');
      content.className='wired-shop-content';
      const home=document.createElement('div');
      home.className='wired-shop-home';
      home.innerHTML='<div class="wired-shop-category-grid"><button class="wired-shop-category"><span>◎</span><strong>Frames</strong></button><button class="wired-shop-category"><span>▱</span><strong>Chat Bubbles</strong></button></div>';
      const catalog=view.querySelector('.wired-cosmetics-catalog');
      const shelf=view.querySelector('.wired-shop-shelf-track');
      home.append(shelf);
      content.append(home,catalog);
      view.prepend(content);
      view.insertAdjacentHTML('afterbegin','<nav class="wired-shop-tabs"><button aria-pressed="true">Explore</button><button aria-pressed="false">Profile Aesthetics</button><button aria-pressed="false">Yokai</button><button aria-pressed="false">Gifts</button></nav>');
      const card=catalog.querySelector('.wired-compact-cosmetic');
      card.querySelector('button').insertAdjacentHTML('beforeend','<span class="wired-cosmetic-try">Try on</span>');
      card.insertAdjacentHTML('beforeend','<h3>Citrus Set</h3><div class="wired-cosmetic-price">100 pts</div><button class="primary wired-cosmetic-purchase">Purchase</button>');
    }""")
    nav=page.locator('.wired-shop-tabs button').first
    category=page.locator('.wired-shop-category').first
    preview=page.locator('.wired-cosmetic-try')
    assert nav.evaluate("e=>e.getBoundingClientRect().height")>=44
    assert category.evaluate("e=>e.getBoundingClientRect().height")>=44
    assert preview.evaluate("e=>e.getBoundingClientRect().height")>=44
    assert category.evaluate("e=>getComputedStyle(e).borderLeftWidth")=='0px'
    assert preview.evaluate("e=>getComputedStyle(e).borderTopWidth")=='0px'
    assert page.locator('.wired-shop-category-grid').evaluate("e=>getComputedStyle(e).gridTemplateColumns.split(' ').length")==2
    assert page.locator('.wired-cosmetic-purchase').evaluate("e=>e.getBoundingClientRect().height")>=44
    # Test the existing bubble and theme-set art again after the theme switch.
    for grid in page.locator('.wired-theme-set-art').all():
     assert grid.locator('.wired-theme-set-piece').count()==5
     assert grid.evaluate("e=>e.getBoundingClientRect().height")>=160
    page.screenshot(path=str(out/f'shop-livewire-{engine}-{width}.png'),full_page=True)

    page.close()
   browser.close()
finally:
 server.shutdown()
