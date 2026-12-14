from pathlib import Path
from io import BytesIO
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
Path('test-results').mkdir(exist_ok=True)
def check_visible_logos(page, selector, hide_css):
    box=page.locator(selector).bounding_box()
    original=Image.open(BytesIO(page.screenshot())).convert('RGB')
    hide=page.add_style_tag(content=hide_css)
    hidden=Image.open(BytesIO(page.screenshot())).convert('RGB')
    hide.evaluate('e=>e.remove()')
    scale=original.width/page.viewport_size['width']
    for x,y in ((box['x']-2,box['y']-2),(box['x']+box['width']-18,box['y']+box['height']-14)):
        region=tuple(round(v*scale) for v in (x,y,x+20,y+16))
        diff=ImageChops.difference(original.crop(region),hidden.crop(region))
        assert sum(max(pixel)>12 for pixel in diff.getdata())>8, ('Logo not visibly painted',selector,region)
with sync_playwright() as p:
    for engine in (p.chromium,p.webkit):
        browser=engine.launch()
        for width in (320,390,1280):
            page=browser.new_page(viewport={'width':width,'height':850},device_scale_factor=2,java_script_enabled=True)
            page.goto((root/'previews/wired-staff-nine-slice.html').as_uri())
            page.locator('.staff-w').evaluate_all("""async icons=>{await Promise.all(icons.map(i=>i.decode()));return true}""")
            print('Testing preview:',engine.name,width,flush=True)
            def measure(selector):
                return page.locator(selector).evaluate("""e=>{const b=e.getBoundingClientRect(),s=getComputedStyle(e.querySelector('.art')),icons=[...e.querySelectorAll('.staff-w')];return {w:b.width,h:b.height,overflow:e.querySelector('.message').scrollWidth>e.querySelector('.message').clientWidth,slice:s.borderImageSlice,edge:s.borderImageWidth,repeat:s.borderImageRepeat,source:s.borderImageSource,logo:icons.map(i=>{const r=i.getBoundingClientRect();return [r.width,r.height]}),anchors:icons.map(i=>{const r=i.getBoundingClientRect();return i.classList.contains('top-left')?[r.left-b.left,r.top-b.top]:[b.right-r.right,b.bottom-r.bottom]}),loaded:icons.length===2}}""")
            a,b,c,d=[measure('#'+k) for k in 'abcd']
            assert page.locator('.staff-w').count()==8
            assert a['w']<=48 and a['h']>=36,a
            assert b['w']>a['w'] and c['h']>b['h'],(a,b,c)
            assert all(n['slice']=='8 fill' and n['edge']=='8px' and n['repeat']=='stretch' and n['source']==a['source'] and not n['overflow'] and n['loaded'] and n['logo']==a['logo'] and n['anchors']==[[-2,-2],[-2,-2]] for n in (a,b,c,d)),(a,b,c,d)
            check_visible_logos(page,'#a','#a .staff-w{visibility:hidden!important}')
            page.screenshot(path=f'test-results/staff-{engine.name}-{width}.png',full_page=True)
            page.close()
            live=browser.new_page(viewport={'width':width,'height':850},device_scale_factor=2)
            live.set_content('<body style="margin:16px;background:#171719"><div style="max-width:240px"><div id="small" class="profile-chat-text wired-staff-chat-text"><p>A</p></div><div id="wide" class="profile-chat-text wired-staff-chat-text"><p>Get connected!</p></div><div id="tall" class="profile-chat-text wired-staff-chat-text"><p>This longer message verifies the continuous border and the fixed pair of logos.</p></div><div id="other" class="profile-chat-text wired-staff-livewire-chat-text"><p>A</p></div></div></body>')
            live.add_style_tag(path=root/'styles.css')
            live.add_style_tag(path=root/'wired-original-staff.css')
            def actual(id):
                return live.locator('#'+id).evaluate("""e=>{const b=e.getBoundingClientRect(),a=getComputedStyle(e,'::before'),z=getComputedStyle(e,'::after'),p=e.querySelector('p');return {w:b.width,h:b.height,slice:a.borderImageSlice,edge:a.borderImageWidth,logos:z.backgroundImage,sizes:z.backgroundSize,positions:z.backgroundPosition,overflow:p.scrollWidth>p.clientWidth}}""")
            small,wide,tall=[actual(k) for k in ('small','wide','tall')]
            assert small['w']<=48 and wide['w']>small['w'] and tall['h']>wide['h'], (small['w'],wide['w'],tall['h'])
            assert all(n['slice']=='8 fill' and n['edge']=='8px' and n['sizes'] in ('20px, 20px','20px auto, 20px auto') and n['logos']==small['logos'] and n['logos'].count('data:image/svg+xml,')==2 and not n['overflow'] for n in (small,wide,tall)), [{**n,'logos':n['logos'].count('data:image/svg+xml,')} for n in (small,wide,tall)]
            assert actual('other')['logos']!=small['logos']
            live.locator('#small').evaluate("""async e=>{const urls=[...getComputedStyle(e,'::after').backgroundImage.matchAll(/url\\(\"([^\"]+)\"\\)/g)].map(m=>m[1]);if(urls.length!==2)throw new Error('Expected exactly two CSS logo images');await Promise.all(urls.map(async url=>{const i=new Image();i.src=url;await i.decode();}))}""")
            check_visible_logos(live,'#small',':root body #small.profile-chat-text.wired-staff-chat-text::after{visibility:hidden!important}')
            live.screenshot(path=f'test-results/staff-production-{engine.name}-{width}.png',full_page=True)
            live.close()
        browser.close()
