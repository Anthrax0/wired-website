from pathlib import Path
from html.parser import HTMLParser
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent
class Styles(HTMLParser):
 def __init__(self): super().__init__(); self.active=False; self.blocks=[]
 def handle_starttag(self,t,a):
  if t=='style': self.active=True
 def handle_endtag(self,t):
  if t=='style': self.active=False
 def handle_data(self,d):
  if self.active: self.blocks.append(d)
p=Styles();p.feed((root/'index.html').read_text()); inline='\n'.join(p.blocks)
css='\n'.join((root/f).read_text() for f in ['wired-home-polish.css','styles.css','wired-layout.css','wired-social.css','wired-livewire.css'])+'\n'+inline
html='''<!doctype html><html data-wired-theme="livewire"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'''+css+'''</style><body data-wired-app-shell><main id="app"><section id="view"><section class="wired-home-search"><button class="ghost" id="openWiredHomeSearch">Search WIRED</button></section><section id="wiredHomeFeatured"><div class="wired-community-section-heading"><h2 id="wiredHomeFeaturedHeading">Featured Communities</h2><button id="manageFeaturedCommunities">Manage</button></div></section><section id="wiredHomeShortcuts"><h2><button id="openYourCommunities">Your Communities ›</button></h2></section><div class="wired-home-discovery single-column"><section id="wiredHomeCommunities"><div class="wired-community-section-heading"><h2><button id="openDiscoverCommunities">Discover Communities ›</button></h2><button id="homeCreateCommunity">Create</button></div><button id="viewAllCommunities">View All Communities →</button></section><section id="wiredHomeWatchTogether"><h2>Watch Together</h2><div class="wired-watch-navigation"><button data-watch-tree="live" aria-pressed="true">Live Now</button><button data-watch-tree="schedule" aria-pressed="false">Movie Nights</button><button data-watch-tree="theaters" aria-pressed="false">Theaters</button></div><div class="wired-watch-actions"><button data-watch-directory-create>Start a Global Watch Party</button><button data-watch-directory-refresh>Refresh</button></div></section><section id="wiredHomeMembers"><h2>Discover Members</h2><button id="viewAllGlobalMembers">View All Members →</button></section></div></section></main></body></html>'''
with sync_playwright() as p:
 for engine in ('chromium','webkit'):
  browser=getattr(p,engine).launch(headless=True)
  for width in (320,390,430):
   page=browser.new_page(viewport={'width':width,'height':844},is_mobile=True,has_touch=True)
   page.set_content(html,wait_until='load')
   assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (engine,width,'horizontal overflow')
   for sel in ('#openWiredHomeSearch','#manageFeaturedCommunities','#homeCreateCommunity','#viewAllCommunities','#viewAllGlobalMembers','#openYourCommunities','#openDiscoverCommunities'):
    el=page.locator(sel); assert el.is_visible() and el.bounding_box()['height']>=44,(engine,width,sel,el.bounding_box())
   assert page.locator('#wiredHomeFeaturedHeading').evaluate("el => getComputedStyle(el).borderImageSource") == 'none'
   assert page.locator('#wiredHomeFeaturedHeading').evaluate("el => getComputedStyle(el).backgroundImage") == 'none'
   page.locator('#openWiredHomeSearch').click()
   assert page.locator('[data-watch-tree]').count()==3
   page.close()
  browser.close();print(engine,'passed at 320, 390, and 430px')
