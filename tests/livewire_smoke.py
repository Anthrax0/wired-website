"""Isolated appearance and staff-art browser smoke test; does not log into production."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread

ROOT = Path(__file__).resolve().parents[1]
class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)
    def do_GET(self):
        if self.path == "/livewire-smoke":
            html = """<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="assets/wired-livewire-w.webp?v=brand-20261222"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/wired-layout.css"><link rel="stylesheet" id="wiredSocialTheme" href="/wired-social.css"><link rel="stylesheet" id="wiredNeonTheme" href="/wired-neon.css" media="not all"><link rel="stylesheet" href="/wired-livewire.css"><script src="/wired-appearance.js"></script><script defer src="/profile-frame-fit.js"></script></head><body><header class="topbar"><a class="brand"><img class="brand-icon" alt=""><img class="brand-wordmark" alt=""><span class="brand-lettering">WIRED</span></a></header><main id="app"><section class="hero" hidden><h1>Welcome</h1></section><section id="view"><section id="wiredHomeFeatured"><div class="wired-community-section-heading"><h2 id="wiredHomeFeaturedHeading">Featured Communities</h2></div></section><h2 id="wiredHomeJoinedHeading"><button id="openYourCommunities">Your Communities ›</button></h2><section id="wiredHomeCommunities"><div class="wired-community-section-heading"><h2><button id="openDiscoverCommunities">Discover Communities ›</button></h2></div></section><div class="amino-community-icon"><img alt="" src="/assets/wired-livewire-w.webp"></div><div class="wired-notification-switch"><button aria-pressed="true">Global</button><button aria-pressed="false">Community</button></div><section class="wired-inbox"><div class="inbox-heading"><h2>Chats</h2></div></section><div class="yokai-sanctuary-choices"><button class="yokai-sanctuary-choice" data-yokai-view="owned"><span class="yokai-choice-symbol" aria-hidden="true">☾</span><strong>My Yokai</strong><span>Visit your bonded companions</span></button></div><button class="wired-shop-category" data-shop-open-kind="frame"><span aria-hidden="true">◎</span><strong>Frames</strong></button><section class="manager-panel"><div class="manager-heading"><h2>Community Manager</h2></div></section><div id="accountSettingsPanel"><h2 class="section-head">Account</h2></div><div class="profile-portrait wired-staff-livewire-frame" style="width:100px;height:100px"><span class="profile-portrait-photo">W</span></div><div class="profile-chat-text wired-staff-livewire-chat-text"><p>White text preview</p></div></section><nav class="tabs"><button class="tab" data-page="home">Home</button><button class="tab" data-page="chats">Chats</button><button class="tab" data-page="pets">Yokai</button><button class="tab" data-page="store">Store</button><button class="tab active" data-page="profile"><span class="me-tab-symbol" aria-hidden="true">✌︎</span><span>Me</span></button></nav></main><dialog id="wiredGlobalMenu"><header class="wired-drawer-header"><form method="dialog"><button aria-label="Close navigation">×</button></form></header><nav class="community-side-links wired-drawer-scroll"><details class="wired-drawer-group" data-drawer-section="account"><summary>Account</summary><div class="wired-drawer-items"></div></details><details class="wired-drawer-group" data-drawer-section="customization"><summary>Customization</summary><div class="wired-drawer-items"></div></details><details class="wired-drawer-group" data-drawer-section="navigation" open><summary>Social</summary><div class="wired-drawer-items"><button aria-current="page" data-wired-drawer-page="home"><span class="wired-drawer-icon" aria-hidden="true">⌂</span>Global Home</button><button data-wired-drawer-page="chats"><span class="wired-drawer-icon" aria-hidden="true">▤</span>My Chats</button></div></details></nav></dialog></body></html>"""
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.end_headers()
            self.wfile.write(html.encode())
        else:
            super().do_GET()
server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/livewire-smoke"
assets = {"assets/wired-livewire-w.webp": (1336,1162), "assets/wired-livewire-wordmark.webp": (1200,696), "assets/profile/wired-staff-livewire/frame.webp": (1024,1024), "assets/profile/wired-staff-livewire/banner.webp": (1500,500), "assets/profile/wired-staff-livewire/nameplate.webp": (900,300), "assets/profile/wired-staff-livewire/background.webp": (1024,1536), "assets/profile/wired-staff-livewire/chat-bubble.webp": (900,420)}
assets["assets/profile/fluffy-dog/frame.webp"] = (512, 512)
Path("test-results").mkdir(exist_ok=True)
with sync_playwright() as p:
    for engine, viewport in [(p.chromium, {"width":1280,"height":800}), (p.webkit, {"width":390,"height":844})]:
        browser = engine.launch()
        page = browser.new_page(viewport=viewport, reduced_motion="reduce")
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(url)
        page.wait_for_selector("html[data-lw-wordmark-ready][data-lw-emblem-ready]", state="attached")
        expect(page.locator("html")).to_have_attribute("data-wired-theme", "livewire")
        # Exercise the production render path for guest and signed-in Home.
        app_source = (ROOT / "app.js").read_text()
        render_prefix = app_source.split("function render(){", 1)[1].split(' if(state.activeThread&&$("backChats")', 1)[0]
        page.evaluate("""prefix => {
            window.state = {page: 'home', user: null};
            window.wiredCommunityOpening = null;
            window.updateCommunityNavigation = () => {};
            window.exerciseHomeHero = new Function(prefix);
        }""", render_prefix)
        page.evaluate("exerciseHomeHero()")
        expect(page.locator("#app > .hero")).to_be_visible()
        page.evaluate("state.user = {id:'test'}; exerciseHomeHero()")
        expect(page.locator("#app > .hero")).to_be_hidden()
        page.evaluate("state.user = null; state.page = 'chats'; exerciseHomeHero()")
        expect(page.locator("#app > .hero")).to_be_hidden()
        page.locator("#app > .hero").evaluate("el => el.remove()")
        # Classic is restored for new and existing devices without losing preferences.
        expect(page.locator("html")).to_have_attribute("data-lw-finish", "classic")
        assert "livewire-rebellion/header.webp" not in page.locator(".topbar").evaluate("el => getComputedStyle(el).backgroundImage")
        classic_titles = page.locator("#wiredHomeFeaturedHeading,#wiredHomeJoinedHeading,#wiredHomeCommunities>.wired-community-section-heading>h2")
        for width in [320, 375, 390, 430, 1280]:
            page.set_viewport_size({"width":width,"height":844})
            nav = page.locator("#app > .tabs .tab").evaluate_all("""els => els.map(el => {
                const r = el.getBoundingClientRect(); return {top:r.top, height:r.height, left:r.left, right:r.right};
            })""")
            assert len(nav) == 5 and max(r["top"] for r in nav) - min(r["top"] for r in nav) < 1, (width, nav)
            assert all(r["height"] >= 44 for r in nav), (width, nav)
            assert all(a["right"] <= b["left"] + 1 for a,b in zip(nav, nav[1:])), (width, nav)
            for edge, trim, height in [("industrial","standard",64),("industrial","heavy",70),("cables","heavy",84),("square","standard",64),("rounded","standard",64)]:
                page.locator("html").evaluate("(el, opts) => {el.dataset.lwEdge=opts[0];el.dataset.lwTrim=opts[1]}", [edge,trim])
                sizes = classic_titles.evaluate_all("""els => els.map(el => {
                    const box=el.getBoundingClientRect(), text=el.querySelector('button')||el;
                    const range=document.createRange();range.selectNodeContents(text);
                    const lines=Array.from(range.getClientRects()).filter(r=>r.width>0);
                    return {width:box.width,height:box.height,font:getComputedStyle(text).fontSize,
                        fits:lines.length>0 && lines.every(r=>r.left>=box.left && r.right<=box.right && r.top>=box.top && r.bottom<=box.bottom),
                        target:!el.querySelector('button')||text.getBoundingClientRect().height>=44};
                })""")
                assert all(s["height"]==height and s["fits"] and s["target"] for s in sizes), (width,edge,trim,sizes)
                assert max(s["width"] for s in sizes)-min(s["width"] for s in sizes)<1, sizes
                assert len({s["font"] for s in sizes})==1, sizes
        page.set_viewport_size(viewport)
        page.locator("html").evaluate("el => {el.dataset.lwEdge='industrial';el.dataset.lwTrim='standard'}")
        page.evaluate("""() => localStorage.setItem('wired.appearance.livewire.v1', JSON.stringify({theme:'livewire',finish:'rebellion',accent:'blue',chat:'dark'}))""")
        page.reload()
        expect(page.locator("html")).to_have_attribute("data-lw-finish", "classic")
        expect(page.locator("html")).to_have_attribute("data-lw-accent", "blue")
        expect(page.locator("html")).to_have_attribute("data-lw-chat", "dark")
        page.locator("#accountSettingsPanel [data-wired-appearance]").click()
        restore_dialog = page.locator("#wiredAppearanceDialog")
        restore_dialog.locator("[data-lw-reset]").click()
        expect(restore_dialog.locator("select[name=finish]")).to_have_value("classic")
        restore_dialog.locator("select[name=finish]").select_option("rebellion")
        restore_dialog.locator("button[type=submit]").click()
        restore_dialog.wait_for(state="detached")
        page.reload()
        expect(page.locator("html")).to_have_attribute("data-lw-finish", "rebellion")
        # Optional Rebellion still renders its artwork and correctly sized titles.
        assert "livewire-rebellion/header.webp" in page.locator(".topbar").evaluate("el => getComputedStyle(el).backgroundImage")
        new_titles = page.locator("#wiredHomeFeaturedHeading,#wiredHomeJoinedHeading,#wiredHomeCommunities h2")
        assert new_titles.evaluate_all("els => els.map(el => Math.round(el.getBoundingClientRect().height))") == [54,54,54]
        assert new_titles.evaluate_all("els => els.every(el => getComputedStyle(el).backgroundImage.includes('livewire-rebellion/section.webp'))")
        # Check actual text glyph bounds against the left metal plate, not just the bar.
        for width in [320, 375, 390, 430, 1280]:
            page.set_viewport_size({"width":width,"height":844})
            title_bounds = new_titles.evaluate_all("""els => els.map(el => {
                const box = el.getBoundingClientRect();
                const text = el.querySelector('button') || el;
                const range = document.createRange();
                range.selectNodeContents(text);
                const lines = Array.from(range.getClientRects()).filter(r => r.width > 0);
                return {height:box.height, font:getComputedStyle(text).fontSize,
                    fits:lines.length > 0 && lines.every(r => r.right <= box.left + box.width * .515 && r.left >= box.left && r.top >= box.top && r.bottom <= box.bottom)};
            })""")
            assert all(t["fits"] and t["height"] == 54 for t in title_bounds), (width, title_bounds)
            assert len({t["font"] for t in title_bounds}) == 1, (width, title_bounds)
        page.set_viewport_size(viewport)
        page.locator("#accountSettingsPanel [data-wired-appearance]").click()
        page.locator("#wiredAppearanceDialog select[name=finish]").select_option("classic")
        page.locator("#wiredAppearanceDialog select[name=theme]").select_option("livewire")
        preview = page.locator(".lw-preview")
        message = preview.locator(".lw-preview-message")
        expect(preview).to_be_visible()
        edge = page.locator("#wiredAppearanceDialog select[name=edge]")
        edge.select_option("industrial")
        expect(preview).to_have_css("border-radius", "2px")
        assert "data:image/svg+xml" in preview.evaluate("el => getComputedStyle(el).borderImageSource")
        expect(preview).to_have_css("border-top-width", "10px")
        trim = page.locator("#wiredAppearanceDialog select[name=trim]")
        trim.select_option("heavy")
        expect(preview).to_have_css("border-top-width", "13px")
        trim.select_option("minimal")
        expect(preview).to_have_css("border-top-width", "7px")
        trim.select_option("standard")
        industrial_rim = preview.evaluate("el => getComputedStyle(el).borderImageSource")
        edge.select_option("cables")
        cable_rim = preview.evaluate("el => getComputedStyle(el).borderImageSource")
        assert "wired-logo-cable-frame.svg" in cable_rim and cable_rim != industrial_rim
        assert page.evaluate("""async () => { const img = new Image(); img.src = '/assets/wired-logo-cable-frame.svg'; await img.decode(); return img.naturalWidth === 196 && img.naturalHeight === 196; }""")
        expect(preview).to_have_css("border-image-repeat", "round")
        expect(preview).to_have_css("border-radius", "16px")
        effects = page.locator("#wiredAppearanceDialog select[name=effects]")
        effects.select_option("off")
        expect(preview).to_have_css("border-image-source", cable_rim)
        effects.select_option("static")
        expect(preview).to_have_css("border-image-source", cable_rim)
        expect(preview).to_have_css("border-top-width", "16px")
        expect(page.locator("#wiredAppearanceDialog")).to_have_css("border-top-width", "16px")
        page.screenshot(path=f"test-results/livewire-cable-frame-{engine.name}.png")
        trim.select_option("heavy")
        expect(preview).to_have_css("border-top-width", "20px")
        trim.select_option("minimal")
        expect(preview).to_have_css("border-top-width", "10px")
        trim.select_option("standard")
        # Frame Thickness follows Frame shape and affects plain frames visibly.
        expect(edge.locator("xpath=../following-sibling::label[1]/select")).to_have_attribute("name", "trim")
        for shape in ["square", "rounded"]:
            edge.select_option(shape)
            for thickness, width in [("minimal", "1px"), ("standard", "2px"), ("heavy", "4px")]:
                trim.select_option(thickness)
                expect(preview).to_have_css("border-top-width", width)
                expect(page.locator("#wiredAppearanceDialog")).to_have_css("border-top-width", width)
        trim.select_option("standard")
        edge.select_option("square")
        expect(preview).to_have_css("border-radius", "0px")
        expect(preview).to_have_css("border-image-source", "none")
        edge.select_option("rounded")
        expect(preview).to_have_css("border-radius", "14px")
        edge.select_option("industrial")
        expect(preview.locator("xpath=following-sibling::label[1]/select")).to_have_attribute("name", "chat")
        expect(preview.locator("xpath=following-sibling::label[2]/select")).to_have_attribute("name", "type")
        expect(page.locator("#wiredAppearanceDialog .lw-actions")).to_have_css("position", "sticky")
        expect(message).to_have_css("background-color", "rgb(32, 34, 38)")
        page.locator("#wiredAppearanceDialog select[name=chat]").select_option("dark")
        expect(message).to_have_css("background-color", "rgb(14, 15, 18)")
        page.locator("#wiredAppearanceDialog select[name=type]").select_option("large")
        expect(message).to_have_css("font-size", "18px")
        page.locator("#wiredAppearanceDialog select[name=chat]").select_option("graphite")
        page.locator("#wiredAppearanceDialog select[name=type]").select_option("normal")
        page.locator("#wiredAppearanceDialog select[name=theme]").select_option("anarchy")
        expect(preview).to_be_hidden()
        page.locator("#wiredAppearanceDialog select[name=theme]").select_option("livewire")
        page.locator("#wiredAppearanceDialog select[name=effects]").select_option("subtle")
        page.locator("#wiredAppearanceDialog button[type=submit]").click()
        page.locator("#wiredAppearanceDialog").wait_for(state="detached")
        page.reload()
        expect(page.locator("html")).to_have_attribute("data-wired-theme", "livewire")
        # Exercise the actual startup markup in both motion settings.
        startup_markup = next(
            line.strip().removeprefix('<section id="view" aria-live="polite">').removesuffix('</section>')
            for line in (ROOT / "index.html").read_text().splitlines()
            if 'class="card wired-boot-status"' in line
        )
        page.locator("#view").evaluate("(el, markup) => el.insertAdjacentHTML('afterbegin', markup)", startup_markup)
        startup = page.get_by_role("status").filter(has_text="Connecting to WIRED")
        indicator = startup.locator(".wired-boot-skeleton")
        expect(indicator).to_have_attribute("aria-hidden", "true")
        expect(indicator.locator("div").first).to_be_hidden()
        expect(indicator).to_have_css("animation-name", "none")
        page.emulate_media(reduced_motion="no-preference")
        expect(indicator).to_have_css("animation-name", "lw-connection-signal")
        page.locator("html").evaluate("(el) => el.dataset.lwEffects = 'off'")
        expect(indicator).to_have_css("animation-name", "none")
        page.locator("html").evaluate("(el) => el.dataset.lwEffects = 'subtle'")
        page.emulate_media(reduced_motion="reduce")
        startup.evaluate("(el) => el.remove()")
        # Livewire cards keep supplied covers and use the approved W fallback without art.
        page.locator("#view").evaluate("""(el) => {
            el.insertAdjacentHTML("beforeend", `
                <article id="smoke-covered-community" class="amino-community-card" style="--community-cover:url('/assets/wired-livewire-w.webp')"></article>
                <article id="smoke-plain-community" class="amino-community-card"></article>
                <article id="smoke-community-tile" class="wired-community-tile" style="--tile-image:url('/assets/wired-livewire-wordmark.webp')"></article>
            `);
        }""")
        for selector, image in [
            ("#smoke-covered-community", "wired-livewire-w.webp"),
            ("#smoke-community-tile", "wired-livewire-wordmark.webp"),
        ]:
            assert image in page.locator(selector).evaluate("(el) => getComputedStyle(el).backgroundImage")
        # Missing covers/icons use the approved WIRED W rather than a blank thumbnail (#271).
        plain_card = page.locator("#smoke-plain-community")
        expect(plain_card).to_have_attribute("style", __import__("re").compile("--lw-card-icon-fallback"))
        plain_background = plain_card.evaluate("(el) => getComputedStyle(el).backgroundImage")
        assert "wired-livewire-w.webp" in plain_background, plain_background
        # A failed cover must leave the community's own icon underneath it.
        page.locator("#view").evaluate("""el => el.insertAdjacentHTML('beforeend', '<article id="broken-community-cover" class="amino-community-card" style="--community-cover:url(/missing-community-cover.jpg)"><div class="amino-community-icon"><img src="/assets/wired-livewire-w.webp"></div></article>')""")
        fallback_card = page.locator("#broken-community-cover")
        expect(fallback_card).to_have_attribute("style", __import__("re").compile("--lw-card-icon-fallback"))
        fallback_layers = fallback_card.evaluate("(el) => getComputedStyle(el).backgroundImage")
        assert "missing-community-cover.jpg" in fallback_layers and "wired-livewire-w.webp" in fallback_layers, fallback_layers
        page.locator("#smoke-covered-community,#smoke-plain-community,#smoke-community-tile,#broken-community-cover").evaluate_all("(cards) => cards.forEach(card => card.remove())")
        # Utility headings are intentionally flat; retain artwork in other theme surfaces.
        for selector in [".inbox-heading", ".manager-heading"]:
            header = page.locator(selector)
            expect(header).to_have_css("background-image", "none")
            expect(header).to_have_css("box-shadow", "none")
        motifs = [page.locator(selector).evaluate("(el)=>getComputedStyle(el).backgroundImage") for selector in [".yokai-sanctuary-choice", ".wired-shop-category"]]
        assert all("data:image/svg+xml" in value for value in motifs), motifs
        assert len(set(motifs)) == 2, motifs
        # The mobile appearance form must remain a single column with usable controls.
        page.locator("#accountSettingsPanel [data-wired-appearance]").click()
        utility_dialog = page.locator("#wiredAppearanceDialog")
        for width in (320, 390, 430):
            page.set_viewport_size({"width": width, "height": 844})
            columns = utility_dialog.locator(".lw-fields:visible").evaluate_all("els => els.map(el => getComputedStyle(el).gridTemplateColumns.split(' ').length)")
            assert columns and all(count == 1 for count in columns), (width, columns)
            for control in utility_dialog.locator(".lw-fields select:visible").all():
                assert control.bounding_box()["height"] >= 44
        page.set_viewport_size(viewport)
        utility_dialog.evaluate("el => el.close()")
        utility_dialog.wait_for(state="detached")
        # Match the three shelf frames, regardless of legacy Anarchy rules.
        frames = page.locator("#wiredHomeFeaturedHeading,#wiredHomeJoinedHeading,#wiredHomeCommunities h2")
        styles = frames.evaluate_all("(els)=>els.map(el=>{const s=getComputedStyle(el);return [s.minHeight,s.borderImageSource,s.borderInlineStartColor,s.borderRadius,s.fontSize]})")
        assert len(styles) == 3 and styles[0] == styles[1] == styles[2], styles
        # Industrial is selected: all three titles must have matching steel border art.
        assert "data:image/svg+xml" in styles[0][1], styles
        assert page.locator(".amino-community-icon img").evaluate("(el)=>getComputedStyle(el).borderTopWidth") == "0px"
        assert page.locator(".amino-community-icon img").evaluate("(el)=>getComputedStyle(el).objectFit") == "cover"
        assert page.locator(".wired-notification-switch [aria-pressed=true]").evaluate("(el)=>getComputedStyle(el).borderTopColor") != page.locator(".wired-notification-switch [aria-pressed=false]").evaluate("(el)=>getComputedStyle(el).borderTopColor")
        drawer = page.locator("#wiredGlobalMenu")
        expect(drawer.locator('[data-drawer-section="customization"] [data-wired-appearance]')).to_have_count(1)
        expect(drawer.locator('[data-drawer-section="account"] [data-wired-appearance]')).to_have_count(0)
        drawer.locator(".wired-drawer-header").evaluate("""el => el.insertAdjacentHTML('afterbegin','<button class="wired-global-menu-brand" type="button" data-wired-drawer-page="home" aria-label="WIRED — Global Home">WIRED</button>')""")
        drawer.evaluate("(el) => el.showModal()")
        logo = drawer.locator(".wired-global-menu-brand")
        logo.focus()
        expect(logo).to_have_css("outline-style", "none")
        expect(logo).to_have_css("border-top-width", "0px")
        menu_header = drawer.locator(".wired-drawer-header")
        header_art = menu_header.evaluate("el => getComputedStyle(el).backgroundImage")
        assert "welcome-distressed.svg" in header_art and "cable-banner.svg" not in header_art, header_art
        expect(drawer.get_by_role("button", name="Close navigation")).to_be_visible()
        page.locator("html").evaluate("el => el.dataset.lwEffects = 'off'")
        assert "welcome-distressed.svg" in menu_header.evaluate("el => getComputedStyle(el).backgroundImage")
        assert "radial-gradient" not in menu_header.evaluate("el => getComputedStyle(el).backgroundImage")
        page.locator("html").evaluate("el => el.dataset.lwEffects = 'subtle'")
        active_link = drawer.locator('[aria-current="page"]')
        other_link = drawer.locator('[data-wired-drawer-page="chats"]')
        assert active_link.evaluate("(el) => getComputedStyle(el).backgroundImage") != other_link.evaluate("(el) => getComputedStyle(el).backgroundImage")
        assert active_link.bounding_box()["height"] >= 44
        drawer_width = drawer.bounding_box()["width"]
        assert 0 < drawer_width <= viewport["width"]
        tab = page.locator(".tab.active")
        page.evaluate("""() => {
            document.querySelector('#app').insertAdjacentHTML('afterbegin',
                '<nav id="communitySectionTabs"><button style="border-bottom: 2px solid red" aria-current="page">Home</button><button>Chats</button></nav>');
        }""")
        community_tab = page.locator('#communitySectionTabs [aria-current="page"]')
        expect(community_tab).to_have_css("border-bottom-color", "rgba(0, 0, 0, 0)")
        for preference, animation in [("no-preference", "lw-signal"), ("reduce", "none")]:
            page.emulate_media(reduced_motion=preference)
            for indicator in (tab, active_link, community_tab):
                # Force layout after changing reduced-motion emulation and
                # retain diagnostics if the actual pseudo-element does not animate.
                try:
                    page.wait_for_function(
                        """([el, animation]) => {
                            el.getBoundingClientRect();
                            return getComputedStyle(el, '::after').animationName === animation;
                        }""",
                        arg=[indicator.element_handle(), animation],
                        timeout=5000,
                    )
                except Exception as exc:
                    state = indicator.evaluate("""el => {
                        const s = getComputedStyle(el, '::after');
                        return {element: el.outerHTML, animation: s.animationName,
                            display: s.display, content: s.content,
                            reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
                            effects: document.documentElement.dataset.lwEffects};
                    }""")
                    raise AssertionError((engine.name, preference, animation, state)) from exc
                if animation == "lw-signal":
                    display, content, height, left, right, bottom = indicator.evaluate("""(el) => {
                        const style = getComputedStyle(el, '::after');
                        return [style.display, style.content, style.height, style.left,
                                style.right, style.bottom];
                    }""")
                    assert display == "block" and content != "none" and height == "3px"
                    expect(indicator).to_have_css("box-shadow", "none")
                    assert (left, right, bottom) == ("0px", "0px", "0px"), (left, right, bottom)
                elif indicator == community_tab:
                    assert "inset" in indicator.evaluate("(el) => getComputedStyle(el).boxShadow")
        drawer.get_by_role("button", name="Close navigation").click()
        expect(drawer).not_to_be_visible()
        for path, dims in assets.items():
            actual = page.evaluate("""async path => { const img=new Image(); img.src='/'+path; await img.decode(); return [img.naturalWidth,img.naturalHeight]; }""",path)
            assert tuple(actual) == dims, (path,actual,dims)
        page.wait_for_selector(".profile-portrait[data-wired-frame-fit]", state="attached")
        page.locator("#view").evaluate("""el => el.insertAdjacentHTML('beforeend',
          '<div class="profile-person" id="fluffy-frame-test"><span class="profile-portrait"><span class="profile-portrait-photo">W</span></span></div>')""")
        fluffy = page.locator("#fluffy-frame-test .profile-portrait")
        portrait_size = "(el) => [el.offsetWidth, el.offsetHeight]"
        before = fluffy.evaluate(portrait_size)
        fluffy.evaluate("el => el.classList.add('fluffy-dog-frame')")
        expect(fluffy).to_have_attribute("data-wired-frame-fit", "")
        assert fluffy.evaluate(portrait_size) == before
        assert "fluffy-dog/frame.webp" in fluffy.evaluate("el => getComputedStyle(el, '::after').backgroundImage")
        page.locator("#fluffy-frame-test").evaluate("el => el.remove()")
        assert page.locator(".wired-staff-livewire-chat-text p").evaluate("(el)=>getComputedStyle(el).color") == "rgb(255, 255, 255)"
        page.locator("#accountSettingsPanel [data-wired-appearance]").click()
        dlg = page.locator("#wiredAppearanceDialog")
        assert dlg.locator("select").count() == 21
        materials = dlg.locator(".lw-group").filter(has_text="Materials & lighting")
        materials.locator("summary").click()
        expect(dlg.locator("select[name=border]")).to_be_hidden()
        materials.locator("summary").click()
        dlg.locator("select[name=border]").select_option("electric")
        expect(page.locator("html")).to_have_attribute("data-lw-border", "electric")
        dlg.locator("select[name=contrast]").select_option("high")
        expect(page.locator("html")).to_have_attribute("data-lw-contrast", "high")
        dlg.locator("select[name=heading]").select_option("plain")
        expect(page.locator("html")).to_have_attribute("data-lw-heading", "plain")
        dlg.locator("select[name=effects]").select_option("flow")
        track = dlg.locator(".lw-current-track")
        expect(track).to_be_hidden()
        page.emulate_media(reduced_motion="no-preference")
        expect(track).to_be_visible()
        expect(track.locator("rect")).to_have_css("animation-name", "lw-current-flow")
        page.emulate_media(reduced_motion="reduce")
        dlg.locator("select[name=border]").select_option("steel")
        dlg.locator("select[name=contrast]").select_option("standard")
        dlg.locator("select[name=heading]").select_option("metal")
        dlg.locator("select[name=effects]").select_option("static")
        page.locator("#view").evaluate("""el => el.insertAdjacentHTML('beforeend',
          '<div id="precision-controls-test"><button class="primary">Continue</button><button class="primary danger">Delete</button></div>')""")
        test_controls = page.locator("#precision-controls-test")
        primary, danger = test_controls.locator("button").all()
        background = "(el) => getComputedStyle(el).backgroundImage"
        standard = primary.evaluate(background)
        destructive = danger.evaluate(background)
        dlg.locator("select[name=controlfinish]").select_option("machined")
        assert primary.evaluate(background) != standard
        assert danger.evaluate(background) == destructive
        heading = page.locator("#wiredHomeFeaturedHeading")
        standard_shadow = heading.evaluate("(el) => getComputedStyle(el).boxShadow")
        dlg.locator("select[name=framefinish]").select_option("cable")
        cable_shadow = heading.evaluate("(el) => getComputedStyle(el).boxShadow")
        dlg.locator("select[name=framefinish]").select_option("rail")
        expect(page.locator("html")).to_have_attribute("data-lw-framefinish", "rail")
        rail_shadow = heading.evaluate("(el) => getComputedStyle(el).boxShadow")
        assert len({standard_shadow, cable_shadow, rail_shadow}) == 3
        dlg.locator("select[name=effects]").select_option("current")
        expect(heading).not_to_have_css("animation-name", "lw-current-rail")
        page.emulate_media(reduced_motion="no-preference")
        expect(heading).to_have_css("animation-name", "lw-current-rail")
        page.emulate_media(reduced_motion="reduce")
        dlg.locator("select[name=effects]").select_option("static")
        dlg.locator("select[name=framefinish]").select_option("standard")
        dlg.locator("select[name=controlfinish]").select_option("standard")
        assert primary.evaluate(background) == standard
        test_controls.evaluate("el => el.remove()")
        for key, value, prop, expected in [
            ("glow", "high", "--lw-glow-radius", "14px"),
            ("trim", "heavy", "--lw-frame-width", "2px"),
            ("backdrop", "muted", "--lw-background-shade", ".65"),
            ("panelopacity", "glass", "--lw-panel-alpha", ".88"),
        ]:
            dlg.locator(f"select[name={key}]").select_option(value)
            expect(page.locator("html")).to_have_attribute(f"data-lw-{key}", value)
            assert page.locator("html").evaluate("(el,prop)=>getComputedStyle(el).getPropertyValue(prop).trim()", prop) == expected
        page.emulate_media(reduced_motion="no-preference")
        dlg.locator("select[name=effects]").select_option("off")
        assert tab.evaluate("(el) => getComputedStyle(el, '::after').animationName") == "none"
        page.emulate_media(reduced_motion="reduce")
        # Heavy Industrial trim uses the approved 13px machined rail.
        expect(frames.first).to_have_css("border-top-width", "13px")
        assert page.locator(".wired-staff-livewire-chat-text p").evaluate("(el)=>getComputedStyle(el).color") == "rgb(255, 255, 255)"
        assert dlg.locator("select[name=background] option").count() == 9
        assert dlg.locator("select[name=background] option[value=surge]").count() == 0
        for background in ["carbon", "signal", "cables"]:
            dlg.locator("select[name=background]").select_option(background)
            expect(page.locator("html")).to_have_attribute("data-lw-background", background)
        new_backgrounds = []
        for background in ["grid", "arc", "silver-plate", "stripe"]:
            dlg.locator("select[name=background]").select_option(background)
            sample = dlg.locator(".lw-background-sample")
            expect(sample).to_be_visible()
            artwork = sample.evaluate("(el) => getComputedStyle(el).backgroundImage")
            assert "gradient" in artwork
            assert page.locator("body").evaluate("(el) => getComputedStyle(el).backgroundImage") == artwork
            new_backgrounds.append(artwork)
        assert len(set(new_backgrounds)) == 4
        dlg.get_by_role("button", name="Preview full page").click()
        expect(page.locator("html")).to_have_attribute("data-lw-real-preview", "")
        expect(page.locator("#view #wiredHomeFeatured")).to_be_visible()
        expect(page.locator("#view #wiredHomeJoinedHeading")).to_be_visible()
        expect(page.locator("#app>.tabs")).to_be_visible()
        expect(dlg.locator("select[name=background]")).to_be_hidden()
        assert dlg.locator(".lw-page-preview").count() == 0
        assert dlg.evaluate("el => el.matches(':modal')") is False
        assert page.locator("body").evaluate("(el) => getComputedStyle(el).backgroundImage") == new_backgrounds[-1]
        page.keyboard.press("Escape")
        expect(page.locator("html")).not_to_have_attribute("data-lw-real-preview", "")
        assert dlg.evaluate("el => el.matches(':modal')") is True
        expect(dlg.locator("select[name=background]")).to_have_value("stripe")

        dlg.locator("select[name=theme]").select_option("anarchy")
        expect(page.locator("html")).to_have_attribute("data-wired-theme", "anarchy")
        dlg.locator("[data-lw-cancel]").click()
        dlg.wait_for(state="detached")
        expect(page.locator("html")).to_have_attribute("data-wired-theme", "livewire")
        expect(page.locator("html")).to_have_attribute("data-lw-glow", "standard")
        expect(page.locator("html")).to_have_attribute("data-lw-trim", "standard")
        expect(page.locator("html")).to_have_attribute("data-lw-backdrop", "normal")
        expect(page.locator("html")).to_have_attribute("data-lw-panelopacity", "solid")
        page.locator("#accountSettingsPanel [data-wired-appearance]").click()
        dlg.locator("select[name=theme]").select_option("anarchy")
        dlg.locator("button[type=submit]").click()
        dlg.wait_for(state="detached")
        page.reload()
        expect(page.locator("html")).to_have_attribute("data-wired-theme", "anarchy")
        page.locator("#accountSettingsPanel [data-wired-appearance]").click()
        expect(dlg.locator("select:visible")).to_have_count(1)
        expect(dlg.locator("[data-lw-reset]")).to_be_hidden()
        dlg.locator("select[name=theme]").select_option("livewire")
        expect(dlg.locator("select:visible")).to_have_count(21)
        expect(dlg.locator("select[name=community]")).to_be_visible()
        dlg.locator("[data-lw-reset]").click()
        dlg.locator("button[type=submit]").click()
        dlg.wait_for(state="detached")
        page.reload()
        expect(page.locator("html")).to_have_attribute("data-wired-theme", "livewire")
        page.locator("#accountSettingsPanel [data-wired-appearance]").click()
        rect=dlg.bounding_box()
        assert rect and rect["width"] <= viewport["width"] and rect["height"] <= viewport["height"]
        page.screenshot(path=f"test-results/livewire-{engine.name}.png")
        dlg.locator("select[name=chat]").select_option("tinted")
        dlg.locator("select[name=theme]").select_option("neon")
        expect(dlg.locator("select:visible")).to_have_count(1)
        expect(dlg.locator("[data-lw-reset]")).to_be_hidden()
        expect(dlg.locator(".lw-preview")).to_be_hidden()
        expect(page.locator("#wiredNeonTheme")).to_have_attribute("media", "all")
        expect(page.locator("#wiredSocialTheme")).to_have_attribute("media", "not all")
        expect(page.locator(".brand-icon")).to_have_attribute("src", "assets/wired-electric-w-pink.svg?v=1")
        expect(page.locator(".brand-wordmark")).to_have_attribute("src", "assets/wired-electric-ired.webp?v=electric-3")
        expect(page.locator(".wired-staff-livewire-chat-text p")).to_have_css("color", "rgb(255, 255, 255)")

        # Shop previews must show the actual compact Hi! bubble, not stretch to the card.
        assert 'bubble.family+\'-chat-text">Hi!</span>\'' in (ROOT / "app.js").read_text()
        compact = page.evaluate("""() => {
          const art=document.createElement('div');art.className='store-item-art';art.style.width='240px';
          const b=document.createElement('span');b.className='wired-bubble-sample profile-chat-text citrus-chat-text';b.textContent='Hi!';art.append(b);document.querySelector('#view').append(art);
          const short=b.getBoundingClientRect().width,card=art.getBoundingClientRect().width;
          b.textContent='Hello there';const longer=b.getBoundingClientRect().width;
          art.remove();return {short,card,longer};
        }""")
        assert compact["short"] < compact["card"] * .6 and compact["longer"] > compact["short"], compact
        # Every cosmetic uses native borders and CSS patterns that grow without stretching artwork.
        samples = page.evaluate("""() => {
          const families=['wired-staff-livewire','wired-staff-anarchy','wired-staff','tech-fox','electric-aura','boneyard','black-serpent','watermelon','neon-splatter','crimson-bloom','neon-punk','red-tech','citrus','emo-kitty','glitched','thorn-garden'];
          const host=document.createElement('div');host.style.width='180px';document.querySelector('#view').append(host);
          const results=families.map(family=>{
            const b=document.createElement('div');b.className='profile-chat-text '+family+'-chat-text';b.textContent='I';host.append(b);
            const short=b.getBoundingClientRect().height,shortWidth=b.getBoundingClientRect().width,style=getComputedStyle(b);
            b.textContent='Hello';const mediumWidth=b.getBoundingClientRect().width;
            const stem=getComputedStyle(b,'::before');
            const stemShort=[stem.width,stem.height,stem.transform,stem.top,stem.content].join('|');
            const radius=style.borderRadius,fill=style.backgroundColor,border=style.borderImageSource,background=style.backgroundImage,size=style.backgroundSize,width=style.borderTopWidth;
            b.textContent='A much longer message that should wrap naturally without distorting anything. '.repeat(4);
            const after=getComputedStyle(b),stemAfter=getComputedStyle(b,'::before');
            const stemStable=stemShort===[stemAfter.width,stemAfter.height,stemAfter.transform,stemAfter.top,stemAfter.content].join('|');
            const result={family,short,shortWidth,mediumWidth,stemStable,stemWidth:stemAfter.width,stemHeight:stemAfter.height,long:b.getBoundingClientRect().height,radius,fill,border,background,size,width,stable:size===after.backgroundSize&&width===after.borderTopWidth&&radius===after.borderRadius&&background===after.backgroundImage,overflow:b.scrollWidth>b.clientWidth};
            b.remove();return result;
          });host.remove();return results;
        }""")
        assert len({x["radius"] for x in samples}) >= 8, samples
        assert len({x["background"] for x in samples}) == len(samples), samples
        for sample in samples:
            assert sample["border"] == "none" and ("url(" not in sample["background"] or (sample["family"] == "citrus" and "48px 48px" in sample["size"] and "data:image/svg+xml" in sample["background"]) or (sample["family"] == "watermelon" and "12px 4px" in sample["size"] and "11px 5px" in sample["size"] and "5px 11px" in sample["size"])) and "gradient(" in sample["background"], sample
            assert sample["stable"], sample
            assert sample["shortWidth"] <= 56 and sample["mediumWidth"] > sample["shortWidth"], sample
            if sample["family"] == "citrus":
                assert abs(sample["shortWidth"] - sample["short"]) <= 1, sample
                assert sample["radius"] == "22px" and sample["width"] == "5px", sample
                assert sample["stemStable"] and sample["stemWidth"] == "28px" and sample["stemHeight"] == "7px", sample
            if sample["family"] == "watermelon":
                assert abs(sample["shortWidth"] - sample["short"]) <= 1, sample
                assert sample["radius"] == "22px" and sample["width"] == "5px", sample
                assert sample["stemStable"] and sample["stemWidth"] == "30px" and sample["stemHeight"] == "10px", sample
            assert sample["long"] > sample["short"] and not sample["overflow"], sample

        dlg.locator("button[type=submit]").click()
        dlg.wait_for(state="detached")
        page.reload()
        expect(page.locator("html")).to_have_attribute("data-wired-theme", "neon")
        assert page.locator("html").evaluate("(el) => getComputedStyle(el).getPropertyValue('--wired-hot').trim()") == "#ff408f"
        expect(page.locator('link[rel="icon"]')).to_have_attribute("href", "assets/wired-livewire-w.webp?v=brand-20261222")
        page.locator("#accountSettingsPanel [data-wired-appearance]").click()
        dlg.locator("select[name=theme]").select_option("anarchy")
        expect(page.locator("#wiredSocialTheme")).to_have_attribute("media", "all")
        expect(dlg.locator("select:visible")).to_have_count(1)
        dlg.locator("select[name=theme]").select_option("livewire")
        expect(dlg.locator("select:visible")).to_have_count(21)
        expect(dlg.locator("select[name=community]")).to_be_visible()
        expect(dlg.locator("select[name=chat]")).to_have_value("tinted")
        dlg.locator("[data-lw-cancel]").click()
        dlg.wait_for(state="detached")
        expect(page.locator("html")).to_have_attribute("data-wired-theme", "neon")
        # Shared confirmation geometry on each actual appearance selection.
        for theme in ("livewire", "anarchy", "neon"):
            page.locator("#accountSettingsPanel [data-wired-appearance]").click()
            dlg.locator("select[name=theme]").select_option(theme)
            dlg.locator("button[type=submit]").click()
            dlg.wait_for(state="detached")
            expect(page.locator("html")).to_have_attribute("data-wired-theme", theme)
            expect(page.locator('link[rel="icon"]')).to_have_attribute("href", "assets/wired-livewire-w.webp?v=brand-20261222")
            page.locator("body").evaluate("""el => el.insertAdjacentHTML('beforeend',
              '<div id="shared-dialog-test" class="wired-dialog-overlay"><section class="wired-dialog" role="dialog"><h2>ConfirmVeryLongCommunityNameWithoutSpaces</h2><p>MemberWithAnExtremelyLongDisplayNameWithoutSpaces</p><div class="wired-dialog-actions"><button class="wired-dialog-cancel">Cancel</button><button class="wired-dialog-danger">RemoveFromThisCommunity</button></div></section></div>')""")
            popup = page.locator("#shared-dialog-test .wired-dialog")
            for width in (320, 390, 1280):
                page.set_viewport_size({"width": width, "height": 844})
                expect(popup).to_be_visible()
                box = popup.bounding_box()
                assert box and box["x"] >= 0 and box["x"] + box["width"] <= width + 1, (theme, width, box)
                assert box["y"] >= 0 and box["y"] + box["height"] <= 845, (theme, width, box)
                assert popup.evaluate("el => el.scrollWidth <= el.clientWidth + 1"), (theme, width)
                assert popup.evaluate("el => getComputedStyle(el).borderImageSource") == "none", (theme, width)
                assert popup.evaluate("el => parseFloat(getComputedStyle(el).borderTopWidth)") <= 1, (theme, width)
                for action in popup.locator(".wired-dialog-actions button").all():
                    assert action.bounding_box()["height"] >= 44, (theme, width)
                    assert action.evaluate("el => el.scrollWidth <= el.clientWidth + 1"), (theme, width)
                cancel = popup.locator(".wired-dialog-cancel")
                danger = popup.locator(".wired-dialog-danger")
                assert cancel.evaluate("el => getComputedStyle(el).borderColor") != danger.evaluate("el => getComputedStyle(el).borderColor"), theme
            page.locator("#shared-dialog-test").evaluate("el => el.remove()")
            # Use production-shaped controls without modifying authentication or routing.
            page.locator(".topbar").evaluate("""el => {
              el.dataset.smokeHeader = el.innerHTML;
              el.querySelector('.brand').outerHTML = '<a class="brand" href="#" aria-label="WIRED home"><img class="brand-icon" src="/assets/wired-anarchy-w.svg" alt=""><span class="brand-lettering"><b><img class="brand-wordmark" src="/assets/wired-anarchy-ired.svg" alt="IRED"></b><small>Get Connected.</small></span></a>';
              el.insertAdjacentHTML('afterbegin','<button class="ghost" id="wiredGlobalMenuButton" aria-label="Open WIRED navigation">☰</button><button class="ghost" id="wiredBackButton" aria-label="Go back">←</button>');
              el.insertAdjacentHTML('beforeend','<div class="header-actions"><button class="ghost" id="installBtn" hidden>Install</button><div class="header-notification-stack"><button id="headerPoints" hidden>0 points</button><button class="ghost" id="notificationsBtn" aria-label="Global notifications"><span class="wired-notification-label">Notifications</span><span class="wired-notification-icon" aria-hidden="true">♢</span><span class="notification-count" id="notificationCount">99+</span></button></div><div class="header-account-stack"><button class="ghost" id="accountBtn">My account</button></div></div>');
            }""")
            header = page.locator(".topbar")
            for width in (320, 390, 650):
                page.set_viewport_size({"width": width, "height": 844})
                for back_visible in (False, True):
                    header.locator("#wiredBackButton").evaluate("(el, visible) => el.hidden = !visible", back_visible)
                    box = header.bounding_box()
                    assert box and box["height"] <= 76, (theme, width, back_visible, box)
                    assert header.evaluate("el => el.scrollWidth <= el.clientWidth + 1"), (theme, width, back_visible)
                    for button in header.locator("button:visible").all():
                        rect = button.bounding_box()
                        assert rect and rect["height"] >= 44 and rect["width"] >= 44, (theme, width, button.inner_text(), rect)
                        assert rect["x"] >= -1 and rect["x"] + rect["width"] <= width + 1, (theme, width, button.inner_text(), rect)
                header.locator("#installBtn").evaluate("el => el.hidden = false")
                assert header.evaluate("el => el.scrollWidth <= el.clientWidth + 1"), (theme, width, "install")
                header.locator("#installBtn").evaluate("el => el.hidden = true")
            header.evaluate("el => {el.innerHTML = el.dataset.smokeHeader;delete el.dataset.smokeHeader}")

            # Exercise existing drawer geometry without changing real navigation.
            page.set_viewport_size({"width": 320, "height": 844})
            drawer = page.locator("#wiredGlobalMenu")
            drawer.evaluate("""el => {
              el.querySelector('.wired-drawer-group[open] .wired-drawer-items').insertAdjacentHTML('beforeend','<button id="long-drawer-test"><span class="wired-drawer-icon" aria-hidden="true">+</span>ExtraordinarilyLongNavigationLabelWithoutSpaces</button>');
              el.showModal();
            }""")
            long_item = drawer.locator("#long-drawer-test")
            expect(long_item).to_be_visible()
            bounds = long_item.bounding_box()
            frame = drawer.bounding_box()
            assert bounds and frame and bounds["x"] >= frame["x"] - 1 and bounds["x"] + bounds["width"] <= frame["x"] + frame["width"] + 1, (theme, bounds, frame)
            assert bounds["height"] >= 44 and long_item.evaluate("el => el.scrollWidth <= el.clientWidth + 1"), theme
            icon = long_item.locator(".wired-drawer-icon")
            assert abs(icon.bounding_box()["width"] - 20) < 1, (theme, icon.bounding_box())
            assert abs(icon.bounding_box()["height"] - 20) < 1, (theme, icon.bounding_box())
            drawer.evaluate("el => {el.querySelector('#long-drawer-test').remove();el.close()}")
            # Ordinary form controls share touch geometry, retain native semantics.
            page.locator("#view").evaluate("""el => el.insertAdjacentHTML('beforeend',
              '<form id="shared-field-test"><label class="field">VeryLongCommunityNameWithoutSpaces<input type="text" placeholder="Enter name"></label><label class="field">Privacy<select><option>Public</option><option>Private</option></select></label><label class="field">Description<textarea></textarea></label><label class="field">Unavailable<input type="text" disabled></label><label class="field">Preference<input type="checkbox"></label></form>')""")
            form = page.locator("#shared-field-test")
            for width in (320, 390, 1280):
                page.set_viewport_size({"width": width, "height": 844})
                for field in form.locator("input[type=text],select,textarea").all():
                    box = field.bounding_box()
                    assert box and box["height"] >= 44 and box["x"] >= 0 and box["x"] + box["width"] <= width + 1, (theme, width, box)
                    if width <= 390:
                        assert field.evaluate("el => parseFloat(getComputedStyle(el).fontSize)") >= 16, (theme, width)
                expect(form.locator("input:disabled")).to_be_disabled()
                expect(form.locator("input[type=checkbox]")).not_to_be_checked()
            form.locator("input[type=text]").first.fill("WIRED")
            expect(form.locator("input[type=text]").first).to_have_value("WIRED")
            form.locator("select").select_option(label="Private")
            expect(form.locator("select")).to_have_value("Private")
            form.evaluate("el => el.remove()")
            page.locator("#view").evaluate("""el => el.insertAdjacentHTML('beforeend',
              '<section id="shared-heading-test" class="section-head"><h2>ExtremelyLongSectionNameWithoutSpaces</h2><button class="ghost">ShowAllCommunityMembers</button></section>')""")
            row = page.locator("#shared-heading-test")
            for width in (320, 390, 1280):
                page.set_viewport_size({"width": width, "height": 844})
                frame = row.bounding_box()
                assert frame
                for child in row.locator("h2,button").all():
                    box = child.bounding_box()
                    assert box and box["x"] >= frame["x"] - 1 and box["x"] + box["width"] <= frame["x"] + frame["width"] + 1, (theme, width, frame, box)
                assert row.locator("button").bounding_box()["height"] >= 44
                assert row.evaluate("el => el.scrollWidth <= el.clientWidth + 1"), (theme, width)
            row.evaluate("el => el.remove()")
            page.locator("#view").evaluate("""el => el.insertAdjacentHTML('beforeend',
              '<section class="wired-profile-page" data-profile-page="profile-menu" id="compact-profile-menu-test"><div class="section-head wired-profile-heading"><button class="ghost">Back</button><h2>Profile Menu</h2></div><div id="profilePageBody" class="card wired-profile-rows"><section class="wired-profile-rows"><h3>Account</h3><button class="wired-profile-row"><span><strong>Account Settings</strong></span><span class="wired-profile-chevron">›</span></button><button class="wired-profile-row"><span><strong>ExtremelyLongAccountPreferenceNameWithoutSpaces</strong></span><span class="wired-profile-chevron">›</span></button></section></div></section>')""")
            menu = page.locator("#compact-profile-menu-test")
            for width in (320, 390, 1280):
                page.set_viewport_size({"width": width, "height": 844})
                item = menu.locator(".wired-profile-row").first
                assert item.bounding_box()["height"] >= 44, (theme, width)
                if width <= 390:
                    assert item.bounding_box()["height"] <= 56, (theme, width)
                for button in menu.locator(".wired-profile-row").all():
                    assert button.evaluate("el => el.scrollWidth <= el.clientWidth + 1"), (theme, width)
                assert menu.evaluate("el => el.scrollWidth <= el.clientWidth + 1"), (theme, width)
            menu.evaluate("el => el.remove()")
            page.locator("#view").evaluate("""el => el.insertAdjacentHTML('beforeend',
              '<section id="member-list-test" class="people-grid"><article class="card people-card"><button class="people-person"><span class="profile-avatar">W</span><span><b>VeryLongMemberDisplayNameWithoutSpaces</b><small>@longusernamewithoutspaces</small></span></button><div class="people-actions"><button class="ghost">Follow</button><button class="ghost">Accept request</button></div></article></section>')""")
            member_list = page.locator("#member-list-test")
            for width in (320, 390, 1280):
                page.set_viewport_size({"width": width, "height": 844})
                assert member_list.evaluate("el => el.scrollWidth <= el.clientWidth + 1"), (theme, width)
                for action in member_list.locator("button").all():
                    assert action.bounding_box()["height"] >= 44, (theme, width, action.inner_text(), action.bounding_box(), action.evaluate("el => ({minHeight:getComputedStyle(el).minHeight, minBlockSize:getComputedStyle(el).minBlockSize, transform:getComputedStyle(el).transform})"))
                    assert action.evaluate("el => el.scrollWidth <= el.clientWidth + 1"), (theme, width)
            member_list.evaluate("el => el.remove()")
            page.locator("#view").evaluate("""el => {
              const grid = document.createElement('div');
              grid.id = 'yokai-portal-test'; grid.className = 'yokai-sanctuary-choices';
              for (const [key, title, desc, symbol, small] of [
                ['owned','My Yokai','Visit your bonded companions','☾','5 companions'],
                ['summon','Summon a Yokai','Explore the yokai awaiting adoption','✧','Enter the summoning chamber'],
                ['pound','Yokai Pound','Adopt or bid on companions listed by members','⚿',''],
                ['duels','Duel Arena','Challenge members or battle Yokai bots','⚔',''],
                ['compendium','Search Yokai','Browse the compendium and growth stages','☷',''],
                ['expeditions','Expeditions','Send a companion out to earn XP and points','✦','']
              ]) {
                const button = document.createElement('button');
                button.className = 'yokai-sanctuary-choice'; button.dataset.yokaiView = key;
                button.innerHTML = '<span class="yokai-choice-symbol">'+symbol+'</span><strong>'+title+'</strong><span>'+desc+'</span>'+(small?'<small>'+small+'</small>':'');
                grid.append(button);
              }
              el.append(grid);
            }""")
            portals = page.locator("#yokai-portal-test")
            for width in (320, 390, 650, 1280):
                page.set_viewport_size({"width": width, "height": 844})
                assert portals.locator("button").count() == 6
                assert portals.evaluate("el => el.scrollWidth <= el.clientWidth + 1"), (theme, width)
                for portal in portals.locator("button").all():
                    box = portal.bounding_box()
                    assert box and 44 <= box["height"] <= 190, (theme, width, portal.inner_text(), box, portal.evaluate("el => [el,...el.children].map(e=>({className:e.className, height:e.getBoundingClientRect().height, minHeight:getComputedStyle(e).minHeight, padding:getComputedStyle(e).padding, font:getComputedStyle(e).font, gap:getComputedStyle(e).gap}))"))
                    assert portal.evaluate("el => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1"), (theme, width, portal.inner_text())
            portals.evaluate("el => el.remove()")
        page.set_viewport_size(viewport)
        # The layered welcome is real text and a real button, with independent art.
        page.locator("#app > .hero").evaluate("el => el.remove()")
        page.locator("#app").evaluate("""el => el.insertAdjacentHTML('afterbegin', '<section class="hero"><div class="eyebrow">Your People</div><h1>Get <span>Connected.</span></h1><p>Find your people.</p><button id="homeExploreCommunities">Explore communities</button></section>')""")
        page.locator("html").evaluate("el => {el.dataset.wiredTheme = 'livewire';el.dataset.lwEffects = 'static';}")
        page.locator("html").evaluate("el => el.dataset.lwFinish = 'classic'")
        hero = page.locator("#app>.hero")
        expect(hero.locator("h1")).to_be_visible()
        cta = hero.get_by_role("button", name="Explore communities")
        expect(cta).to_be_visible()
        assert "welcome-distressed.svg" in hero.evaluate("el => getComputedStyle(el, '::before').backgroundImage")
        assert "radial-gradient" in hero.evaluate("el => getComputedStyle(el, '::after').backgroundImage")
        # Ensure no clip-art lightning/clamps and retain identical layer geometry.
        geometry = hero.evaluate("""el => ['::before','::after'].map(p => {const s=getComputedStyle(el,p); return [s.width,s.height,s.marginTop,s.marginLeft,s.aspectRatio,s.backgroundSize,s.backgroundPosition]})""")
        assert geometry[0][:5] == geometry[1][:5], geometry
        assert geometry[0][2:6] == ["0px","0px","auto","auto 100%"], geometry
        assert float(geometry[0][1].removesuffix("px")) >= hero.evaluate("el => el.clientHeight") - 1, geometry
        assert "welcome-arcs.svg" not in hero.evaluate("el => getComputedStyle(el, '::after').backgroundImage")
        assert page.evaluate("""async () => { const img = new Image(); img.src = '/assets/wired-livewire-welcome-distressed.svg'; await img.decode(); return img.naturalWidth === 1200 && img.naturalHeight === 600; }""")
        page.screenshot(path=f"test-results/livewire-welcome-{engine.name}.png")
        page.locator("html").evaluate("el => el.dataset.lwEffects = 'off'")
        assert hero.evaluate("el => getComputedStyle(el, '::after').display") == "none"
        cta.evaluate("el => el.addEventListener('click', () => el.dataset.testClicked = 'yes')")
        cta.click()
        expect(cta).to_have_attribute("data-test-clicked", "yes")
        # Removed background preferences safely normalize without changing frame or other settings.
        page.evaluate("""() => localStorage.setItem('wired.appearance.livewire.v1', JSON.stringify({theme:'livewire',background:'surge',edge:'cables',trim:'heavy'}))""")
        page.reload()
        expect(page.locator("html")).to_have_attribute("data-lw-background", "cables")
        expect(page.locator("html")).to_have_attribute("data-lw-edge", "cables")
        expect(page.locator("html")).to_have_attribute("data-lw-trim", "heavy")
        # Exercise the production shop filter functions with a small isolated DOM.
        source = (ROOT / "app.js").read_text(encoding="utf-8")
        start = source.index("  const applyFilter=()=>{", source.index("function renderGlobalStore()"))
        end = source.index("  search.value=wiredShopSearch;", start)
        result = page.evaluate("""() => {
          const v=document.createElement('div');
          v.innerHTML='<div data-shop-browse><article data-shop-kind="frame" data-shop-search="silver frame"></article><article data-shop-kind="banner" data-shop-search="red banner"></article><p data-shop-empty></p></div><div data-shop-inventory><article data-shop-inventory-kind="frame" data-shop-inventory-search="silver frame" data-shop-equipped="true"></article><article data-shop-inventory-kind="banner" data-shop-inventory-search="red banner" data-shop-equipped="false"></article><p data-shop-inventory-empty></p></div><div data-shop-owned-filters></div><button data-shop-filter="theme-set"></button><p data-shop-result-count></p>';
          const cards=[...v.querySelectorAll('[data-shop-kind]')],ownedRows=[...v.querySelectorAll('[data-shop-inventory-kind]')],cosmeticKinds=[['all','All'],['frame','Profile Frames'],['banner','Banners']];
          let wiredShopKind='all',wiredShopMode='inventory',wiredShopSearch='',wiredShopOwnedFilter='all';
          """ + source[start:end] + """
          const count=()=>v.querySelector('[data-shop-result-count]').textContent;
          applyMode();
          const all=count()==='2 items'&&!v.querySelector('[data-shop-inventory]').hidden&&v.querySelector('[data-shop-browse]').hidden;
          wiredShopOwnedFilter='equipped';applyFilter();
          const equipped=count()==='1 item'&&!ownedRows[0].hidden&&ownedRows[1].hidden;
          wiredShopOwnedFilter='unequipped';applyFilter();
          const unequipped=count()==='1 item'&&ownedRows[0].hidden&&!ownedRows[1].hidden;
          wiredShopKind='frame';applyFilter();
          const empty=count()==='0 items'&&!v.querySelector('[data-shop-inventory-empty]').hidden;
          wiredShopKind='all';wiredShopOwnedFilter='all';wiredShopSearch='RED';applyFilter();
          const search=count()==='1 item'&&ownedRows[0].hidden&&!ownedRows[1].hidden;
          wiredShopMode='browse';applyMode();
          const browse=count()==='1 item'&&cards[0].hidden&&!cards[1].hidden&&v.querySelector('[data-shop-owned-filters]').hidden;
          return [all,equipped,unequipped,empty,search,browse];
        }""")
        assert all(result), result
        # Bulk notification selection excludes hidden mobile scope and pending requests.
        source = (ROOT / "app.js").read_text(encoding="utf-8")
        start = source.index("function notificationShownSelectableKeys(")
        end = source.index("\nfunction renderNotifications(", start)
        result = page.evaluate("""() => {
          """ + source[start:end] + """
          const host=document.createElement('div');
          host.innerHTML='<button class="notification-open" data-notification-key="global:a">Global</button><button class="notification-open" data-notification-key="global:pending">Pending</button><section hidden><button class="notification-open" data-notification-key="community:b">Community</button></section>';
          document.body.append(host);
          const eligible=new Map([['global:a',{}],['community:b',{}]]);
          const first=notificationShownSelectableKeys(host,eligible);
          host.querySelector('section').hidden=false;
          host.querySelector('[data-notification-key="global:a"]').hidden=true;
          const second=notificationShownSelectableKeys(host,eligible);
          host.remove();
          return [first,second];
        }""")
        assert result == [["global:a"], ["community:b"]], result
        # Community navigation keeps primary social tabs first and respects disabled modules.
        source = (ROOT / "app.js").read_text(encoding="utf-8")
        start = source.index("function communityNavigationTabs(")
        end = source.index("\nfunction pinnedCommunityAnnouncements", start)
        result = page.evaluate("""() => {
          const COMMUNITY_SECTIONS={featured:['Featured'],latest:['Latest'],wiki:['Wiki'],activities:['Polls & Quizzes'],events:['Events'],gallery:['Shared Folder']};
          const communityModules=c=>c.modules;
          """ + source[start:end] + """
          return [communityNavigationTabs({modules:['wiki','latest','members']}),communityNavigationTabs({modules:[]})];
        }""")
        assert [key for key,label in result[0]] == ["overview","chats","profile","wiki","latest","gallery"], result
        assert [key for key,label in result[1]] == ["overview","chats","profile","gallery"], result
        # Shared profile geometry remains stable when a frame or banner is equipped.
        result = page.evaluate("""() => {
          const host=document.createElement('div');
          host.style.width='300px';
          host.innerHTML='<section class="profile-unified-card"><div class="profile-cover"><img src="/assets/wired-livewire-w.webp"></div><div class="profile-person"><span class="profile-portrait"><span class="profile-portrait-photo">W</span></span></div></section>';
          document.querySelector('#view').append(host);
          const portrait=host.querySelector('.profile-portrait'),banner=host.querySelector('.profile-cover');
          const dimensions=()=>{const p=portrait.getBoundingClientRect(),b=banner.getBoundingClientRect(),s=getComputedStyle(portrait);return [p.width,p.height,b.width,b.height];};
          const samples=[];
          for(const theme of ['livewire','anarchy','neon']){
            document.documentElement.dataset.wiredTheme=theme;
            portrait.className='profile-portrait';portrait.removeAttribute('data-wired-frame-fit');banner.className='profile-cover';
            const plain=dimensions();
            portrait.className='profile-portrait watermelon-frame';portrait.setAttribute('data-wired-frame-fit','');banner.className='profile-cover wired-standard-cosmetic-banner';
            const fitted=dimensions();
            samples.push([plain,fitted]);
          }
          host.remove();
          return samples;
        }""")
        for plain,fitted in result:
            assert plain == fitted, (plain,fitted)
            assert plain[0] == plain[1] and abs(plain[2] / plain[3] - 3) < .02, plain
        # Test real portrait artwork, not just a manually set fit attribute.
        # Historical frame spacing is restored; retain fixed photo size and circular overlay checks.
        for theme in ("livewire", "anarchy", "neon"):
            page.locator("#accountSettingsPanel [data-wired-appearance]").click()
            dlg.locator("select[name=theme]").select_option(theme)
            dlg.locator("button[type=submit]").click()
            dlg.wait_for(state="detached")
            page.locator("#view").evaluate("""el => el.insertAdjacentHTML('beforeend',
              '<div id="real-profile-fit-test" style="max-width:100%"><section data-profile-page="profile-edit"><div class="profile-person"><span class="profile-portrait"><img class="profile-portrait-photo" src="/assets/wired-livewire-w.webp" alt="Profile photo"></span></div></section><section class="profile-unified-card"><div class="profile-person"><span class="profile-portrait"><img class="profile-portrait-photo" src="/assets/wired-livewire-w.webp" alt="Profile photo"></span></div></section><section class="community-local-profile-detail"><div class="profile-person"><span class="community-local-avatar-wrap"><span class="profile-portrait"><img class="profile-portrait-photo" src="/assets/wired-livewire-w.webp" alt="Profile photo"></span></span></div></section></div>')""")
            fixture = page.locator("#real-profile-fit-test")
            for width in (390, 1280):
                page.set_viewport_size({"width": width, "height": 844})
                for portrait in fixture.locator(".profile-portrait").all():
                    portrait.evaluate("el => el.className='profile-portrait'")
                    expect(portrait).not_to_have_attribute("data-wired-frame-fit", "")
                    geometry = """el => {
                        const photo=el.querySelector('.profile-portrait-photo'),p=el.getBoundingClientRect(),f=photo.getBoundingClientRect();
                        const parent=el.closest('.profile-person').getBoundingClientRect();
                        return [p.width,p.height,f.width,f.height];
                    }"""
                    baseline = portrait.evaluate(geometry)
                    for frame in ("wired-staff-livewire", "fluffy-dog", "watermelon"):
                        assert (ROOT / f"assets/profile/{frame}/frame.webp").is_file(), frame
                        portrait.evaluate("(el, frame) => el.className='profile-portrait '+frame+'-frame'", frame)
                        assert portrait.evaluate(geometry) == baseline, (theme, width, frame, baseline, portrait.evaluate(geometry))
                        expect(portrait).to_have_attribute("data-wired-frame-fit", "", timeout=5000)
                        assert frame in portrait.evaluate("el => getComputedStyle(el).getPropertyValue('--frame-art')"), (theme, width, frame)
                        overlay = portrait.evaluate("""el => {
                            const s=getComputedStyle(el,'::after'), photo=el.querySelector('.profile-portrait-photo').getBoundingClientRect();
                            return {width:parseFloat(s.width),height:parseFloat(s.height),photoWidth:photo.width,photoHeight:photo.height};
                        }""")
                        assert abs(overlay["width"]-overlay["height"]) < .5, (theme, width, frame, overlay)
                        assert abs(overlay["photoWidth"]-overlay["photoHeight"]) < .5, (theme, width, frame, overlay)
                        assert portrait.evaluate(geometry) == baseline, (theme, width, frame, baseline, portrait.evaluate(geometry))
                        portrait.evaluate("el => el.className='profile-portrait'")
                        expect(portrait).not_to_have_attribute("data-wired-frame-fit", "")
            fixture.evaluate("el => el.remove()")
        page.set_viewport_size(viewport)
        # Shared text actions stay usable with long labels on mobile and desktop.
        page.locator("html").evaluate("el => el.dataset.wiredTheme='livewire'")
        page.locator("#view").evaluate("""el => el.insertAdjacentHTML('beforeend',
          '<div id="button-geometry-fixture" style="width:100%;max-width:260px"><div class="form-card"><button class="primary" type="button">Save notification and privacy preferences</button><button class="ghost" type="button" disabled>Cancel changes</button></div><div class="wired-notification-switch"><button aria-pressed="true">Global notifications</button><button aria-pressed="false">Community notifications</button></div><div class="wired-aesthetic-tabs"><button type="button">Profile aesthetics</button></div></div>')""")
        fixture = page.locator("#button-geometry-fixture")
        for width in (320, 390, 1280):
            page.set_viewport_size({"width": width, "height": 844})
            # Desktop displays both notification columns; its mobile switch is deliberately hidden.
            switch = fixture.locator(".wired-notification-switch")
            if width <= 650:
                expect(switch).to_be_visible()
            else:
                expect(switch).to_be_hidden()
            for button in fixture.locator("button:visible").all():
                assert button.bounding_box()["height"] >= 44, (width, button.inner_text())
                assert button.evaluate("el => el.scrollWidth <= el.clientWidth + 1"), (width, button.inner_text())
            expect(fixture.locator("button.ghost")).to_be_disabled()
            selected = fixture.locator("[aria-pressed=true]")
            other = fixture.locator("[aria-pressed=false]")
            assert selected.evaluate("el => getComputedStyle(el).borderColor") != other.evaluate("el => getComputedStyle(el).borderColor")
        fixture.evaluate("el => el.remove()")
        page.set_viewport_size(viewport)
        # Exercise the actual app audio switch and media handlers in isolation.
        source = (ROOT / "app.js").read_text(encoding="utf-8")
        start = source.index("const appAudioMutedMedia=new WeakSet();")
        end = source.index("\nfunction mountProfileMediaEditor(", start)
        # Isolate from the signed-in app's own event handlers and preferences.
        audio_page = browser.new_page()
        audio_page.route("**/audio-regression-fixture", lambda route: route.fulfill(status=200, content_type="text/html", body="<!doctype html><body></body>"))
        audio_page.goto(page.evaluate("location.origin") + "/audio-regression-fixture")
        result = audio_page.evaluate("""async () => {
          const state={user:{id:'audio-regression-fixture'}};
          const wiredRingtoneContext=null;
          """ + source[start:end] + """
          const key='wired:app-audio:audio-regression-fixture';
          localStorage.removeItem(key);
          const audio=document.createElement('audio'), video=document.createElement('video');
          video.muted=true;
          const surface=document.createElement('div');surface.className='wired-hyperbeam-surface';
          const root=surface.attachShadow({mode:'open'});
          document.body.append(audio,video,surface);
          mountWiredAppAudioSetting(document.body);
          const toggle=document.querySelector('[data-app-audio-toggle]');
          const label=document.querySelector('[data-app-audio-state]');
          const initial=toggle.checked && label.textContent==='On' && !audio.muted;
          toggle.click();
          const off=!toggle.checked && label.textContent==='Off' && audio.muted && video.muted && localStorage.getItem(key)==='off';
          const added=document.createElement('video');root.append(added);
          await new Promise(resolve=>setTimeout(resolve,50));
          const inserted=added.muted;
          toggle.click();
          const on=toggle.checked && label.textContent==='On' && !audio.muted && video.muted && !added.muted && localStorage.getItem(key)==='on';
          localStorage.removeItem(key);
          return [initial,off,inserted,on];
        }""")
        audio_page.close()
        assert result == [True, True, True, True], result
        # The points ledger must not inherit Anarchy colors.
        page.locator("html").evaluate("el => {el.dataset.wiredTheme = 'livewire';el.dataset.lwEdge = 'industrial';}")
        page.locator("body").evaluate("""el => el.insertAdjacentHTML('beforeend', '<div class="wired-points-overlay"><section class="wired-points-dialog"><div class="wired-points-dialog-head"><span class="pet-kicker">THE LEDGER OF FORTUNES</span><h2>Points History</h2><button data-close-points>Close</button></div><div id="wiredPointsHistoryBody"><div class="wired-points-totals"><div><strong class="points-earned">+100</strong></div><div><strong class="points-spent">−50</strong></div></div><h3>Transaction History</h3><div class="wired-points-transactions"><article class="wired-points-transaction"><div><strong>Adopted Yanari</strong><small>Today</small></div><b class="points-spent">−50</b></article></div></div></section></div>')""")
        ledger = page.locator(".wired-points-dialog")
        expect(ledger).to_be_visible()
        expect(ledger.locator(".points-earned")).to_have_css("color", "rgb(224, 229, 236)")
        expect(ledger.locator(".points-spent").first).to_have_css("color", "rgb(255, 89, 101)")
        assert "data:image/svg+xml" in ledger.evaluate("el => getComputedStyle(el).borderImageSource")
        assert "gradient" in ledger.locator(".wired-points-transaction").evaluate("el => getComputedStyle(el).backgroundImage")
        page.locator(".wired-points-overlay").evaluate("el => el.remove()")
        assert not errors, errors
        browser.close()
        print(f"{engine.name} appearance smoke test passed")
server.shutdown()
