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
            html = """<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="/assets/wired-anarchy-icon.svg"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/wired-layout.css"><link rel="stylesheet" href="/wired-social.css"><link rel="stylesheet" href="/wired-livewire.css"><script src="/wired-appearance.js"></script><script defer src="/profile-frame-fit.js"></script></head><body><header class="topbar"><a class="brand"><span class="brand-lettering">WIRED</span></a></header><main id="app"><section id="view"><div id="accountSettingsPanel"><h2 class="section-head">Account</h2></div><div class="profile-portrait wired-staff-livewire-frame" style="width:100px;height:100px"><span class="profile-portrait-photo">W</span></div><div class="profile-chat-text wired-staff-livewire-chat-text"><p>White text preview</p></div></section></main><dialog id="wiredGlobalMenu"><div class="wired-drawer-scroll"></div></dialog></body></html>"""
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
        dlg = page.locator("#wiredAppearanceDialog")
        assert dlg.locator("details:not([open])").count() == 3
        dlg.get_by_text("Layout & readability", exact=True).click()
        dlg.locator("select[name=contrast]").select_option("high")
        dlg.locator("select[name=heading]").select_option("line")
        dlg.get_by_text("Materials & lighting", exact=True).click()
        dlg.locator("select[name=border]").select_option("cable")
        dlg.locator("select[name=effects]").select_option("flow")
        sample=dlg.locator(".lw-style-preview")
        expect(sample.locator(".lw-current-track")).to_be_hidden()
        page.emulate_media(reduced_motion="no-preference")
        expect(sample.locator(".lw-current-track")).to_be_visible()
        assert sample.locator("rect").evaluate("(el)=>getComputedStyle(el).animationName") == "lw-current-flow"
        dlg.locator("select[name=effects]").select_option("off")
        expect(sample.locator(".lw-current-track")).to_be_hidden()
        dlg.locator("select[name=effects]").select_option("flow")
        page.emulate_media(reduced_motion="reduce")
        expect(page.locator("html")).to_have_attribute("data-lw-contrast", "high")
        expect(page.locator("html")).to_have_attribute("data-lw-heading", "line")
        assert page.locator("html").evaluate("(el)=>getComputedStyle(el).getPropertyValue('--lw-ink').trim()") == "#ffffff"
        page.locator("#wiredAppearanceDialog button[type=submit]").click()
        page.locator("#wiredAppearanceDialog").wait_for(state="detached")
        page.reload()
        expect(page.locator("html")).to_have_attribute("data-wired-theme", "livewire")
        expect(page.locator("html")).to_have_attribute("data-lw-contrast", "high")
        expect(page.locator("html")).to_have_attribute("data-lw-heading", "line")
        expect(page.locator("html")).to_have_attribute("data-lw-border", "cable")
        expect(page.locator("html")).to_have_attribute("data-lw-effects", "flow")
        for path, dims in assets.items():
            actual = page.evaluate("""async path => { const img=new Image(); img.src='/'+path; await img.decode(); return [img.naturalWidth,img.naturalHeight]; }""",path)
            assert tuple(actual) == dims, (path,actual,dims)
        page.wait_for_selector(".profile-portrait[data-wired-frame-fit]", state="attached")
        assert page.locator(".wired-staff-livewire-chat-text p").evaluate("(el)=>getComputedStyle(el).color") == "rgb(255, 255, 255)"
        page.locator("#accountSettingsPanel [data-wired-appearance]").click()
        dlg = page.locator("#wiredAppearanceDialog")
        assert dlg.locator("select").count() == 14
        dlg.get_by_text("Layout & readability", exact=True).click()
        dlg.locator("select[name=contrast]").select_option("standard")
        dlg.locator("select[name=theme]").select_option("anarchy")
        expect(page.locator("html")).to_have_attribute("data-wired-theme", "anarchy")
        dlg.locator("[data-lw-cancel]").click()
        dlg.wait_for(state="detached")
        expect(page.locator("html")).to_have_attribute("data-wired-theme", "livewire")
        expect(page.locator("html")).to_have_attribute("data-lw-contrast", "high")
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
        expect(page.locator("html")).to_have_attribute("data-lw-contrast", "standard")
        expect(page.locator("html")).to_have_attribute("data-lw-heading", "metal")
        expect(page.locator("html")).to_have_attribute("data-lw-border", "steel")
        expect(page.locator("html")).to_have_attribute("data-lw-effects", "static")
        rect=dlg.bounding_box()
        assert rect and rect["width"] <= viewport["width"] and rect["height"] <= viewport["height"]
        page.screenshot(path=f"test-results/livewire-{engine.name}.png")
        assert not errors, errors
        browser.close()
        print(f"{engine.name} appearance smoke test passed")
server.shutdown()
