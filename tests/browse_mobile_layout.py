from pathlib import Path
from html.parser import HTMLParser
from playwright.sync_api import sync_playwright
root = Path(__file__).resolve().parent.parent
class HeadStyles(HTMLParser):
    def __init__(self):
        super().__init__()
        self.in_style = False
        self.chunks = []
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'style':
            self.in_style = True
        if tag == 'link' and attrs.get('rel') == 'stylesheet' and attrs.get('media') != 'not all':
            path = (attrs.get('href') or '').split('?')[0]
            file = root / path
            if file.is_file():
                self.chunks.append(file.read_text())
    def handle_endtag(self, tag):
        if tag == 'style':
            self.in_style = False
    def handle_data(self, data):
        if self.in_style:
            self.chunks.append(data)
parser = HeadStyles()
parser.feed((root / 'index.html').read_text().split('</head>')[0])
styles = '\n'.join(parser.chunks)
shell = '<!doctype html><html data-wired-theme="livewire"><meta name="viewport" content="width=device-width,initial-scale=1"><style>' + styles + '</style><body><main id="app"><section id="view">'
store = """<div class="store-heading wired-shop-heading"><h2>WIRED Store</h2></div>
<div class="wired-shop-content"><div class="wired-shop-home"><section class="wired-shop-shelf"><div class="wired-shop-shelf-head">
<h3>Profile Frames</h3><button type="button" data-store-section="profile">See all ›</button></div>
<div class="wired-shop-shelf-track"><button type="button" class="wired-shop-shelf-item"><div class="store-item-art">Artwork</div><strong>Frame</strong></button></div></section></div></div>"""
community = """<section class="wired-community-overview"><section class="community-home-posts"><div class="wired-community-section-heading"><h2>Latest Posts</h2><button>View all</button></div>
<div class="community-home-post-grid community-home-latest-grid">
<button class="ghost community-home-post" data-community-home-post="1"><img alt="" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='56' height='56'%3E%3C/svg%3E"><span><strong>Post with a long title that can wrap naturally on a small screen</strong><small>Member name</small></span></button>
<button class="ghost community-home-post" data-community-home-post="2"><span><strong>Another post</strong><small>Member</small></span></button>
</div></section></section>"""
with sync_playwright() as p:
    for name in ('chromium', 'webkit'):
        browser = getattr(p, name).launch()
        for width in (320, 390, 430):
            page = browser.new_page(viewport={'width': width, 'height': 844}, is_mobile=True, has_touch=True)
            page.set_content(shell + store + '</section></main></body></html>')
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (name, width, 'store overflow')
            assert page.locator('.wired-shop-shelf-head button').bounding_box()['height'] >= 44
            assert page.locator('.store-item-art').is_visible()
            page.set_content(shell + community + '</section></main></body></html>')
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (name, width, 'community overflow')
            rows = page.locator('.community-home-latest-grid .community-home-post')
            first, second = rows.nth(0).bounding_box(), rows.nth(1).bounding_box()
            assert first['height'] >= 68 and second['height'] >= 68
            assert second['y'] >= first['y'] + first['height'] - 1, (name, width, 'rows overlap')
            assert page.locator('.community-home-post img').bounding_box()['width'] == 56
            assert page.locator('[data-community-home-post="2"]').is_visible()
            # Local member directory retains avatars and accessible follow actions.
            page.set_content(shell.replace('<body>', '<body class="wired-community-space" style="--community-panel:#151619;--community-rule:#444;--community-readable-accent:#f2b4d0">') + """<section id="communityMemberDirectory" class="community-directory"><details open class="community-directory-activity"><summary>Who’s online</summary><div data-directory-online><strong class="community-directory-online-count">Members online (1)</strong><div class="community-directory-online-list"><button data-directory-profile="a"><span class="member-avatar">A</span><span class="community-directory-name">Member</span></button></div></div></details><h2>All Members (1)</h2><h3>Leaders</h3><ul><li><button class="community-directory-profile" data-directory-profile="a"><span class="member-avatar">A</span><span class="community-directory-name"><strong>VeryLongMemberNameThatNeedsToWrap</strong><small>Owner</small></span></button><button class="ghost small community-directory-follow">Follow</button></li></ul></section>""" + '</section></main></body></html>')
            directory = page.locator('#communityMemberDirectory')
            assert directory.evaluate("el => getComputedStyle(el).borderImageSource") == 'none'
            assert directory.locator('h3').evaluate("el => getComputedStyle(el).backgroundImage") == 'none'
            assert directory.locator('summary').bounding_box()['height'] >= 44
            assert directory.locator('.community-directory-follow').bounding_box()['height'] >= 44
            assert directory.locator('li .member-avatar').is_visible()
            assert directory.locator('li small').inner_text() == 'Owner'
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (name, width, 'member directory overflow')
            page.close()
        browser.close()
        print(name, 'mobile Store and community fixtures passed')
