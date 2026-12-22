"""Check the real aura assets on representative live-rendered card markup."""
from pathlib import Path
from io import BytesIO
from base64 import b64decode
import re
from PIL import Image
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
out = root / "aura-previews"
out.mkdir(exist_ok=True)
css = (root / "styles.css").read_text()
aura_css = (root / "wired-yokai-auras.css").read_text()
js = (root / "wired-yokai-auras.js").read_text()
art_js = (root / "wired-fire-aura-art.js").read_text()
atlas = Image.open(BytesIO(b64decode(re.search(r'data:image/webp;base64,([A-Za-z0-9+/=]+)', art_js).group(1)))).convert("RGBA")
assert atlas.size == (768, 513)
for i in range(9):
    alpha = atlas.crop((i%3*256,i//3*171,i%3*256+256,i//3*171+171)).getchannel("A")
    assert alpha.getextrema()[0] == 0
    assert sum(alpha.histogram()[80:]) > 100
    assert alpha.histogram()[0] > 100
    assert sum(alpha.histogram()[1:255]) > 100
index = (root / "index.html").read_text()
assert "wired-yokai-auras.css?v=12" in index
assert "wired-yokai-auras.js?v=6" in index
assert "wired-fire-aura-art.js?v=1" in index
# Verify genuine transparent raster energy fields; no opaque backdrop.
layers = re.findall(r'url\("data:image/png;base64,([^"]+)"\)', aura_css)
assert len(layers) == 14 and len(set(layers)) == 14
for encoded in layers:
    im = Image.open(BytesIO(b64decode(encoded))).convert("RGBA")
    alpha = im.getchannel("A")
    assert alpha.getextrema()[0] == 0
    assert all(alpha.getpixel(p) == 0 for p in [(0,0),(im.width-1,0),(0,im.height-1),(im.width-1,im.height-1)])
    assert sum(alpha.histogram()[150:]) > 100, "Energy needs substantial luminous regions, not isolated lines"
    assert alpha.getextrema()[1] >= 125
    assert sum(alpha.histogram()[1:255]) > 1000
assert "drop-shadow(0 0 2px" in aura_css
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
samples = [("nekomata", 1, "spirit"), ("nekomata", 15, "spirit"), ("nekomata", 45, "spirit"), ("nekomata", 90, "spirit"), ("nurikabe", 99, "earth"), ("oni", 45, "fire"), ("tengu", 45, "lightning"), ("onryo", 45, "shadow"), ("yuki-onna", 45, "ice"), ("kappa", 45, "water")]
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
        page.add_script_tag(content=art_js)
        page.add_script_tag(content=js)
        page.wait_for_function("document.querySelectorAll('[data-wired-aura][data-wired-flow=active]').length === 10")
        page.wait_for_function("document.querySelectorAll('[data-wired-art-ready=true]').length === 3")
        for i,(slug,level,expected) in enumerate(samples):
            art=page.locator("[data-wired-aura]").nth(i)
            assert art.get_attribute("data-wired-aura")==expected
            assert art.get_attribute("data-wired-aura-stage")==str(4 if level>=90 else 3 if level>=45 else 2 if level>=15 else 1)
            assert art.evaluate("(el)=>getComputedStyle(el,'::after').backgroundImage.includes('data:image/png')")
            assert art.evaluate("(el)=>getComputedStyle(el,'::after').pointerEvents")=="none"
            assert art.evaluate("(el)=>getComputedStyle(el,'::before').backgroundImage.includes('data:image/png')")
            assert art.evaluate("(el)=>getComputedStyle(el,'::before').visibility === 'hidden' && getComputedStyle(el,'::after').visibility === 'hidden'")
            assert art.evaluate("(el)=>{const c=el.querySelector('.wired-aura-fluid');return c && getComputedStyle(c).zIndex === '0' && getComputedStyle(c).pointerEvents === 'none' && c.width === 360 && c.height === 320 && getComputedStyle(c).objectFit === 'contain'}")
            assert art.evaluate("(el)=>getComputedStyle(el,'::before').pointerEvents")=="none"
            assert art.evaluate("(el)=>getComputedStyle(el.querySelector('img')).zIndex")=="1"
            assert art.evaluate("(el)=>getComputedStyle(el,'::after').zIndex")=="0"
            assert art.evaluate("(el)=>Number(getComputedStyle(el.querySelector('img')).zIndex)>Math.max(Number(getComputedStyle(el,'::before').zIndex),Number(getComputedStyle(el,'::after').zIndex))")
            assert art.evaluate("(el)=>getComputedStyle(el,'::before').zIndex")=="0"
            assert art.evaluate("(el)=>el.querySelector('img').getAttribute('src')")==portrait(slug,level)
        page.wait_for_function("Array.from(document.images).every(img => img.complete && img.naturalWidth > 0)")
        trial = page.locator("[data-wired-art-ready=true] .wired-aura-fluid").first
        trial.scroll_into_view_if_needed()
        assert trial.evaluate("(c)=>{const p=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let bright=0,clear=0;for(let i=0;i<p.length;i+=4){if(p[i]>140&&p[i+3]>60)bright++;if(p[i+3]===0)clear++}return bright>100&&clear>100}")
        initial_art = trial.evaluate("(c)=>c.toDataURL()")
        page.wait_for_function("(before)=>document.querySelector('[data-wired-art-ready=true] .wired-aura-fluid').toDataURL()!==before",arg=initial_art)
        page.locator(".wired-aura-fluid").first.scroll_into_view_if_needed()
        # The active canvas must visibly change internally, not just move as a CSS layer.
        flow = page.locator(".wired-aura-fluid").first
        first_pixels = flow.evaluate("(el)=>el.toDataURL()")
        page.wait_for_function("(start)=>document.querySelector('.wired-aura-fluid').toDataURL() !== start", arg=first_pixels)
        # Test that the generated textures actually render, rather than only checking CSS declarations.
        page.emulate_media(reduced_motion="reduce")
        probe = page.locator("[data-wired-aura]").nth(3)
        probe_style = page.add_style_tag(content="[data-wired-aura] > img,[data-wired-aura] > .wired-aura-contour {visibility:hidden!important}")
        illuminated = Image.open(BytesIO(probe.screenshot())).convert("RGB")
        off_style = page.add_style_tag(content="[data-wired-aura]::before,[data-wired-aura]::after,[data-wired-aura] > .wired-aura-fluid{visibility:hidden!important}")
        unlit = Image.open(BytesIO(probe.screenshot())).convert("RGB")
        from PIL import ImageChops
        changed = ImageChops.difference(illuminated, unlit).convert("L")
        assert sum(changed.histogram()[6:]) > 50, "Rear glow must visibly render"
        off_style.evaluate("(el)=>el.remove()")
        probe_style.evaluate("(el)=>el.remove()")
        page.emulate_media(reduced_motion="no-preference")
        page.screenshot(path=str(out / f"{engine}-mobile.png"), full_page=True, animations="allow")
        page.evaluate("""document.querySelectorAll('[data-wired-aura]').forEach((el,i)=>{el.style.backgroundImage=i%2?'linear-gradient(135deg,#294054,#151923 48%,#4b333b)':'linear-gradient(135deg,#4a394c,#222b34 60%,#2f4944)';el.style.backgroundSize='cover'})""")
        page.screenshot(path=str(out / f"{engine}-background-blend.png"), full_page=True, animations="allow")
        if engine == "chromium":
            frames = []
            for _ in range(24):
                frames.append(Image.open(BytesIO(page.screenshot(full_page=True, animations="allow"))).convert("RGB"))
                page.wait_for_timeout(200)
            frames[0].save(out / "chromium-animated-preview.gif", save_all=True, append_images=frames[1:], duration=260, loop=0, disposal=2)

        page.evaluate("document.querySelector('.pet-level').textContent='LVL 99'")
        page.wait_for_function("document.querySelector('[data-wired-aura]').dataset.wiredAuraStage === '4'")
        page.evaluate("""document.querySelector('#view').insertAdjacentHTML('beforeend','<section class="profile-yokai-card yokai-motion yokai-nekomata"><div class="profile-yokai-art"><img class="yokai-portrait-image"></div><div class="profile-yokai-info"><p>Nekomata · Level 45</p></div></section>')""")
        page.wait_for_function("document.querySelector('.profile-yokai-art').dataset.wiredAuraStage === '3'")
        page.evaluate("""document.querySelector('#view').insertAdjacentHTML('beforeend','<div class="pet-adopt-art yokai-motion yokai-kappa"><img class="yokai-portrait-image"></div>')""")
        page.wait_for_function("document.querySelector('.pet-adopt-art').dataset.wiredAura === 'water'")
        # A same-origin alpha fixture verifies the contour path independently of
        # file:// browser canvas restrictions for externally loaded GIF fixtures.
        page.evaluate("""() => {
            const mask=document.createElement('canvas');mask.width=120;mask.height=120;
            const c=mask.getContext('2d');c.fillStyle='#ddd';
            c.fillRect(26,32,68,45);c.fillRect(30,70,14,35);c.fillRect(76,70,14,35);
            c.beginPath();c.arc(87,29,17,0,Math.PI*2);c.fill();
            const art=document.createElement('div');
            art.className='pet-adopt-art yokai-motion yokai-nekomata';art.id='contour-fixture';
            const img=document.createElement('img');img.className='yokai-portrait-image';img.src=mask.toDataURL();
            art.append(img);document.querySelector('#view').append(art);art.scrollIntoView();
        }""")
        page.wait_for_function("document.querySelector('#contour-fixture').dataset.wiredContour === 'active'")
        contour=page.locator("#contour-fixture .wired-aura-contour")
        assert contour.evaluate("(c)=>getComputedStyle(c).zIndex==='2' && getComputedStyle(c).pointerEvents==='none'")
        assert contour.evaluate("(c)=>{const p=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let lit=0,clear=0;for(let i=3;i<p.length;i+=4){if(p[i]>20)lit++;if(p[i]===0)clear++}return lit>30 && clear>c.width*c.height*.65}")
        first_contour=contour.evaluate("(c)=>c.toDataURL()")
        page.wait_for_function("(before)=>document.querySelector('#contour-fixture canvas.wired-aura-contour').toDataURL()!==before",arg=first_contour)
        page.emulate_media(reduced_motion="reduce")
        page.wait_for_function("matchMedia('(prefers-reduced-motion: reduce)').matches && Array.from(document.querySelectorAll('[data-wired-aura]')).every(el=>el.dataset.wiredMotion==='still')")
        still_contour=contour.evaluate("(c)=>c.toDataURL()")
        still_art=trial.evaluate("(c)=>c.toDataURL()")
        page.wait_for_timeout(250)
        assert contour.evaluate("(c)=>c.toDataURL()")==still_contour
        assert trial.evaluate("(c)=>c.toDataURL()")==still_art
        assert page.locator("[data-wired-aura]").first.evaluate("(el)=>getComputedStyle(el,'::after').animationName")=="none"
        assert page.locator("[data-wired-aura]").first.evaluate("(el)=>getComputedStyle(el,'::before').animationName")=="none"
        page.wait_for_timeout(150)
        still = flow.evaluate("(el)=>el.toDataURL()")
        page.wait_for_timeout(250)
        assert flow.evaluate("(el)=>el.toDataURL()") == still, "Reduced motion must freeze internal flow"
        browser.close()
