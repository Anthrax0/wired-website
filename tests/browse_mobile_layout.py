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
source = (root / 'app.js').read_text()
home_posts_js = source[source.index('function communityHomePosts('):source.index('\nfunction renderCommunityOverview(')]
post_media_js = source[source.index('function communityPostMediaMarkup('):source.index("\ndocument.addEventListener('click'",source.index('function communityPostMediaMarkup('))]
def render_home_posts(page):
    page.evaluate("""code => {
      const escapeHTML=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
      const accountPresenceMarkup=()=>'',communityPostActions=()=>'<details class="community-post-options"><summary aria-label="Post options">⋯</summary></details>';
      const communityPostImages=p=>p.metadata?.media_urls||[],isCommunityWiki=p=>p.kind==='wiki';
      const posts=[{id:'1',title:'Post with a long title that can wrap naturally on a small screen',body:'This is an actual post excerpt.',authorName:'Member name',author_id:'a',created_at:'2026-12-24T12:00:00Z',metadata:{media_urls:['https://example.invalid/a.png','https://example.invalid/b.png','https://example.invalid/c.png']},reaction_counts:{like:4},comments:[{}]},{id:'2',title:'Another post',body:'Text-only post',authorName:'Member',author_id:'b',created_at:'2026-12-24T11:00:00Z'}];
      const render=new Function('escapeHTML','accountPresenceMarkup','communityPostActions','communityPostImages','isCommunityWiki',code+';return communityHomePosts;')(escapeHTML,accountPresenceMarkup,communityPostActions,communityPostImages,isCommunityWiki);
      document.querySelector('#view').innerHTML='<section class="wired-community-overview"><section class="community-home-about"><h2>About</h2><p>Community description</p></section>'+render([...posts,{...posts[0],id:'3'}],'Featured Posts','featured')+render(posts,'Latest Posts','latest')+'</section>';
    }""",post_media_js+'\n'+home_posts_js)
with sync_playwright() as p:
    for name in ('chromium', 'webkit'):
        browser = getattr(p, name).launch()
        for width in (320, 390, 430):
            page = browser.new_page(viewport={'width': width, 'height': 844}, is_mobile=True, has_touch=True)
            page.set_content(shell + store + '</section></main></body></html>')
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (name, width, 'store overflow')
            assert page.locator('.wired-shop-shelf-head button').bounding_box()['height'] >= 44
            assert page.locator('.store-item-art').is_visible()
            page.set_content(shell.replace('<body>', '<body class="wired-community-space" style="--community-rule:#444;--community-readable-accent:#f2b4d0">') + '</section></main></body></html>')
            render_home_posts(page)
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (name,width,'community overflow')
            rows=page.locator('.community-home-posts').last.locator('.wired-home-social-post')
            first,second=rows.nth(0).bounding_box(),rows.nth(1).bounding_box()
            assert second['y']>=first['y']+first['height']-1
            assert rows.first.locator('.post-author-avatar').bounding_box()['width']==42
            assert rows.first.locator('.wired-home-post-content').inner_text().find('actual post excerpt')>=0
            assert rows.first.locator('.wired-post-images').bounding_box()['width']>=first['width']*.9
            assert rows.first.locator('.wired-post-images button').count()==3
            assert rows.last.locator('.wired-post-images').count()==0
            for button in rows.first.locator('.wired-home-post-toolbar button').all():
                assert button.bounding_box()['height']>=44
            assert rows.first.locator('[data-react-post] > span').text_content().strip()=='4'
            assert rows.first.locator('[data-react-post]').get_attribute('aria-label')=='Like post, 4 reactions'
            assert rows.first.locator('[aria-label="Open post, 1 comments"]').count()==1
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
            # Feed chrome is plain, with usable reaction controls and media intact.
            page.set_content(shell.replace('<body>', '<body class="wired-community-space" style="--community-panel:#151619;--community-rule:#444;--community-readable-accent:#f2b4d0">') + """<section class="community-feed"><div class="wired-feed-heading wired-community-section-heading"><h2 id="communityFeedTitle">Latest Posts</h2><button class="primary small">New post</button></div><nav class="community-feed-tools"><button>Topics</button><button>Leaderboard</button><button>Check in</button></nav><div class="community-feed-posts"><article class="card post" data-community-post="test"><div class="post-author-row"><button class="post-author"><span class="post-author-avatar">A</span><span class="wired-post-author-copy"><strong>Member</strong><small>Today</small></span></button><details class="community-post-options"><summary>⋯</summary></details></div><h3 class="wired-post-title">A post title</h3><p class="wired-post-body">Post body text</p><footer class="community-post-footer"><div class="post-reactions"><button class="reaction">Like 1</button><button class="reaction selected">Love 2</button></div><div class="community-post-actions"><button class="ghost small">Share post</button><button class="ghost small">Save post</button></div></footer><section class="profile-comments comment-section"><h4>Comments</h4><div class="profile-comment-list"><article class="profile-comment"><p>Comment text</p><button class="profile-comment-reply">Reply</button></article></div></section></article></div><div class="wiki-library"><button class="wiki-tile"><span class="wiki-cover">Wiki artwork</span><strong>Wiki entry</strong></button></div></section>""" + '</section></main></body></html>')
            feed = page.locator('.community-feed')
            post = feed.locator('[data-community-post]')
            assert post.evaluate("el => getComputedStyle(el).borderImageSource") == 'none'
            assert post.evaluate("el => getComputedStyle(el).backgroundImage") == 'none'
            assert feed.locator('.post-reactions .reaction').first.bounding_box()['height'] >= 44
            assert feed.locator('.post-reactions .selected').bounding_box()['height'] >= 44
            assert feed.locator('.community-post-options summary').bounding_box()['height'] >= 44
            assert feed.locator('.profile-comment-reply').bounding_box()['height'] >= 44
            assert feed.locator('.wiki-cover').is_visible()
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (name, width, 'feed overflow')
            # Store navigation fits a small screen; tab overflow stays inside the tab strip.
            page.set_content(shell + """<div class="wired-shop-heading"><div class="section-head"><div><h2>WIRED Store</h2><p class="hint">Make it yours.</p></div><button class="store-wallet store-wallet-history">Points 100</button></div></div><nav class="wired-shop-tabs"><button aria-pressed="true">Explore</button><button aria-pressed="false">Profile Aesthetics</button><button aria-pressed="false">Yokai</button><button aria-pressed="false">Gifts</button></nav><div class="wired-shop-content"><div class="wired-shop-filters" hidden><button>Equipped</button></div></div>""" + '</section></main></body></html>')
            tabs = page.locator('.wired-shop-tabs')
            assert tabs.locator('button').first.bounding_box()['height'] >= 44
            assert tabs.locator('button').first.evaluate("el => getComputedStyle(el).borderImageSource") == 'none'
            assert not page.locator('.wired-shop-filters').is_visible()
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (name, width, 'store tab overflow')
            page.set_content(shell + """<div class="yokai-sanctuary-choices"><button class="yokai-sanctuary-choice" data-yokai-view="owned"><span class="yokai-choice-symbol">☾</span><strong>My Yokai</strong><span>Visit your bonded companions</span><small>2 companions</small></button><button class="yokai-sanctuary-choice" data-yokai-view="summon"><span class="yokai-choice-symbol">✧</span><strong>Summon a Yokai</strong><span>Explore the yokai awaiting adoption</span></button></div>""" + '</section></main></body></html>')
            choices = page.locator('.yokai-sanctuary-choice')
            first, second = choices.nth(0).bounding_box(), choices.nth(1).bounding_box()
            assert first['height'] >= 44 and second['height'] >= 44
            assert second['y'] >= first['y'] + first['height'] - 1, (name, width, 'Yokai rows overlap')
            assert choices.first.evaluate("el => getComputedStyle(el).borderImageSource") == 'none'
            assert choices.first.locator('small').is_visible()
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (name, width, 'Yokai menu overflow')
            # Community home uses the same section and navigation treatment as global Home.
            page.set_content(shell.replace('<body>', '<body class="wired-community-space" data-wired-app-shell style="--community-accent:#d85a64;--community-readable-accent:#ed8a91;--community-rule:#444">') + '</section></main></body></html>')
            render_home_posts(page)
            overview = page.locator('.wired-community-overview')
            for section in overview.locator('.community-home-about,.community-home-posts').all():
                assert section.evaluate("el => getComputedStyle(el).borderImageSource") == 'none'
                assert section.evaluate("el => getComputedStyle(el).backgroundImage") == 'none'
            for heading in overview.locator('h2').all():
                assert heading.evaluate("el => getComputedStyle(el).textTransform") == 'none'
            assert overview.locator('.wired-home-social-post').count() == 5
            featured=overview.locator('.wired-home-featured-feed .wired-home-social-post')
            lead, left, right=[featured.nth(i).bounding_box() for i in range(3)]
            assert left['width'] < lead['width']*.6 and right['width'] < lead['width']*.6
            assert abs(left['y']-right['y'])<2 and right['x']>left['x']
            assert featured.first.locator('.wired-post-images').bounding_box()['y']<featured.first.locator('.wired-home-post-content').bounding_box()['y']
            assert overview.locator('.wired-community-section-heading button').first.bounding_box()['height'] >= 44
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (name, width, 'community home overflow')
            # Global directory matches the community list, without industrial frames.
            page.set_content(shell + """<div class="section-head wired-member-directory-heading"><h2>All Global Members</h2></div><label class="field">Search members<input id="globalDirectorySearch" type="search" placeholder="Search username or User ID"></label><button class="ghost" id="globalMembersBack">← Back to Home</button><div class="people-grid"><article class="card global-member-card"><button class="discover-person-result global-member-profile" data-global-member="a"><span class="profile-avatar wired-presence-avatar">A</span><span><b>Member with a very long display name</b><small>@member</small><small>WIRED Owner</small><small>Member bio</small></span><span class="discover-person-open">View profile →</span></button><div class="global-member-actions"><button class="ghost" data-directory-follow="a">Unfollow</button><button class="ghost" data-directory-chat="a">Chat</button></div></article></div>""" + '</section></main></body></html>')
            member = page.locator('.global-member-card')
            assert member.evaluate("el => getComputedStyle(el).borderImageSource") == 'none'
            assert member.evaluate("el => getComputedStyle(el).backgroundImage") == 'none'
            assert member.locator('.profile-avatar').bounding_box()['width'] == 48
            assert page.locator('#globalDirectorySearch').bounding_box()['height'] >= 44
            assert page.locator('#globalDirectorySearch').evaluate("el => getComputedStyle(el).fontSize") == '16px'
            for action in member.locator('.global-member-actions button').all():
                assert action.bounding_box()['height'] >= 44
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (name, width, 'global member directory overflow')
            # Native community shell: actual navigation markup, long names, local accents and scrollable tabs.
            nav_source = (root / 'index.html').read_text()
            nav_markup = nav_source[nav_source.index('<header id="communityNavigation"'):nav_source.index('</header>',nav_source.index('<header id="communityNavigation"'))+len('</header>')]
            nav_markup = nav_markup.replace('id="communityNavigation" hidden','id="communityNavigation"').replace('id="communitySectionTabs" aria-label="Community sections" hidden','id="communitySectionTabs" aria-label="Community sections"')
            page.set_content(shell.replace('<body>', '<body class="wired-community-space" style="--community-accent:#e6b458;--community-accent-ink:#101010;--community-readable-accent:#e6b458;--community-rule:#444;--community-panel:#151619;--community-surface:#151619">') + nav_markup + """
            <section class="wired-community-overview"><header class="wired-community-header has-community-cover"><div class="wired-community-header-main"><div class="wired-community-header-identity"><span class="wired-community-header-icon">W</span><div class="wired-community-header-copy"><h1>A long community title</h1></div></div></div></header>
            <div class="card wired-community-overview-stats"><div>12 members online</div><div>Activity</div></div>
            <div class="wired-community-overview-action"><button class="primary">New post</button><button class="ghost">Check In</button></div>
            <nav class="community-home-links"><button class="ghost">Chat Rooms</button><button class="ghost">Photos</button><button class="ghost">Members</button><button class="ghost">Wiki</button><button class="ghost">Guidelines</button></nav></section>""" + '</section></main></body></html>')
            page.evaluate("""() => {
              document.querySelector('#communityNavigationName').textContent='A Very Long Community Name That Must Fit On A Small Phone';
              document.querySelector('#communitySwitcher').innerHTML='<option>Switch community with a long name</option>';
              document.querySelector('#communitySectionTabs').innerHTML=['Home','Chats','My Profile','Featured','Latest','Wiki','Events','Photos'].map((label,i)=>'<button '+(i===0?'aria-current="page"':'')+'>'+label+'</button>').join('');
            }""")
            nav = page.locator('#communityNavigation')
            assert nav.locator('.community-navigation-identity').evaluate("el => getComputedStyle(el).backgroundColor") == 'rgb(230, 180, 88)'
            assert nav.locator('#communityNavigationName').evaluate("el => getComputedStyle(el).textOverflow") == 'ellipsis'
            assert nav.locator('#communitySwitcher').bounding_box()['height'] >= 44
            assert nav.locator('#communityMenuButton').bounding_box()['width'] >= 44
            assert nav.locator('#communitySectionTabs').evaluate("el => getComputedStyle(el).overflowX") == 'auto'
            assert nav.locator('#communitySectionTabs button[aria-current="page"]').evaluate("el => getComputedStyle(el).borderBottomColor") == 'rgb(230, 180, 88)'
            assert page.locator('.community-home-links').evaluate("el => getComputedStyle(el).flexWrap") == 'nowrap'
            assert page.locator('.wired-community-overview-action .primary').bounding_box()['height'] >= 44
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (name,width,'native community shell overflow')
            # Exercise actual badge code against permission-scoped, paginated mock RPCs.
            page.set_content(shell + """<button data-wired-flag-center>Flag Center</button><button data-community-manager-tool="flags">Flag Center</button>""" + '</section></main></body></html>')
            source = (root / 'app.js').read_text()
            badge_code = source[source.index('const flagBadgeRequests=new Map();'):source.index('window.setInterval(()=>void refreshFlagCenterBadges()')]
            result = page.evaluate("""async () => {
              let wiredStaffAccess=true;
              const state={user:{id:'staff'},page:'community',activeCommunity:{id:'community-a'},activeCommunityRole:'mod'};
              const calls=[], totals={global:23,'community-a':2};
              const sb={rpc:(name,args)=>({select:async fields=>{
                calls.push(args);
                const count=Math.max(0,Math.min(21,totals[args.p_community||'global']-args.p_offset));
                return {data:Array.from({length:count},(_,i)=>({report_id:String(i),source:'reports'})),error:null};
              }})};
              """ + badge_code + """
              const wait=async()=>{for(let i=0;i<30&&flagBadgeRequests.size;i++)await new Promise(r=>setTimeout(r,5));};
              const value=selector=>document.querySelector(selector+' [data-flag-count]')?.textContent;
              await refreshFlagCenterBadges();await wait();
              const first=[value('[data-wired-flag-center]'),value('[data-community-manager-tool]')];
              totals.global=0;totals['community-a']=1;
              await refreshFlagCenterBadges();await wait();
              const second=[value('[data-wired-flag-center]'),value('[data-community-manager-tool]')];
              wiredStaffAccess=false;state.activeCommunityRole='member';
              const before=calls.length;await refreshFlagCenterBadges();await wait();
              return {first,second,blocked:calls.length===before,hidden:[...document.querySelectorAll('[data-flag-count]')].every(el=>el.hidden),paged:calls.some(a=>a.p_community===null&&a.p_offset===20),openOnly:calls.every(a=>a.p_status==='open')};
            }""")
            assert result == {'first':['23','2'],'second':['0','1'],'blocked':True,'hidden':True,'paged':True,'openOnly':True}, result
            page.close()
        browser.close()
        print(name, 'mobile Store and community fixtures passed')
