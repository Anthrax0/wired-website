"""Check the real inbox styles against narrow phone layouts in both engines."""
from html.parser import HTMLParser
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]

class StyleCollector(HTMLParser):
    def __init__(self):
        super().__init__()
        self.active = False
        self.blocks = []
    def handle_starttag(self, tag, attrs):
        if tag == 'style':
            self.active = True
        elif tag == 'link':
            attrs = dict(attrs)
            if attrs.get('rel') == 'stylesheet' and attrs.get('media') not in ('not all',):
                path = ROOT / attrs.get('href', '').split('?', 1)[0]
                if path.is_file():
                    self.blocks.append(path.read_text())
    def handle_endtag(self, tag):
        if tag == 'style':
            self.active = False
    def handle_data(self, data):
        if self.active:
            self.blocks.append(data)

collector = StyleCollector()
collector.feed((ROOT / 'index.html').read_text())
styles = '\n'.join(collector.blocks)
markup = '''<!doctype html><html data-wired-theme="livewire"><meta name="viewport" content="width=device-width, initial-scale=1"><style>''' + styles + '''</style>
<body><main id="app"><section id="view"><div class="wired-inbox"><aside class="inbox-scope-rail">Chats</aside><div class="inbox-main">
<article class="inbox-conversation"><button class="ghost inbox-conversation-open"><span class="inbox-community-icon">W</span><span class="inbox-conversation-copy"><strong>A very long conversation title that should not push controls off screen</strong><small>Latest message preview with a long line of text</small></span><span class="inbox-unread">99</span></button><details class="inbox-chat-options"><summary aria-label="Chat options">⋯</summary><div class="inbox-row-actions"><button>Leave chat</button></div></details></article>
</div></div></section></main></body></html>'''

with sync_playwright() as playwright:
    for engine in (playwright.chromium, playwright.webkit):
        browser = engine.launch()
        for width in (320, 375, 390, 430):
            page = browser.new_page(viewport={'width': width, 'height': 844})
            page.set_content(markup)
            summary = page.locator('.inbox-chat-options summary')
            target = summary.bounding_box()
            row = page.locator('.inbox-conversation').bounding_box()
            assert target and target['width'] >= 44 and target['height'] >= 44, (width, target)
            assert row and row['x'] >= 0 and row['x'] + row['width'] <= width + 1, (width, row)
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
            summary.click()
            assert page.locator('.inbox-row-actions button').is_visible(), width
            page.close()
        browser.close()
