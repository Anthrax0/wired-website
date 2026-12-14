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
                return page.locator(selector).evaluate("""e=>{const b=e.getBoundingClientRect();return {w:b.width,h:b.height,overflow:e.scrollWidth>e.clientWidth,corners:[...e.querySelectorAll('.tile-0-0,.tile-0-2,.tile-2-0,.tile-2-2')].map(n=>[n.getBoundingClientRect().width,n.getBoundingClientRect().height]),slices:e.querySelectorAll('.tile').length}}""")
            a,b,c=[measure('#'+k) for k in 'abc']
            assert page.locator('.tile-2-2 .staff-w').count()==4
            assert page.locator('.tile-0-0 svg,.tile-0-2 svg,.tile-2-0 svg').count()==0
            logos=page.locator('.staff-w').evaluate_all('els=>els.map(e=>[e.getBoundingClientRect().width,e.getBoundingClientRect().height])')
            assert all(size==[18,13] for size in logos), logos
            assert page.locator('.bubble .tile svg').count()==4, 'Only the bottom-right W may contain original artwork'
            assert page.locator('.tile-1-0 svg,.tile-1-2 svg,.tile-0-1 svg,.tile-2-1 svg,.tile-1-1 svg').count()==0, 'Decorative artwork must never enter expandable regions'
            assert a['w']<=48 and a['h']>=36,a
            assert b['w']>a['w'] and c['h']>b['h'],(a,b,c)
            assert a['corners']==b['corners']==c['corners'] and all(n['slices']==9 and not n['overflow'] for n in (a,b,c)),(a,b,c)
            page.screenshot(path=f'test-results/staff-{engine.name}-{width}.png',full_page=True)
            page.close()
        browser.close()
