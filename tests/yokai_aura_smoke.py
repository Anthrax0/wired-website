"""Check the real aura assets on representative live-rendered card markup."""
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
out = root / "aura-previews"
out.mkdir(exist_ok=True)
css = (root / "styles.css").read_text()
aura_css = (root / "wired-yokai-auras.css").read_text()
js = (root / "wired-yokai-auras.js").read_text()
index = (root / "index.html").read_text()
assert "wired-yokai-auras.css?v=4" in index
assert "wired-yokai-auras.js?v=4" in index
paths = {
    ("nekomata", 1): "assets/yokai/nekomata-stage-1.gif",
    ("nekomata", 15): "assets/nekomata-stage-2-clean-animation.gif",
    ("nekomata", 45): "assets/nekomata-stage-3-stable-fire.gif",
    ("nekomata", 90): "assets/nekomata-stage-4.gif",
    ("nurikabe", 99): "assets/yokai/nurikabe-stage-4.gif",
    ("oni", 45): "assets/yokai/oni.GIF",
    ("tengu", 45): "assets/yokai/tengu.GIF",
    ("onryo", 45): "assets/yokai/onryō.GIF",
    ("yuki-onna", 45): "assets/yokai/yuki-onna.GIF",
    ("kappa", 45): "assets/yokai/kappa-stage-3-transparent.gif",
}
def portrait(slug, level):
    path = root / paths[(slug, level)]
    assert path.is_file(), path
    return path.as_uri()
samples = [("nekomata", 1, "spirit"), ("nekomata", 15, "spirit"), ("nekomata", 45, "fire"), ("nekomata", 90, "fire"), ("nurikabe", 99, "earth"), ("oni", 45, "fire"), ("tengu", 45, "lightning"), ("onryo", 45, "shadow"), ("yuki-onna", 45, "ice"), ("kappa", 45, "water")]
def card(i, slug, level):
    return f'<article class="pet-card" data-owned-yokai="{i}"><span class="pet-level">LVL {level}</span><div class="pet-creature yokai-owned-art yokai-motion yokai-{slug}"><img class="yokai-portrait-image" src="{portrait(slug, level)}"></div></article>'
with sync_playwright() as p:
    for engine in ("chromium", "webkit"):
        browser = getattr(p, engine).launch()
        page = browser.new_page(viewport={"width":390,"height":844}, device_scale_factor=1)
        page.goto((root / "index.html").as_uri().replace("index.html","wired-yokai-auras.css"))
        page.set_content('<body style="background:#111;color:white"><main id="view" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">' + ''.join(card(i,s,l) for i,(s,l,_) in enumerate(samples)) + '</main></body>')
        page.add_style_tag(content=css)
        page.add_style_tag(content=aura_css)
        page.add_script_tag(content=js)
        page.wait_for_function("document.querySelectorAll('[data-wired-aura]').length === 10")
        for i,(slug,level,expected) in enumerate(samples):
            art=page.locator("[data-wired-aura]").nth(i)
            assert art.get_attribute("data-wired-aura")==expected
            assert art.get_attribute("data-wired-aura-stage")==str(4 if level>=90 else 3 if level>=45 else 2 if level>=15 else 1)
            art.scroll_into_view_if_needed()
            page.wait_for_function("(el)=>el.dataset.wiredFlow === 'active'", arg=art.element_handle())
            assert art.locator("canvas.wired-aura-fluid").count()==1
            assert art.evaluate("(el)=>getComputedStyle(el.querySelector('canvas')).zIndex")=="0"
            assert art.evaluate("(el)=>getComputedStyle(el.querySelector('canvas')).pointerEvents")=="none"
            expected_opacity = 1 if level>=90 else .94 if level>=45 else .74 if level>=15 else .55
            assert abs(float(art.evaluate("(el)=>getComputedStyle(el.querySelector('canvas')).opacity")) - expected_opacity) < .01
            assert art.evaluate("(el)=>getComputedStyle(el,'::after').visibility")=="hidden"
            assert art.evaluate("""(el)=>{
                const c=el.querySelector('canvas'),w=c.width,h=c.height;
                const d=c.getContext('2d').getImageData(0,0,w,h).data;
                const alpha=(x,y)=>d[(y*w+x)*4+3];
                for(let x=0;x<w;x++)if(alpha(x,0)||alpha(x,h-1))return false;
                for(let y=0;y<h;y++)if(alpha(0,y)||alpha(w-1,y))return false;
                return d.some((v,i)=>i%4===3&&v>20);
            }"""), "Aura must have visible energy and fully transparent edges"
            assert art.evaluate("(el)=>getComputedStyle(el,'::after').pointerEvents")=="none"
            assert art.evaluate("(el)=>getComputedStyle(el.querySelector('img')).zIndex")=="1"
            assert art.evaluate("(el)=>getComputedStyle(el,'::after').zIndex")=="0"
            assert art.evaluate("(el)=>el.querySelector('img').getAttribute('src')")==portrait(slug,level)
        page.wait_for_function("Array.from(document.images).every(img => img.complete && img.naturalWidth > 0)")
        page.locator("[data-wired-aura]").first.scroll_into_view_if_needed()
        sample=page.locator("canvas.wired-aura-fluid").first
        start=sample.evaluate("(c)=>c.toDataURL()")
        page.wait_for_function("([c,frame])=>c.toDataURL()!==frame", arg=[sample.element_handle(),start])
        page.screenshot(path=str(out / f"{engine}-mobile.png"), full_page=True, animations="allow")
        page.evaluate("document.querySelector('.pet-level').textContent='LVL 99'")
        page.wait_for_function("document.querySelector('[data-wired-aura]').dataset.wiredAuraStage === '4'")
        page.evaluate("""document.querySelector('#view').insertAdjacentHTML('beforeend','<section class="profile-yokai-card yokai-motion yokai-nekomata"><div class="profile-yokai-art"><img class="yokai-portrait-image"></div><div class="profile-yokai-info"><p>Nekomata · Level 45</p></div></section>')""")
        page.wait_for_function("document.querySelector('.profile-yokai-art').dataset.wiredAuraStage === '3'")
        page.evaluate("""document.querySelector('#view').insertAdjacentHTML('beforeend','<div class="pet-adopt-art yokai-motion yokai-kappa"><img class="yokai-portrait-image"></div>')""")
        page.wait_for_function("document.querySelector('.pet-adopt-art').dataset.wiredAura === 'water'")
        page.emulate_media(reduced_motion="reduce")
        sample.scroll_into_view_if_needed()
        page.wait_for_function("matchMedia('(prefers-reduced-motion: reduce)').matches")
        page.wait_for_function("document.querySelector('[data-wired-aura]').dataset.wiredMotion === 'still'")
        still=sample.evaluate("(c)=>c.toDataURL()")
        page.wait_for_timeout(300)
        assert sample.evaluate("(c)=>c.toDataURL()")==still
        page.emulate_media(reduced_motion="no-preference")
        page.wait_for_function("!matchMedia('(prefers-reduced-motion: reduce)').matches")
        page.wait_for_function("document.querySelector('[data-wired-aura]').dataset.wiredMotion === 'animated'")
        page.wait_for_function("([c,frame])=>c.toDataURL()!==frame", arg=[sample.element_handle(),still])
        browser.close()
