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
            html = """<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="/assets/wired-anarchy-icon.svg"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/wired-layout.css"><link rel="stylesheet" href="/wired-social.css"><link rel="stylesheet" href="/wired-livewire.css"><script src="/wired-appearance.js"></script><script defer src="/profile-frame-fit.js"></script></head><body><header class="topbar"><a class="brand"><span class="brand-lettering">WIRED</span></a></header><main id="app"><section id="view"><section id="wiredHomeFeatured"><div class="wired-community-section-heading"><h2 id="wiredHomeFeaturedHeading">Featured Communities</h2></div></section><h2 id="wiredHomeJoinedHeading">Your Communities</h2><section id="wiredHomeCommunities"><div class="wired-community-section-heading"><h2>Discover Communities</h2></div></section><div class="amino-community-icon"><img alt="" src="/assets/wired-livewire-w.webp"></div><div class="wired-notification-switch"><button aria-pressed="true">Global</button><button aria-pressed="false">Community</button></div><section class="wired-inbox"><div class="inbox-heading"><h2>Chats</h2></div></section><button class="yokai-sanctuary-choice" data-yokai-view="owned"><span class="yokai-choice-symbol" aria-hidden="true">☾</span><strong>My Yokai</strong></button><button class="wired-shop-category" data-shop-open-kind="frame"><span aria-hidden="true">◎</span><strong>Frames</strong></button><section class="manager-panel"><div class="manager-heading"><h2>Community Manager</h2></div></section><button id="testPrimary" class="primary">Continue</button><button id="testDanger" class="primary danger">Delete</button><label class="yokai-invite-switch"><input type="checkbox"><span class="yokai-invite-track"></span>Allow invites</label><div id="communityNavigation"><div class="community-navigation-identity">Community</div><div id="communitySectionTabs"><button aria-current="page">Home</button><button>Chats</button></div></div><div class="chat-window community-chat-window"><div class="chat-window-header"><span id="wiredChatRoomTitle"><strong>Room title</strong></span></div><div class="chat-log has-room-artwork" style="--room-artwork:url(/assets/wired-livewire-w.webp)"></div><div class="chat-composer"><button class="wired-chat-shortcut" aria-expanded="false">+</button><textarea placeholder="Message"></textarea><button class="wired-chat-send">Send</button></div></div><section class="pet-section" data-duel-arena><h2>Duel Arena</h2><article class="card yokai-duel-card"><h3>Duel with Test</h3><div class="yokai-duel-fighters"><div class="yokai-duel-fighter"><progress value="6" max="10" aria-label="Health"></progress></div></div><div class="yokai-duel-moves"><button data-duel-move="1" class="ghost">Attack</button><button data-duel-move="2" class="ghost" disabled>Cooldown</button></div></article></section><div class="store-heading wired-shop-heading"><div class="section-head"><div><h2>WIRED Store</h2></div><button class="store-wallet"><span>Your points</span><b>100</b></button></div></div><nav class="wired-shop-tabs"><button aria-pressed="true">Explore</button><button aria-pressed="false">Gifts</button></nav><section id="wiredWatchParty" class="card"><div class="watch-party-header"><div data-watch-sources><button aria-pressed="true" data-watch-source-youtube>YouTube</button><button aria-pressed="false" data-watch-source-hyperbeam>Hyperbeam</button></div><button data-watch-theater aria-pressed="false">Full screen</button></div><div data-watch-controls hidden><button data-watch-play>Play</button><button data-watch-end>End party</button></div><details data-watch-queue><summary>Up Next</summary><section data-watch-now-playing>Test video</section></details><div data-watch-browser-player style="width:120px;height:70px"></div></section><dialog data-group-media-room><h2>Group voice &amp; live</h2><p role="status">Connected</p></dialog><div class="wired-profile-action-panel"><button data-profile-action="chat">Start a Chat</button><button data-profile-action="block">Block User</button></div><div class="notification-list"><div class="notification-item unread"><button class="notification-open"><span class="notification-copy">Unread</span></button></div><div class="notification-item"><button class="notification-open">Read</button></div></div><article class="card global-member-card"><button class="global-member-profile">Member</button><div class="global-member-actions"><button data-directory-follow>Follow</button></div></article><section class="community-directory"><h2>All Members</h2><button class="community-directory-profile"><span class="community-directory-name"><strong>Member</strong></span></button></section><div class="equipped-profile-theme"><div id="memberArt" style="background-color:rgb(12,34,56)">Personal artwork</div></div><section class="manager-panel"><div class="manager-acm-dashboard"><div class="card"><h3>Community tools</h3><button class="manager-tile">Settings</button></div></div><article class="moderation-row"><button class="danger">Ban</button></article></section><section id="communityPostPicker"><h3>Create</h3><div class="wired-post-choices"><button data-post-choice="blog">Blog</button></div></section><div id="communityPostEditor" hidden><h3 id="communityPostEditorTitle">Editor</h3><textarea></textarea></div><div class="poll-options"><button class="poll-option selected" aria-pressed="true">A<span class="poll-bar" style="width:65%"></span></button><button class="poll-option" aria-pressed="false" disabled>B</button></div><label class="quiz-run-option"><input type="radio" checked>Answer</label><section id="communityEventsPanel"><h2>Community Events</h2><form data-event-form><input name="title"></form></section><div id="accountSettingsPanel"><h2 class="section-head">Account</h2></div><div class="profile-portrait wired-staff-livewire-frame" style="width:100px;height:100px"><span class="profile-portrait-photo">W</span></div><div class="profile-chat-text wired-staff-livewire-chat-text"><p>White text preview</p></div></section></main><dialog id="wiredGlobalMenu"><div class="wired-drawer-scroll"></div></dialog></body></html>"""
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
Path("test-results").mkdir(exist_ok=True)
with sync_playwright() as p:
    for engine, viewport in [(p.chromium, {"width":1280,"height":800}), (p.webkit, {"width":390,"height":844})]:
        browser = engine.launch()
        page = browser.new_page(viewport=viewport, reduced_motion="reduce")
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(url)
        page.wait_for_selector("html[data-lw-wordmark-ready][data-lw-emblem-ready]", state="attached")
        expect(page.locator("html")).to_have_attribute("data-wired-theme", "anarchy")
        page.locator("#accountSettingsPanel [data-wired-appearance]").click()
        page.locator("#wiredAppearanceDialog select[name=theme]").select_option("livewire")
        page.locator("#wiredAppearanceDialog button[type=submit]").click()
        page.locator("#wiredAppearanceDialog").wait_for(state="detached")
        page.reload()
        expect(page.locator("html")).to_have_attribute("data-wired-theme", "livewire")
        # Each section has its own hardware artwork, confined to chrome.
        motifs = [page.locator(selector).evaluate("(el)=>getComputedStyle(el).backgroundImage") for selector in [".inbox-heading", ".yokai-sanctuary-choice", ".wired-shop-category", ".manager-heading"]]
        assert all("data:image/svg+xml" in value for value in motifs), motifs
        assert len(set(motifs)) == 4, motifs
        arena = page.locator("[data-duel-arena]")
        assert "repeating-linear-gradient" in arena.locator("h2").evaluate("(el)=>getComputedStyle(el).backgroundImage")
        assert arena.locator("progress").evaluate("(el)=>[el.value,el.max]") == [6,10]
        assert arena.locator("[data-duel-move='2']").is_disabled()
        wallet = page.locator(".store-wallet")
        assert wallet.locator("b").inner_text() == "100"
        assert "linear-gradient" in wallet.evaluate("(el)=>getComputedStyle(el).backgroundImage")
        shop_tabs = page.locator(".wired-shop-tabs button")
        assert shop_tabs.nth(0).evaluate("(el)=>getComputedStyle(el).boxShadow") != shop_tabs.nth(1).evaluate("(el)=>getComputedStyle(el).boxShadow")
        party = page.locator("#wiredWatchParty")
        assert party.locator("[data-watch-sources] button").nth(0).evaluate("(el)=>getComputedStyle(el).boxShadow") != party.locator("[data-watch-sources] button").nth(1).evaluate("(el)=>getComputedStyle(el).boxShadow")
        assert party.locator("[data-watch-controls]").is_hidden()
        assert party.locator("[data-watch-browser-player]").evaluate("(el)=>[el.style.width,el.style.height]") == ["120px","70px"]
        assert "linear-gradient" in page.locator("dialog[data-group-media-room]").evaluate("(el)=>getComputedStyle(el).backgroundImage")
        assert not page.locator("dialog[data-group-media-room]").evaluate("(el)=>el.open")
        notices = page.locator(".notification-item")
        assert notices.nth(0).evaluate("(el)=>getComputedStyle(el).borderInlineStartColor") != notices.nth(1).evaluate("(el)=>getComputedStyle(el).borderInlineStartColor")
        assert page.locator("[data-profile-action=block]").evaluate("(el)=>getComputedStyle(el).color") == "rgb(255, 183, 191)"
        assert "linear-gradient" in page.locator(".global-member-card").evaluate("(el)=>getComputedStyle(el).backgroundImage")
        assert page.locator("#memberArt").evaluate("(el)=>getComputedStyle(el).backgroundColor") == "rgb(12, 34, 56)"
        assert "linear-gradient" in page.locator(".manager-tile").evaluate("(el)=>getComputedStyle(el).backgroundImage")
        assert page.locator(".moderation-row .danger").evaluate("(el)=>getComputedStyle(el).color") == "rgb(255, 183, 191)"
        assert page.locator("#communityPostEditor").is_hidden()
        poll = page.locator(".poll-option")
        assert poll.nth(0).evaluate("(el)=>getComputedStyle(el).borderColor") != poll.nth(1).evaluate("(el)=>getComputedStyle(el).borderColor")
        assert poll.nth(1).is_disabled()
        assert page.locator(".poll-bar").evaluate("(el)=>el.style.width") == "65%"
        assert page.locator(".quiz-run-option input").is_checked()
        assert page.locator("[data-event-form] input").evaluate("(el)=>getComputedStyle(el).backgroundColor") == "rgb(17, 19, 24)"
        # Match the three shelf frames, regardless of legacy Anarchy rules.
        frames = page.locator("#wiredHomeFeaturedHeading,#wiredHomeJoinedHeading,#wiredHomeCommunities h2")
        styles = frames.evaluate_all("(els)=>els.map(el=>{const s=getComputedStyle(el);return [s.minHeight,s.borderImageSource,s.borderInlineStartColor,s.borderRadius,s.fontSize]})")
        assert len(styles) == 3 and styles[0] == styles[1] == styles[2], styles
        assert styles[0][1] == "none", styles
        assert page.locator(".amino-community-icon img").evaluate("(el)=>getComputedStyle(el).borderTopWidth") == "0px"
        assert page.locator(".amino-community-icon img").evaluate("(el)=>getComputedStyle(el).objectFit") == "cover"
        assert page.locator(".wired-notification-switch [aria-pressed=true]").evaluate("(el)=>getComputedStyle(el).borderTopColor") != page.locator(".wired-notification-switch [aria-pressed=false]").evaluate("(el)=>getComputedStyle(el).borderTopColor")
        for path, dims in assets.items():
            actual = page.evaluate("""async path => { const img=new Image(); img.src='/'+path; await img.decode(); return [img.naturalWidth,img.naturalHeight]; }""",path)
            assert tuple(actual) == dims, (path,actual,dims)
        page.wait_for_selector(".profile-portrait[data-wired-frame-fit]", state="attached")
        assert page.locator(".wired-staff-livewire-chat-text p").evaluate("(el)=>getComputedStyle(el).color") == "rgb(255, 255, 255)"
        page.locator("#accountSettingsPanel [data-wired-appearance]").click()
        dlg = page.locator("#wiredAppearanceDialog")
        assert dlg.locator("select").count() == 17
        for key, value, prop, expected in [
            ("glow", "high", "--lw-glow-radius", "14px"),
            ("trim", "heavy", "--lw-frame-width", "2px"),
            ("backdrop", "muted", "--lw-background-shade", ".65"),
            ("panelopacity", "glass", "--lw-panel-alpha", ".88"),
        ]:
            dlg.locator(f"select[name={key}]").select_option(value)
            expect(page.locator("html")).to_have_attribute(f"data-lw-{key}", value)
            assert page.locator("html").evaluate("(el,prop)=>getComputedStyle(el).getPropertyValue(prop).trim()", prop) == expected
        assert frames.first.evaluate("(el)=>getComputedStyle(el).borderTopWidth") == "2px"
        assert page.locator(".wired-staff-livewire-chat-text p").evaluate("(el)=>getComputedStyle(el).color") == "rgb(255, 255, 255)"
        page.locator("body").evaluate("(el)=>el.classList.add('wired-community-space')")
        community_tabs = page.locator("#communitySectionTabs button")
        assert community_tabs.nth(0).evaluate("(el)=>getComputedStyle(el).boxShadow") != community_tabs.nth(1).evaluate("(el)=>getComputedStyle(el).boxShadow")
        composer = page.locator(".chat-composer textarea")
        assert composer.evaluate("(el)=>getComputedStyle(el).backgroundColor") == "rgb(16, 18, 22)"
        # Production sets --room-artwork, not inline background-color.
        art = page.locator(".chat-log.has-room-artwork")
        rendered_art = art.evaluate("(el)=>getComputedStyle(el).backgroundImage")
        assert "wired-livewire-w.webp" in rendered_art, rendered_art
        # Changing the actual room image must also change the painted background.
        art.evaluate("(el)=>el.style.setProperty('--room-artwork','url(/assets/wired-livewire-wordmark.webp)')")
        updated_art = art.evaluate("(el)=>getComputedStyle(el).backgroundImage")
        assert "wired-livewire-wordmark.webp" in updated_art and updated_art != rendered_art, updated_art
        page.locator("body").evaluate("(el)=>el.classList.remove('wired-community-space')")
        primary = page.locator("#testPrimary")
        danger = page.locator("#testDanger")
        base_primary = primary.evaluate("(el)=>getComputedStyle(el).backgroundImage")
        base_danger = danger.evaluate("(el)=>getComputedStyle(el).backgroundImage")
        dlg.locator("select[name=controlfinish]").select_option("machined")
        expect(page.locator("html")).to_have_attribute("data-lw-controlfinish", "machined")
        assert primary.evaluate("(el)=>getComputedStyle(el).backgroundImage") != base_primary
        assert danger.evaluate("(el)=>getComputedStyle(el).backgroundImage") == base_danger
        toggle = page.locator(".yokai-invite-track")
        unchecked = toggle.evaluate("(el)=>getComputedStyle(el).backgroundImage")
        page.locator(".yokai-invite-switch input").evaluate("(el)=>el.checked=true")
        assert toggle.evaluate("(el)=>getComputedStyle(el).backgroundImage") != unchecked
        assert page.locator(".wired-notification-switch [aria-pressed=true]").evaluate("(el)=>getComputedStyle(el).boxShadow") != page.locator(".wired-notification-switch [aria-pressed=false]").evaluate("(el)=>getComputedStyle(el).boxShadow")
        dlg.locator("select[name=framefinish]").select_option("cable")
        expect(page.locator("html")).to_have_attribute("data-lw-framefinish", "cable")
        cable_shadow = frames.first.evaluate("(el)=>getComputedStyle(el).boxShadow")
        dlg.locator("select[name=framefinish]").select_option("rail")
        assert frames.first.evaluate("(el)=>getComputedStyle(el).boxShadow") != cable_shadow
        dlg.locator("select[name=effects]").select_option("current")
        assert frames.first.evaluate("(el)=>getComputedStyle(el).animationName") != "lw-current-rail"
        page.emulate_media(reduced_motion="no-preference")
        assert frames.first.evaluate("(el)=>getComputedStyle(el).animationName") == "lw-current-rail"
        colors = frames.first.evaluate("""el => {
            const a = el.getAnimations().find(a => a.animationName === 'lw-current-rail');
            a.pause(); a.currentTime = 0;
            const start = getComputedStyle(el).borderInlineStartColor;
            a.currentTime = 3500;
            const middle = getComputedStyle(el).borderInlineStartColor;
            a.play();
            return [start, middle];
        }""")
        assert colors[0] != colors[1], colors
        dlg.locator("select[name=effects]").select_option("off")
        assert frames.first.evaluate("(el)=>getComputedStyle(el).animationName") != "lw-current-rail"
        page.emulate_media(reduced_motion="reduce")
        assert dlg.locator("select[name=background] option").count() == 5
        for background in ["carbon", "signal", "cables"]:
            dlg.locator("select[name=background]").select_option(background)
            expect(page.locator("html")).to_have_attribute("data-lw-background", background)

        dlg.locator("select[name=theme]").select_option("anarchy")
        expect(page.locator("html")).to_have_attribute("data-wired-theme", "anarchy")
        dlg.locator("[data-lw-cancel]").click()
        dlg.wait_for(state="detached")
        expect(page.locator("html")).to_have_attribute("data-wired-theme", "livewire")
        expect(page.locator("html")).to_have_attribute("data-lw-controlfinish", "standard")
        expect(page.locator("html")).to_have_attribute("data-lw-framefinish", "standard")
        expect(page.locator("html")).to_have_attribute("data-lw-effects", "static")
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
        dlg.locator("[data-lw-reset]").click()
        dlg.locator("button[type=submit]").click()
        dlg.wait_for(state="detached")
        page.reload()
        expect(page.locator("html")).to_have_attribute("data-wired-theme", "livewire")
        page.locator("#accountSettingsPanel [data-wired-appearance]").click()
        rect=dlg.bounding_box()
        assert rect and rect["width"] <= viewport["width"] and rect["height"] <= viewport["height"]
        page.screenshot(path=f"test-results/livewire-{engine.name}.png")
        assert not errors, errors
        browser.close()
        print(f"{engine.name} appearance smoke test passed")
server.shutdown()
