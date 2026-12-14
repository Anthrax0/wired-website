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
                return page.locator(selector).evaluate("""e=>{const b=e.getBoundingClientRect(),s=getComputedStyle(e.querySelector('.art')),i=e.querySelector('.staff-w'),r=i.getBoundingClientRect();return {w:b.width,h:b.height,overflow:e.scrollWidth>e.clientWidth,slice:s.borderImageSlice,edge:s.borderImageWidth,repeat:s.borderImageRepeat,source:s.borderImageSource,logo:[r.width,r.height],loaded:i.complete&&i.naturalWidth===120&&i.naturalHeight===91}}""")
            a,b,c,d=[measure('#'+k) for k in 'abcd']
            assert page.locator('.staff-w').count()==4
            assert a['w']<=48 and a['h']>=36,a
            assert b['w']>a['w'] and c['h']>b['h'],(a,b,c)
            assert all(n['slice']=='8 fill' and n['edge']=='8px' and n['repeat']=='stretch' and n['source']==a['source'] and not n['overflow'] and n['loaded'] and n['logo']==a['logo'] for n in (a,b,c,d)),(a,b,c,d)
            page.screenshot(path=f'test-results/staff-{engine.name}-{width}.png',full_page=True)
            page.close()
        browser.close()
