from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
with sync_playwright() as p:
    for engine in (p.chromium, p.webkit):
        browser = engine.launch()
        for width in (320,390,1280):
            page = browser.new_page(viewport={"width":width,"height":800})
            page.set_content('<body style="margin:16px;background:#171719"><div id="host" style="max-width:280px"><div id="bubble" class="profile-chat-text toilet-paper-chat-text"><p>A</p></div></div></body>')
            page.add_style_tag(path=root/'styles.css')
            page.add_style_tag(path=root/'wired-toilet-paper.css')
            page.add_script_tag(path=root/'wired-toilet-paper.js')
            bubble = page.locator('#bubble')
            bubble.locator('.wired-toilet-paper-art').wait_for(state='attached')
            def measure():
                return bubble.evaluate("""e=>{const b=e.getBoundingClientRect(),a=e.querySelector('.wired-toilet-paper-art'),dims=n=>{const r=n.getBoundingClientRect();return [r.width,r.height]};return {w:b.width,h:b.height,art:a.children.length,core:dims(a.querySelector('.core')),corners:[...a.querySelectorAll('.tl,.tr,.bl,.br')].map(dims),over:e.scrollWidth>e.clientWidth,text:e.querySelector('p').textContent}}""")
            short=measure()
            assert 43<=short['w']<=56 and short['h']>=44, short
            assert short['art']==9 and short['core']==[15,6], short
            bubble.locator('p').evaluate("(e)=>e.textContent='Well, crap!'")
            medium=measure()
            assert medium['w']>short['w'],medium
            bubble.locator('p').evaluate("(e)=>e.textContent='Long wrapped message without artwork distortion. '.repeat(8)")
            long=measure()
            assert long['h']>medium['h'] and long['w']<=280 and not long['over'],long
            assert short['corners']==medium['corners']==long['corners'] and short['core']==long['core'],long
            bubble.locator('p').evaluate("(e)=>e.textContent='x'.repeat(250)")
            assert not measure()['over'],measure()
            page.screenshot(path=f'test-results/toilet-paper-{engine.name}-{width}.png')
            bubble.evaluate("(e)=>e.classList.remove('toilet-paper-chat-text')")
            bubble.locator('.wired-toilet-paper-art').wait_for(state='detached')
            page.close()
        browser.close()
