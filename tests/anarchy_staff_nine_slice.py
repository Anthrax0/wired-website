from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
Path('test-results').mkdir(exist_ok=True)
with sync_playwright() as p:
    for engine in (p.chromium,p.webkit):
        browser=engine.launch()
        for width in (320,390,1280):
            page=browser.new_page(viewport={'width':width,'height':850})
            page.goto((root/'staff-anarchy-nine-slice-preview.html').as_uri())
            page.evaluate("""async()=>{const i=new Image();i.src='assets/profile/wired-staff/anarchy-chat-bubble.svg';await i.decode()}""")
            data=page.locator('.bubble').evaluate_all("""els=>els.map(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e.querySelector('.art'));return {w:r.width,h:r.height,slice:s.borderImageSlice,edge:s.borderImageWidth,repeat:s.borderImageRepeat,overflow:e.scrollWidth>e.clientWidth}})""")
            a,b,c,d=data
            assert a['w']<=44 and b['w']>a['w'] and c['h']>b['h'],data
            assert all(n['slice']=='80' and n['edge']=='8px' and n['repeat']=='repeat' and not n['overflow'] for n in data),data
            page.locator('#msg').fill('A long message for testing width and wrapping')
            page.screenshot(path=f'test-results/anarchy-staff-{engine.name}-{width}.png',full_page=True)
            page.close()
        browser.close()
