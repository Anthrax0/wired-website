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
            # Verify actual directory renderer places featured members first, without dropping normal listings.
            source=(root/'app.js').read_text()
            directory_js=source[source.index('function communityDirectoryRows('):source.index('async function refreshCommunityDirectory(')]
            result=page.evaluate("""code=>{
              const state={user:{id:'viewer'},activeCommunity:{id:'community'},communityMemberLevels:{}};
              const communityDirectoryResult={communityId:'community',userId:'viewer',page:0,memberCount:2,recentCount:2,rows:[{user_id:'a',username:'Featured member',role:'member',on_page:true,featured_at:'2026-12-24T12:00:00Z'},{user_id:'b',username:'Other member',role:'member',on_page:true}]};
              const escapeHTML=x=>String(x),communityAvatarWithBadge=()=>'<span class="member-avatar">M</span>',aiBotBadge=()=>'';
              const render=new Function('state','communityDirectoryResult','escapeHTML','communityAvatarWithBadge','aiBotBadge',code+';return communityDirectoryMarkup;')(state,communityDirectoryResult,escapeHTML,communityAvatarWithBadge,aiBotBadge);
              const host=document.querySelector('#communityMemberDirectory');
              host.innerHTML=render();
              const featured=host.querySelector('.wired-featured-members');
              const first=host.firstElementChild===featured;
              const profiles=Array.from(featured.querySelectorAll('[data-directory-profile]')).map(el=>el.dataset.directoryProfile);
              const normal=host.querySelectorAll('[data-directory-profile="a"]').length===2;
              communityDirectoryResult.rows[0].featured_at=null;
              host.innerHTML=render();
              return {first,profiles,normal,empty:!host.querySelector('.wired-featured-members')};
            }""",directory_js)
            assert result=={'first':True,'profiles':['a'],'normal':True,'empty':True},result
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
            # My Yokai uses the Home heading scale and compact controls even with industrial trim.
            native_shell=shell.replace('<html data-wired-theme="livewire">','<html data-wired-theme="livewire" data-lw-edge="industrial" data-lw-controlfinish="machined" data-lw-trim="heavy">').replace('<body>','<body data-wired-app-shell>')
            page.set_content(native_shell + """<button class="ghost yokai-sanctuary-back" data-yokai-view="home">← Yokai Hollow</button><section class="pet-section wired-owned-yokai"><div class="section-head"><h2>My Yokai</h2><span class="hint">2 of 5 companions</span></div><div class="wired-yokai-filter-row"><label class="field wired-yokai-sort"><span>Sort</span><select data-owned-yokai-sort><option>Rarity</option></select></label><label class="community-joined-toggle"><input type="checkbox" id="yokaiCareReadyOnly"> Care ready only</label><p id="yokaiCareFilterEmpty" hidden>All care actions cooling down</p></div><section class="yokai-rarity-group"><h3 class="yokai-rarity-heading">Common (1)</h3><div class="pet-collection"><article class="pet-card" data-owned-yokai="1"><div class="pet-card-top"><span class="pet-rarity">Common</span><span class="pet-level">LVL 45</span></div><div class="pet-creature yokai-owned-art"><img class="yokai-portrait-image" alt="Yokai" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3C/svg%3E"></div><button class="pet-action">Feed</button></article></div></section></section>""" + '</section></main></body></html>')
            for selector in ('.yokai-sanctuary-back','.wired-owned-yokai h2','.pet-card'):
                assert page.locator(selector).evaluate("el => getComputedStyle(el).borderImageSource")=='none', (name,width,selector)
            assert page.locator('.wired-owned-yokai h2').bounding_box()['height'] < 44
            assert page.locator('.yokai-sanctuary-back').bounding_box()['height'] >= 44
            assert page.locator('[data-owned-yokai-sort]').bounding_box()['height'] >= 44
            assert not page.locator('#yokaiCareFilterEmpty').is_visible()
            assert page.locator('.pet-action').bounding_box()['height'] >= 44
            assert page.locator('.yokai-portrait-image').is_visible()
            assert page.locator('.pet-card').bounding_box()['y']-page.locator('.yokai-sanctuary-back').bounding_box()['y']<300
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (name,width,'My Yokai overflow')
            for cls in ('wired-profile-page','manager-panel','wired-all-communities','wired-inbox'):
                page.set_content(native_shell + '<section class="'+cls+'"><div class="section-head"><h2>Page heading</h2></div></section></section></main></body></html>')
                assert page.locator('.section-head h2').evaluate("el => getComputedStyle(el).borderImageSource")=='none', (name,width,cls)
            # Remaining utility pages use the same restrained headings, touch controls and forms.
            for section_id,section_class in (('communityEventsPanel',''),('communitySharedFolder',''),('communityMemberSettings',''),('','bug-report-page'),('','global-chat-section')):
                page.set_content(native_shell + '<section id="'+section_id+'" class="'+section_class+'"><h2>Section title</h2><form class="bug-report-form"><label class="field">Name<input type="text"></label><label class="field">Category<select><option>General</option></select></label><button class="primary">Save</button></form></section></section></main></body></html>')
                for control in page.locator('form :is(input,select,button)').all():
                    assert control.bounding_box()['height']>=44
                    assert control.evaluate("el => getComputedStyle(el).borderImageSource")=='none', (name,width,section_id,section_class)
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (name,width,section_id,section_class)
            page.set_content(native_shell + '<div class="section-head"><h2>Create a Community</h2></div><div class="card form-card"><form id="communityForm"><label class="field">Name<input required></label><button class="primary">Create community</button></form></div></section></main></body></html>')
            assert page.locator('.section-head h2').evaluate("el => getComputedStyle(el).borderImageSource")=='none'
            assert page.locator('#communityForm input').bounding_box()['height']>=44
            # Real post options renderer: role and target protection, not merely hidden CSS.
            page.set_content(native_shell.replace('<body data-wired-app-shell>','<body data-wired-app-shell class="wired-community-space" style="--community-readable-accent:#bfa3ff;--community-accent:#8955dd">') + '<div class="community-main"></div></section></main></body></html>')
            menu_js=source[source.index('function communityPostActions('):source.index('\nfunction openOwnCommunityPostAction(')]
            page.evaluate("""code => {
              const state={user:{id:'staff'},page:'community',activeCommunityRole:'mod',activeCommunity:{id:'c',owner_id:'owner'},canFeatureCommunityPosts:true,communityPostCollections:{featured:new Map()}};
              const post={id:'post',author_id:'member'};
              let role='member',permissions=new Set(['content_moderation','warnings','strikes','bans']);
              const communityContentPermissionEnabled=key=>permissions.has(key);
              const activeCommunityFeature=value=>!!value;
              const sb={from:()=>({select(){return this},eq(){return this},maybeSingle:async()=>({data:{role},error:null})})};
              const openProfileReportDialog=(title,html)=>{const d=document.createElement('dialog');d.innerHTML='<h2>'+title+'</h2>'+html+'<button data-profile-report-close>Close</button>';document.body.append(d);d.showModal();d.addEventListener('close',()=>d.remove(),{once:true});return d;};
              const hide=async(c,id,action)=>{window.modCall=[c.id,id,action];return true;};
              new Function('state','communityContentPermissionEnabled','activeCommunityFeature','sb','openProfileReportDialog','changeCommunityPostVisibility','post','codeRole',code+';window.menuItems=(sanction)=>communityPostOptionItems(post,sanction).map(x=>x[0]);window.setFeature=()=>state.communityPostCollections.featured.set(post.id,{});window.openOptions=()=>openCommunityPostOptions(post);document.querySelector(".community-main").innerHTML=communityPostActions(post);')(state,communityContentPermissionEnabled,activeCommunityFeature,sb,openProfileReportDialog,hide,post,role);
              window.limitPermissions=()=>{permissions=new Set();state.canFeatureCommunityPosts=false;};
              window.setTargetRole=value=>{role=value;};
            }""",menu_js)
            assert page.locator('[data-open-post-options]').bounding_box()['height']>=44
            assert page.evaluate('menuItems(false)')==['flag','feature','disable']
            page.evaluate('setFeature();openOptions()')
            sheet=page.locator('dialog[data-post-options-sheet]')
            sheet.locator('[data-post-menu-action="ban"]').wait_for(state='visible')
            assert sheet.locator('[data-post-menu-action="unfeature"]').is_visible()
            assert sheet.locator('[data-post-menu-action="strike"]').is_visible()
            assert sheet.locator('[data-post-menu-action="warning"]').is_visible()
            assert sheet.locator('[data-post-menu-action="disable"]').bounding_box()['height']>=44
            assert sheet.evaluate("el => getComputedStyle(el).borderImageSource")=='none'
            sheet.locator('[data-post-menu-action="disable"]').click()
            assert page.evaluate('modCall')==['c','post','hide']
            sheet.wait_for(state='detached')
            page.evaluate('setTargetRole("mod");openOptions()')
            sheet.locator('[data-post-option-status]').wait_for(state='attached')
            page.wait_for_function("document.querySelector('[data-post-option-status]').textContent===''",timeout=5000)
            assert sheet.locator('[data-post-menu-action="ban"]').count()==0
            page.evaluate('document.querySelector("dialog[data-post-options-sheet]").close()')
            sheet.wait_for(state='detached')
            page.evaluate('limitPermissions()')
            assert page.evaluate('menuItems(true)')==['flag']
            # Community chats and photos use flat headings and underlined tabs.
            page.set_content(native_shell.replace('<body data-wired-app-shell>','<body data-wired-app-shell class="wired-community-space" style="--community-accent:#8955dd;--community-readable-accent:#bfa3ff;--community-rule:#444">') + """<div class="community-main"><section id="communityChatList"><div class="wired-community-section-heading"><h2>Community Chats</h2></div><div class="community-chat-switcher"><button class="ghost" aria-pressed="false">My Chats</button><button class="ghost" aria-pressed="true">Public Rooms</button></div><button class="ghost community-chat-row">Public chat</button><details class="wired-room-directory" open><summary>Browse member rooms</summary><div class="wired-room-directory-tools"><button class="primary small" data-room-create>Create chat room</button><label class="field">Sort rooms<select data-room-sort><option>Newest</option></select></label></div></details></section><section id="communitySharedFolder"><div class="section-head"><h2>Photos</h2><button class="primary small" data-gallery-upload>Upload</button></div><label class="field">Album<select data-gallery-album><option>All photos</option></select></label></section></div>""" + '</section></main></body></html>')
            for selector in ('#communityChatList h2','#communitySharedFolder h2','#communitySharedFolder','.community-chat-switcher','.community-chat-row','.wired-room-directory'):
                assert page.locator(selector).evaluate("el => getComputedStyle(el).borderImageSource")=='none', (name,width,selector)
            assert page.locator('.community-chat-switcher [aria-pressed="true"]').evaluate("el => getComputedStyle(el).borderBottomColor")=='rgb(137, 85, 221)'
            assert page.locator('#communitySharedFolder [data-gallery-upload]').bounding_box()['height']>=44
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            # Expedition controls belong to each care sheet, with a single shared daily allowance.
            source=(root/'app.js').read_text()
            expedition_js=source[source.index('const yokaiExpeditionPending=new Map();'):source.index('function renderPetParadise(')]
            page.set_content(native_shell + '<article class="pet-card" data-owned-yokai="a"></article><article class="pet-card" data-owned-yokai="b"></article></section></main></body></html>')
            page.evaluate("""code=>{
              const state={user:{id:'owner'},page:'pets',yokaiSanctuaryView:'owned'};
              const pets=[{id:'a',nickname:'A'},{id:'b',nickname:'B'}];
              let active=null,used=false;
              window.expeditionCalls=[];
              const sb={rpc:async (name,args)=>{
                expeditionCalls.push(args);
                if(args.p_action==='start'){active={id:'trip',pet_id:args.p_pet,ready_at:new Date(Date.now()-1000).toISOString(),xp:6,points:3};used=true;}
                if(args.p_action==='claim'){active=null;return {data:{xp:6,points:3}};}
                return {data:{active,can_start:!used,server_time:new Date().toISOString()}};
              }};
              const escapeHTML=String,yokaiCompanionName=name=>name,yokaiRechargeLabel=()=>'',updateYokaiCareFilter=()=>{},toast=()=>{},errorText=String;
              const loadPetParadise=async()=>{},loadGlobalStore=async()=>{},renderPetParadise=()=>{window.expeditionClaimed=true;};
              new Function('state','pets','sb','escapeHTML','yokaiCompanionName','yokaiRechargeLabel','updateYokaiCareFilter','toast','errorText','loadPetParadise','loadGlobalStore','renderPetParadise',code+';document.querySelectorAll("[data-owned-yokai]").forEach((card,i)=>card.innerHTML=yokaiExpeditionCareMarkup(pets[i]));bindYokaiCareExpeditions(document.querySelector("#view"),pets);')(state,pets,sb,escapeHTML,yokaiCompanionName,yokaiRechargeLabel,updateYokaiCareFilter,toast,errorText,loadPetParadise,loadGlobalStore,renderPetParadise);
            }""",expedition_js)
            first=page.locator('[data-care-expedition="a"]')
            second=page.locator('[data-care-expedition="b"]')
            second.locator('select').select_option('120')
            second.get_by_role('button',name='Start expedition').click()
            second.get_by_role('button',name='Claim rewards').wait_for()
            assert first.get_by_role('button',name='Start expedition').count()==0
            assert 'B is on an expedition' in first.inner_text()
            assert page.evaluate('expeditionCalls.filter(x=>x.p_action==="start")')==[{'p_action':'start','p_pet':'b','p_minutes':120}]
            second.get_by_role('button',name='Claim rewards').click()
            page.wait_for_function('window.expeditionClaimed===true')
            assert page.evaluate('expeditionCalls.filter(x=>x.p_action==="claim")')==[{'p_action':'claim','p_expedition':'trip'}]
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
            # Actual post menu: compact dropdown, member actions, role-scoped staff actions.
            page.set_content(native_shell.replace('<body data-wired-app-shell>','<body data-wired-app-shell class="wired-community-space">') + '<div class="community-main"><article class="post"><div class="post-author-row" style="display:flex"><span>Author</span></div></article></div></section></main></body></html>')
            menu_code=source[source.index('function communityPostActions(post){'):source.index('\nfunction openOwnCommunityPostAction(',source.index('function communityPostActions(post){'))]
            page.evaluate("""code => {
              const state={user:{id:'viewer'},page:'community',activeCommunity:{id:'c',owner_id:'viewer'},activeCommunityRole:'member',canFeatureCommunityPosts:false,communityPostCollections:{saved:new Map(),featured:new Map()}};
              const post={id:'p',author_id:'author'};
              const communityContentPermissionEnabled=()=>state.activeCommunityRole==='owner';
              const activeCommunityFeature=()=>false;
              const sb={from:()=>({select(){return this},eq(){return this},maybeSingle:async()=>({data:{role:'member'},error:null})})};
              const toggleCommunityPostCollection=async b=>state.communityPostCollections.saved.set(b.dataset.postId,true);
              const create=new Function('state','communityContentPermissionEnabled','activeCommunityFeature','sb','toggleCommunityPostCollection',code+';return {communityPostActions,bindCommunityPostOptions};');
              const api=create(state,communityContentPermissionEnabled,activeCommunityFeature,sb,toggleCommunityPostCollection);
              const row=document.querySelector('.post-author-row');
              row.insertAdjacentHTML('beforeend',api.communityPostActions(post));
              api.bindCommunityPostOptions(row.querySelector('[data-post-dropdown]'),post);
              window.promoteForFixture=()=>{state.activeCommunityRole='owner';state.canFeatureCommunityPosts=true;};
            }""",menu_code)
            dropdown=page.locator('[data-post-dropdown]')
            assert not dropdown.locator('.wired-post-dropdown-panel').is_visible()
            dropdown.locator('summary').click()
            assert dropdown.get_by_role('button',name='Flag post').is_visible()
            assert dropdown.get_by_role('button',name='Save to favorites').is_visible()
            assert dropdown.get_by_role('button',name='Repost',exact=True).is_visible()
            assert dropdown.get_by_role('button',name='Ban member').count()==0
            assert dropdown.locator('summary').bounding_box()['height']>=44
            dropdown.get_by_role('button',name='Save to favorites').click()
            dropdown.locator('summary').click()
            dropdown.get_by_role('button',name='Remove from favorites').wait_for()
            page.keyboard.press('Escape')
            assert not dropdown.locator('.wired-post-dropdown-panel').is_visible()
            page.evaluate('promoteForFixture()')
            dropdown.locator('summary').click()
            dropdown.get_by_role('button',name='Issue warning').wait_for()
            for title in ('Disable post','Issue strike','Ban member','Feature post'):
                assert dropdown.get_by_role('button',name=title,exact=True).count()==1
            panel=dropdown.locator('.wired-post-dropdown-panel').bounding_box()
            assert panel['x']>=0 and panel['x']+panel['width']<=width+1
            page.keyboard.press('Escape')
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
