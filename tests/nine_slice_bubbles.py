"""Geometry checks for illustrated bubbles. No production login or data."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[1]
with sync_playwright() as p:
    for engine in (p.chromium, p.webkit):
        browser = engine.launch()
        for width in (320, 390, 1280):
            page = browser.new_page(viewport={"width": width, "height": 850})
            page.goto((ROOT / "nine-slice-bubble-test.html").as_uri())
            page.wait_for_function("document.querySelector('#results').textContent.length > 0")
            page.wait_for_function("document.querySelectorAll('[data-original-status=ready]').length === 18")
            assert page.locator(".original-emo-kitty[data-kind=one]").bounding_box()["width"] <= 48
            assert page.locator(".original-glitched[data-kind=one]").bounding_box()["width"] <= 50
            assert page.locator(".original-citrus[data-kind=one]").bounding_box()["width"] <= 46
            assert page.locator(".original-boneyard[data-kind=one]").bounding_box()["width"] <= 60
            assert page.locator("#examples section").count() == 21
            assert page.locator("#results").inner_text().startswith("Geometry checks passed"), page.locator("#results").inner_text()
            # Retain the CSS of actual production bubbles as well as the isolated preview.
            page.add_style_tag(path=str(ROOT / "styles.css"))
            page.add_style_tag(path=str(ROOT / "wired-bubbles.css"))
            page.evaluate("verify()")
            assert page.locator("#results").inner_text().startswith("Geometry checks passed"), page.locator("#results").inner_text()
            page.locator("#sample").fill("A" * 200 + "\n\nSecond line")
            assert page.locator("#results").inner_text().startswith("Geometry checks passed"), page.locator("#results").inner_text()
            page.close()
        browser.close()
