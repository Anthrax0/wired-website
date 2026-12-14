"""Audit registered cosmetics using the actual index-loaded styles/renderers and app markup variants.
Does not log into live member accounts or modify cosmetic artwork."""
from pathlib import Path
import re,json,html
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from tempfile import NamedTemporaryFile
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
app=(root/'app.js').read_text()
registry=app.split('const chatBubbleStyles=[',1)[1].split('];',1)[0]
families=[f for f in re.findall(r"family:'([^']+)'",registry) if f!='black-serpent']
css_names={'layout','social','neon','livewire','original-staff','livewire-staff-bubble','anarchy-staff-bubble',*families}
index=(root/'index.html').read_text()
tags=[]
for tag in re.findall(r'<link\b[^>]+>|<script\b[^>]+src="[^"]+"[^>]*></script>',index):
    m=re.search(r'(?:href|src)="([^"?]+)',tag)
    if not m: continue
    name=m.group(1)
    if name=='styles.css' or (name.startswith('wired-') and name.rsplit('.',1)[0][6:] in css_names and name.endswith(('.css','.js'))):
        tags.append(tag)
samples=['A','Hello!','Anyone want to hang out tonight?','A long message that wraps naturally. '*5,'X'*180,'Line one\nLine two\nLine three']
body=[]
for f in families:
    body.append(f'<section data-family="{f}"><h2>{f}</h2>')
    for mode in ['chat','community','store']:
        body.append(f'<div class="audit-lane {mode}" data-mode="{mode}"><small>{mode}</small>')
        for i,msg in enumerate(samples if mode!='store' else ['Hello!']):
            m=html.escape(msg)
            if mode=='store':
                body.append(f'<span class="wired-bubble-sample profile-chat-text {f}-chat-text" data-case="{i}">{m}</span>')
            else:
                body.append(f'<div class="profile-chat-text {f}-chat-text" data-case="{i}"><p>{m}</p></div>')
        body.append('</div>')
    body.append('</section>')
doc='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">'+''.join(tags)+'''<style>body{padding:12px;margin:0;background:#19191d;color:#fff;font:16px system-ui}.audit-lane{width:100%;max-width:280px;min-width:0;margin:12px 0}.audit-lane>.profile-chat-text{margin:6px 0}section{border-bottom:1px solid #555;padding:12px 0}h2{font-size:18px}small{display:block}</style><main id="audit">'''+''.join(body)+'</main>'
fixture=NamedTemporaryFile(mode='w',suffix='.html',dir=root,delete=False,encoding='utf-8')
fixture.write(doc);fixture.close()
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
out=Path('test-results');out.mkdir(exist_ok=True)
findings=[]
with sync_playwright() as p:
    for engine in (p.chromium,p.webkit):
        browser=engine.launch()
        for width in (320,390,1280):
            page=browser.new_page(viewport={'width':width,'height':850},device_scale_factor=1)
            errors=[]
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.goto(f'http://127.0.0.1:{server.server_port}/{Path(fixture.name).name}')
            page.wait_for_timeout(1200)
            metrics=page.locator('section[data-family]').evaluate_all("""sections=>sections.map(s=>({family:s.dataset.family,lanes:[...s.querySelectorAll('.audit-lane')].map(l=>({mode:l.dataset.mode,width:l.clientWidth,cases:[...l.querySelectorAll('.profile-chat-text')].map(e=>{const c=e.querySelector('canvas'),p=e.querySelector('p'),r=e.getBoundingClientRect(),a=getComputedStyle(e),b=getComputedStyle(e,'::before');let painted=null;if(c){try{painted=c.width>0&&c.height>0&&c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((x,i)=>i%4===3&&x>0)}catch{painted=false}}return {w:r.width,h:r.height,client:e.clientWidth,scroll:e.scrollWidth,textFit:!p||p.scrollWidth<=p.clientWidth+1,canvas:!!c,painted,art:!!e.querySelector('.wired-toilet-paper-art'),border:b.borderImageSource,background:a.backgroundImage}})}))}))""")
            for m in metrics:
                f=m['family'];a,b,store=m['lanes']
                def issue(msg):findings.append({'engine':engine.name,'width':width,'family':f,'issue':msg})
                for lane in (a,b,store):
                    for i,x in enumerate(lane['cases']):
                        if x['w']>lane['width']+1 or not x['textFit']:issue(f"{lane['mode']} case {i}: content overflow")
                        if x['canvas'] and not x['painted']:issue(f"{lane['mode']} case {i}: canvas not painted")
                if a['cases'][0]['w']>100:issue('single character width exceeds 100px')
                if a['cases'][3]['h']<=a['cases'][0]['h']:issue('long message failed to grow vertically')
                if any(abs(x['w']-y['w'])>1 or abs(x['h']-y['h'])>1 for x,y in zip(a['cases'],b['cases'])):issue('chat/community fixture geometry mismatch')
                if a['cases'][1]['canvas']!=store['cases'][0]['canvas']:issue('store preview renderer differs from chat')
            if errors:findings.append({'engine':engine.name,'width':width,'issue':'page errors','errors':errors})
            (out/f'audit-{engine.name}-{width}.json').write_text(json.dumps(metrics,indent=2))
            page.close()
        browser.close()
Path(fixture.name).unlink(missing_ok=True)
server.shutdown()
(out/'findings.json').write_text(json.dumps(findings,indent=2))
print(json.dumps(findings,indent=2))
print(f'Audited {len(families)} registered cosmetics in both engines; Black Serpent intentionally skipped. Fixture coverage only.')
assert not findings,f'{len(findings)} consistency findings; see findings.json'
