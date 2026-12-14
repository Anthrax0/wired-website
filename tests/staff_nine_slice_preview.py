from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
Path('test-results').mkdir(exist_ok=True)
with sync_playwright() as p:
    for engine in (p.chromium,p.webkit):
        browser=engine.launch()
        for width in (320,390,1280):
            page=browser.new_page(viewport={'width':width,'height':850},device_scale_factor=2,java_script_enabled=False)
            page.goto((root/'previews/wired-staff-nine-slice.html').as_uri())
            page.wait_for_timeout(350)
            def measure(selector):
                return page.locator(selector).evaluate("""e=>{const b=e.getBoundingClientRect(),s=getComputedStyle(e.querySelector('.art')),icons=[...e.querySelectorAll('.staff-w')];return {w:b.width,h:b.height,overflow:e.querySelector('.message').scrollWidth>e.querySelector('.message').clientWidth,slice:s.borderImageSlice,edge:s.borderImageWidth,repeat:s.borderImageRepeat,source:s.borderImageSource,logo:icons.map(i=>{const r=i.getBoundingClientRect();return [r.width,r.height]}),anchors:icons.map(i=>{const r=i.getBoundingClientRect();return i.classList.contains('top-left')?[r.left-b.left,r.top-b.top]:[b.right-r.right,b.bottom-r.bottom]}),loaded:icons.length===2&&icons.every(i=>i.complete&&i.naturalWidth===120&&i.naturalHeight===91)}}""")
            a,b,c,d=[measure('#'+k) for k in 'abcd']
            assert page.locator('.staff-w').count()==8
            assert a['w']<=48 and a['h']>=36,a
            assert b['w']>a['w'] and c['h']>b['h'],(a,b,c)
            assert all(n['slice']=='8 fill' and n['edge']=='8px' and n['repeat']=='stretch' and n['source']==a['source'] and not n['overflow'] and n['loaded'] and n['logo']==a['logo'] and n['anchors']==[[-2,-2],[-2,-2]] for n in (a,b,c,d)),(a,b,c,d)
            page.screenshot(path=f'test-results/staff-{engine.name}-{width}.png',full_page=True)
            page.close()
        browser.close()
