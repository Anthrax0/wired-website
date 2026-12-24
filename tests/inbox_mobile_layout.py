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
<label class="field">Find a conversation<input type="search" data-global-chat-search></label><nav aria-label="Conversation type" style="display:flex;gap:6px;overflow-x:auto;padding:4px 0"><button type="button" class="primary small" data-inbox-type="all" aria-pressed="true">All</button><button type="button" class="ghost small" data-inbox-type="direct" aria-pressed="false">Direct</button><button type="button" class="ghost small" data-inbox-type="group" aria-pressed="false">Groups</button></nav><div class="inbox-secondary"><label class="inbox-unread-toggle" style="display:inline-flex;align-items:center;gap:6px"><input type="checkbox" id="inboxUnreadOnly">Unread only</label><details class="inbox-room-directory"><summary>Browse public rooms</summary></details><button type="button" class="ghost small" id="clearInboxFilters" disabled>Clear Filters</button></div>
<article class="inbox-conversation"><button class="ghost inbox-conversation-open"><span class="inbox-community-icon">W</span><span class="inbox-conversation-copy"><strong>A very long conversation title that should not push controls off screen</strong><small>Latest message preview with a long line of text</small></span><span class="inbox-unread">99</span></button><details class="inbox-chat-options"><summary aria-label="Chat options">⋯</summary><div class="inbox-row-actions"><button>Leave chat</button></div></details></article>
</div></div></section></main></body></html>'''

with sync_playwright() as playwright:
    for engine in (playwright.chromium, playwright.webkit):
        browser = engine.launch()
        for width in (320, 375, 390, 430):
            page = browser.new_page(viewport={'width': width, 'height': 844})
            page.set_content(markup)
            clear = page.locator('#clearInboxFilters')
            assert not clear.is_visible(), width
            clear.evaluate("el => el.disabled = false")
            assert clear.is_visible(), width
            assert page.locator('.inbox-unread-toggle').bounding_box()['height'] >= 44, width
            for button in page.locator('[data-inbox-type]').all():
                assert button.bounding_box()['height'] >= 44, width
            page.locator('#inboxUnreadOnly').check()
            assert page.locator('#inboxUnreadOnly').is_checked(), width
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
