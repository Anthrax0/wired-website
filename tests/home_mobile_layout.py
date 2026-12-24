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
html='''<!doctype html><html data-wired-theme="livewire"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'''+css+'''</style><body data-wired-app-shell><main id="app"><section id="view"><section class="wired-home-search"><button class="ghost" id="openWiredHomeSearch">Search WIRED</button></section><section id="wiredHomeFeatured"><div class="wired-community-section-heading"><h2 id="wiredHomeFeaturedHeading">Featured Communities</h2><button id="manageFeaturedCommunities">Manage</button></div></section><section id="wiredHomeShortcuts"><h2><button id="openYourCommunities">Your Communities ›</button></h2></section><div class="wired-home-discovery single-column"><section id="wiredHomeCommunities"><div class="wired-community-section-heading"><h2>Discover Communities</h2><button id="homeCreateCommunity">Create</button></div><button id="viewAllCommunities">View All Communities →</button></section><section id="wiredHomeWatchTogether"><h2>Watch Together</h2><div class="wired-watch-navigation"><button data-watch-tree="live" aria-pressed="true">Live Now</button><button data-watch-tree="schedule" aria-pressed="false">Movie Nights</button><button data-watch-tree="theaters" aria-pressed="false">Theaters</button></div><div class="wired-watch-actions"><button data-watch-directory-create>Start a Global Watch Party</button><button data-watch-directory-refresh>Refresh</button></div></section><section id="wiredHomeMembers"><h2>Discover Members</h2><button id="viewAllGlobalMembers">View All Members →</button></section></div></section></main></body></html>'''
with sync_playwright() as p:
 for engine in ('chromium','webkit'):
  browser=getattr(p,engine).launch(headless=True)
  for width in (320,390,430):
   page=browser.new_page(viewport={'width':width,'height':844},is_mobile=True,has_touch=True)
   page.set_content(html,wait_until='load')
   assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (engine,width,'horizontal overflow')
   for sel in ('#openWiredHomeSearch','#manageFeaturedCommunities','#homeCreateCommunity','#viewAllCommunities','#viewAllGlobalMembers','#openYourCommunities'):
    el=page.locator(sel); assert el.is_visible() and el.bounding_box()['height']>=44,(engine,width,sel,el.bounding_box())
   assert page.locator('#wiredHomeFeaturedHeading').evaluate("el => getComputedStyle(el).borderImageSource") == 'none'
   assert page.locator('#wiredHomeFeaturedHeading').evaluate("el => getComputedStyle(el).backgroundImage") == 'none'
   # Exercise the real Home card class structure and shared signed-in navigation.
   page.evaluate("""() => {
     document.body.insertAdjacentHTML('afterbegin','<header class="topbar"><a class="brand" href="#">WIRED</a><div class="header-actions"><div class="header-notification-stack"><button id="notificationsBtn" aria-label="Global notifications"><span class="wired-notification-icon" aria-hidden="true">♢</span></button></div></div></header>');
     document.querySelector('#app').insertAdjacentHTML('afterbegin','<nav class="tabs" aria-label="Main navigation"><button class="tab active" data-page="home">Home</button><button class="tab" data-page="chats">Chats</button><button class="tab" data-page="pets">Yokai</button><button class="tab" data-page="store">Store</button><button class="tab" data-page="profile">Me</button></nav>');
     document.body.insertAdjacentHTML('beforeend','<footer>WIRED</footer>');
     const card='<article class="amino-community-card" style="--community-cover:url(https://example.invalid/assets/wired-livewire-w.webp)"><div class="amino-card-shade"></div><div class="amino-community-icon"><span>W</span></div><span class="amino-category">Community</span><div class="amino-card-content"><h3>A community with a long name</h3><p>A long description for the test community</p><div class="amino-card-actions"><button class="amino-enter" data-open-community="test">Enter Community</button><span class="amino-status">Joined</span></div></div><button class="ghost" aria-label="Hold and drag to reorder community; use arrow keys to move" style="position:absolute;bottom:5px;right:5px;z-index:5">⠿</button></article>';
     document.querySelector('#wiredHomeShortcuts').insertAdjacentHTML('beforeend','<div class="amino-community-grid">'+card.repeat(5)+'</div>');
   }""")
   assert not page.locator('footer').is_visible()
   assert page.locator('.topbar').evaluate("el => getComputedStyle(el).backgroundImage") == 'none'
   assert page.locator('#app > .tabs').evaluate("el => getComputedStyle(el).backgroundImage") == 'none'
   shelf=page.locator('#wiredHomeShortcuts .amino-community-grid')
   assert shelf.evaluate('el => el.scrollWidth > el.clientWidth'), (engine,width)
   card=shelf.locator('.amino-community-card').first
   assert card.evaluate("el => getComputedStyle(el).borderImageSource") == 'none'
   action=card.locator('[data-open-community]')
   handle=card.locator('[aria-label^="Hold and drag"]')
   assert action.bounding_box()['height']>=44 and handle.bounding_box()['height']>=44
   a,h=action.bounding_box(),handle.bounding_box()
   assert a['x']+a['width']<=h['x']+1 or a['y']+a['height']<=h['y']+1 or h['y']+h['height']<=a['y']+1, (engine,width,a,h)
   geometry=page.evaluate("""() => ({viewport:innerWidth,document:document.documentElement.scrollWidth,body:document.body.scrollWidth,shelf:document.querySelector('#wiredHomeShortcuts .amino-community-grid').clientWidth,overflow:[...document.querySelectorAll('body,header,main,#view,#wiredHomeShortcuts,#wiredHomeDiscovery,.amino-community-grid,.tabs')].filter(el=>el.getBoundingClientRect().right>innerWidth+1).map(el=>[el.id||el.className,el.getBoundingClientRect().right])})""")
   assert geometry['document']<=geometry['viewport'], (engine,width,geometry)
   assert card.locator('.amino-card-content').evaluate("el => getComputedStyle(el).backgroundColor") == 'rgb(32, 34, 38)'
   artwork=card.evaluate("el => ({image:getComputedStyle(el).backgroundImage,cover:getComputedStyle(el).getPropertyValue('--community-cover')})")
   assert 'wired-livewire-w.webp' in artwork['image'], (engine,width,artwork)

   # Card body and explicit action open the same community; drag handles do not.
   source=(root/'app.js').read_text()
   start=source.index('function openHomeCommunity(event){')
   end=source.index('\nasync function loadGlobalStore()',start)
   page.evaluate("""source => {
     window.openedCommunities=[];
     const openCommunity=(id,section)=>window.openedCommunities.push([id,section]);
     document.querySelector('#wiredHomeShortcuts').addEventListener('click',new Function('openCommunity',source+';return openHomeCommunity;')(openCommunity));
   }""",source[start:end])
   card.locator('h3').click()
   action.click()
   handle.click()
   assert page.evaluate('openedCommunities') == [['test','overview'],['test','overview']]
   page.locator('#openWiredHomeSearch').click()
   assert page.locator('[data-watch-tree]').count()==3
   # All Communities uses readable directory rows rather than Home artwork shelves.
   page.evaluate("""() => {
     document.querySelector('#view').innerHTML='<section class="wired-all-communities"><div class="section-head"><h2>All Communities</h2><button id="backGlobalHome">Home</button></div><label class="field">Search communities<input id="allCommunitySearch" type="search"></label><label class="community-joined-toggle"><input type="checkbox"> Joined only</label><div id="allCommunityResults"><div class="amino-community-grid"><article class="amino-community-card" style="--community-cover:url(https://example.invalid/cover.png)"><div class="amino-card-shade"></div><div class="amino-community-icon"><span>W</span></div><span class="amino-category">Community</span><div class="amino-card-content"><h3>A community with a long name</h3><p>Description</p><div class="amino-card-actions"><button class="amino-enter">Enter Community</button><span class="amino-status">Joined</span></div></div></article></div></div></section>';
   }""")
   row=page.locator('#allCommunityResults .amino-community-card')
   assert row.evaluate("el => getComputedStyle(el).backgroundImage") == 'none'
   assert row.evaluate("el => getComputedStyle(el).borderImageSource") == 'none'
   assert row.locator('.amino-enter').bounding_box()['height'] >= 44
   assert row.locator('.amino-community-icon').bounding_box()['width'] >= 52
   assert page.locator('#allCommunitySearch').bounding_box()['height'] >= 44
   assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (engine,width,'directory overflow')
   # Real pointer drag on a stable list, with the actual reorder code and saved order.
   page.set_content('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:8px}#grid{display:flex;gap:4px;width:280px;overflow-x:auto}.amino-community-card{position:relative;flex:0 0 86px;height:100px}button{box-sizing:border-box}</style><div id="grid">'+''.join('<article class="amino-community-card"><button data-open-community="'+id+'">'+id+'</button></article>' for id in ('a','b','c'))+'</div>')
   source=(root/'app.js').read_text()
   reorder=source[source.index('function homeCommunityOrder('):source.index('function renderWiredHome(')]
   page.evaluate("""code => {
     const store=new Map();
     const storage={getItem:key=>store.get(key)||null,setItem:(key,value)=>store.set(key,value)};
     new Function('localStorage','toast',code+';bindHomeCommunityOrder(document.querySelector("#grid"),"fixture");window.savedOrder=()=>JSON.parse(localStorage.getItem("wired:community-order:fixture")||"[]");window.restoredOrder=()=>homeCommunityOrder([{id:"a"},{id:"b"},{id:"c"}],"fixture").map(x=>x.id);')(storage,()=>{});
   }""",reorder)
   page.evaluate("""() => {
     window.openCount=0;
     document.querySelector('#grid').addEventListener('click',()=>window.openCount++);
   }""")
   assert page.locator('.wired-community-reorder-handle').count()==0
   page.locator('[data-open-community="a"]').click()
   assert page.evaluate('openCount')==1
   assert page.evaluate('savedOrder()')==[]
   first=page.locator('[data-open-community="a"]').locator('..').bounding_box()
   target=page.locator('[data-open-community="b"]').locator('..').bounding_box()
   # Quick horizontal movement must not activate a reorder.
   page.mouse.move(first['x']+first['width']/2,first['y']+first['height']*.7)
   page.mouse.down()
   page.mouse.move(target['x']+target['width']*.75,target['y']+target['height']*.7,steps=4)
   page.mouse.up()
   assert page.evaluate('savedOrder()')==[]
   page.evaluate('window.openCount=0')
   # Hold on the card body, away from any button or former corner grip.
   page.mouse.move(first['x']+first['width']/2,first['y']+first['height']*.7)
   page.mouse.down()
   page.locator('.wired-community-dragging').wait_for(state='visible')
   page.mouse.move(target['x']+target['width']*.75,target['y']+target['height']*.7,steps=8)
   page.mouse.up()
   assert page.evaluate('savedOrder()')==['b','a','c'], (engine,width,'held pointer reorder')
   assert page.evaluate('restoredOrder()')==['b','a','c'], (engine,width,'persisted order')
   assert page.evaluate('openCount')==0
   # Touch path: a real hold is required, with native scrolling allowed before it.
   page.evaluate("""() => {
     const grid=document.querySelector('#grid'),card=grid.children[1],target=grid.children[2],h=card.getBoundingClientRect(),r=target.getBoundingClientRect();
     window.fireCardTouch=(type,x,y)=>{
       const t={identifier:42,clientX:x,clientY:y};
       const event=new Event(type,{bubbles:true,cancelable:true});
       Object.defineProperties(event,{touches:{value:type==='touchend'?[]:[t]},changedTouches:{value:[t]}});
       card.dispatchEvent(event);return event.defaultPrevented;
     };
     window.touchPoints=[h.x+h.width/2,h.y+h.height*.7,r.x+r.width*.8,r.y+r.height*.7];
     fireCardTouch('touchstart',...touchPoints.slice(0,2));
   }""")
   assert page.evaluate("fireCardTouch('touchmove',...touchPoints.slice(2))")==False
   page.evaluate("fireCardTouch('touchend',...touchPoints.slice(2))")
   assert page.evaluate('savedOrder()')==['b','a','c']
   page.evaluate("fireCardTouch('touchstart',...touchPoints.slice(0,2))")
   page.locator('.wired-community-dragging').wait_for(state='visible')
   assert page.evaluate("fireCardTouch('touchmove',...touchPoints.slice(2))")==True
   assert page.evaluate("fireCardTouch('touchend',...touchPoints.slice(2))")==True
   assert page.evaluate('savedOrder()')==['b','c','a'], (engine,width,'held touch reorder')
   page.locator('[data-open-community="a"]').press('ArrowLeft')
   assert page.evaluate('savedOrder()')==['b','a','c'], (engine,width,'keyboard reorder')
   # A canceled hold must restore the original ordering.
   page.evaluate("""() => {
     const card=document.querySelector('[data-open-community="a"]').closest('article'),target=document.querySelector('[data-open-community="c"]').closest('article');
     const h=card.getBoundingClientRect(),r=target.getBoundingClientRect();
     window.touchPoints=[h.x+h.width/2,h.y+h.height*.7,r.x+r.width*.8,r.y+r.height*.7];
     fireCardTouch('touchstart',...touchPoints.slice(0,2));
   }""")
   page.locator('.wired-community-dragging').wait_for(state='visible')
   page.evaluate("fireCardTouch('touchmove',...touchPoints.slice(2))")
   page.evaluate("fireCardTouch('touchcancel',...touchPoints.slice(2))")
   assert page.evaluate('restoredOrder()')==['b','a','c']
   assert page.evaluate("Array.from(document.querySelector('#grid').children).map(el=>el.querySelector('button').dataset.openCommunity)")==['b','a','c']
   # Exercise screen-sharing start/stop with a mocked capture and authenticated room RPC.
   page.set_content(html)
   page.evaluate("""() => {
     document.querySelector('#view').innerHTML='<div class="chat-window" style="display:flex;flex-direction:column;height:660px"><header class="chat-window-header">Chat</header><div class="chat-log" style="flex:1">Messages</div><div class="chat-composer"><input aria-label="Message"></div></div>';
   }""")
   app_source=(root/'app.js').read_text()
   screen_code=app_source[app_source.index('function openWiredGroupMedia('):app_source.index('// Member report history uses a narrow authenticated database lookup.')]
   page.evaluate("""code => {
     const state={user:{id:'host'},activeThread:'room',threads:[{id:'room',kind:'group'}]};
     let wiredCallStarting=false,wiredCallDialog=null;
     const calls=[],capture=new MediaStream(),track=new EventTarget();
     track.readyState='live';track.stop=()=>{window.captureStopped=true;};
     capture.getVideoTracks=()=>[track];capture.getTracks=()=>[track];
     Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{
       getDisplayMedia:async options=>{window.captureOptions=options;return capture;},
       getUserMedia:async()=>{throw Error('Camera or microphone requested');}
     }});
     const sb={
       rpc:async(name,args)=>{calls.push(args.p_action);return {data:args.p_action==='status'?null:args.p_action==='start'?{mode:'live',host:'host',connection:'host-connection'}:args.p_action==='poll'?{peers:[],signals:[]}:null,error:null};},
       from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:null})})})})
     };
     window.screenCalls=calls;
     new Function('state','sb','wiredCallStarting','wiredCallDialog','toast','errorText','mountWiredLiveActivityRow',code+';openWiredGroupMedia("room",{screenParty:"start",screenAnchor:document.querySelector(".chat-window-header")});')(state,sb,wiredCallStarting,wiredCallDialog,()=>{},e=>String(e),()=>{});
   }""",screen_code)
   screen=page.locator('dialog[data-watch-screen-inline]')
   screen.get_by_role('button',name='Share your screen',exact=True).click()
   screen.get_by_role('button',name='Stop sharing',exact=True).wait_for()
   assert page.evaluate('captureOptions.video.width.max===1280 && captureOptions.video.frameRate.max===15 && captureOptions.audio===true')
   assert screen.locator('video').count()==1
   assert page.locator('.chat-composer').is_visible() and page.locator('.chat-log').is_visible()
   screen.locator('[data-screen-collapse]').click()
   assert not screen.locator('[data-room-media]').is_visible()
   screen.locator('[data-screen-collapse]').click()
   assert screen.locator('[data-room-media]').is_visible()
   screen.get_by_role('button',name='Stop sharing',exact=True).click()
   assert screen.count()==0 and page.evaluate('captureStopped && screenCalls.includes("leave")')
   page.close()
  browser.close();print(engine,'passed at 320, 390, and 430px')
