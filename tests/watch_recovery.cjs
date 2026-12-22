const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8');
const take=(a,b)=>{const i=source.indexOf(a);const j=source.indexOf(b,i+1);assert(i>=0&&j>i);return source.slice(i,j)};
const deadline=take('function wiredWatchReadWithDeadline(', 'function wiredYTApi(');
const refresh=take(' async function refresh(){\n  if(!youtubeVisible())return;', ' async function command(operation');
const poll=take(' const poll=async(force=false)=>{',' function watchOffline(){');
(async()=>{
 const sandbox={setTimeout,clearTimeout,performance,Date,document:{visibilityState:'visible'},navigator:{onLine:true}, requests:[], notices:[], rows:[]};
 const context=vm.createContext(sandbox);
 vm.runInContext(deadline+`
 let snapshotEpoch=0,reading=null,polling=null,snapshotFailures=0,nextSnapshotRetry=0,recoveryPending=false,row=null,recoveryVersion=0;
 let ready=false,joined=false,mini=false,appliedRevision=null,thread='test';
 const youtubeVisible=()=>true, panel={hasAttribute:()=>false};
 const sb={rpc:()=>new Promise(resolve=>requests.push(resolve))};
 const synchronize=()=>rows.push(row?.video_id);
 const render=()=>{},canControl=()=>false,close=()=>{},endMini=()=>{},setWatchRecovery=(...args)=>notices.push(args);
 const requestYouTubeRecovery=()=>{recoveryPending=true;recoveryVersion++};
 const watchOffline=()=>{requestYouTubeRecovery();notices.push(['offline'])};
 const invalidate=()=>{snapshotEpoch++;reading=null;polling=null;row=null;recoveryPending=false;snapshotFailures=0;nextSnapshotRetry=0};
 `+refresh+poll+`
 globalThis.test={refresh,poll,invalidate,requestYouTubeRecovery,deadline:wiredWatchReadWithDeadline,state:()=>({row,reading:!!reading,polling:!!polling,recoveryPending})};
 `,context);
 const t=sandbox.test;
 await assert.rejects(t.deadline(()=>new Promise(()=>{}),15),/timed out/);
 assert.equal(await t.deadline(()=>42,30),42);
 const old=t.refresh(); await Promise.resolve();await Promise.resolve();
 t.invalidate();
 const latest=t.refresh();await Promise.resolve();await Promise.resolve();
 assert.equal(sandbox.requests.length,2);
 sandbox.requests[0]({data:{video_id:'old'}});await old;
 assert.equal(t.state().reading,true);assert.equal(t.state().row,null);
 sandbox.requests[1]({data:{video_id:'new'}});await latest;
 assert.equal(t.state().row.video_id,'new');assert.equal(t.state().reading,false);
 assert.deepEqual(sandbox.rows,['new']);
 const prior=t.poll(true);await Promise.resolve();await Promise.resolve();
 t.invalidate();
 const current=t.poll(true);await Promise.resolve();await Promise.resolve();
 sandbox.requests[2]({error:new Error('stale')});await prior;
 assert.equal(t.state().polling,true);assert.equal(sandbox.notices.length,0);
 sandbox.requests[3]({data:{video_id:'current'}});await current;
 assert.equal(t.state().polling,false);assert.equal(t.state().row.video_id,'current');
 const offline=t.poll(true);await Promise.resolve();await Promise.resolve();
 sandbox.navigator.onLine=false;sandbox.requests[4]({data:{video_id:'offline-response'}});await offline;
 assert.equal(t.state().row.video_id,'current');assert.equal(t.state().recoveryPending,true);
 sandbox.navigator.onLine=true;
 const superseded=t.poll(true);await Promise.resolve();await Promise.resolve();
 t.requestYouTubeRecovery();sandbox.requests[5]({data:{video_id:'stale-foreground'}});await superseded;
 for(let i=0;i<20;i++)await Promise.resolve();
 assert.equal(t.state().row.video_id,'current');assert.equal(t.state().recoveryPending,true);
 assert.equal(sandbox.requests.length,7);
 sandbox.requests[6]({data:{video_id:'fresh-foreground'}});
 for(let i=0;i<20;i++)await Promise.resolve();
 assert.equal(t.state().row.video_id,'fresh-foreground');assert.equal(t.state().recoveryPending,false);
 assert(!sandbox.rows.includes('stale-foreground'));
 const sleeping=t.poll(true);await Promise.resolve();await Promise.resolve();
 sandbox.document.visibilityState='hidden';t.requestYouTubeRecovery();
 sandbox.requests[7]({data:{video_id:'sleeping'}});await sleeping;
 await t.poll(true);assert.equal(sandbox.requests.length,8);assert.equal(t.state().row.video_id,'fresh-foreground');assert.equal(t.state().recoveryPending,true);
 sandbox.document.visibilityState='visible';t.requestYouTubeRecovery();
 const awake=t.poll(true);await Promise.resolve();await Promise.resolve();
 sandbox.requests[8]({data:{video_id:'awake'}});await awake;
 assert.equal(t.state().row.video_id,'awake');assert.equal(t.state().recoveryPending,false);
 assert(!sandbox.rows.includes('sleeping'));
 console.log('Watch recovery tests passed');
})().catch(e=>{console.error(e);process.exitCode=1});

const hyperbeamRecover=take(' async function recover(manual=false){',' return {close,connect,recover');
(async()=>{
 const sandbox={URL,Date,setTimeout,clearTimeout,navigator:{onLine:true}, events:[], mounts:[], cleared:0};
 const context=vm.createContext(sandbox);
 vm.runInContext(`
 let reconnectEpoch=0,reconnectAttempts=0,reconnectBusy=false,reconnectTimer=null,sessionId='room-A',request=null,streaming=false,needsReconnect=true,client=null,setupPrivate=true;
 let expiresAt=Date.now()+60000;
 const valid=()=>true,details={hidden:false},q=()=>({hidden:false}),status={},view={},fallback={};
 const panel={dispatchEvent:()=>events.push('event')};
 const connectionNotice=(...args)=>events.push(args);
 const direct={href:'https://room.hyperbeam.com/?token=test',hasAttribute:()=>true};
 const scheduleReconnect=()=>events.push('scheduled');
 const clearPlayer=()=>{client=null;streaming=false;globalThis.cleared++};
 const mountLocalPlayer=async(url,current)=>{if(current()){mounts.push(url.href);client={reconnect:()=>Promise.resolve()};streaming=true;needsReconnect=false;reconnectAttempts=0;return true;}};
 const wiredWatchReadWithDeadline=(read)=>Promise.resolve().then(read);
 `+hyperbeamRecover+`
 globalThis.hb={recover,setClient:c=>{client=c;streaming=false;needsReconnect=true},invalidate:()=>{reconnectEpoch++;sessionId='room-B';reconnectBusy=false;client=null;},state:()=>({busy:reconnectBusy,sessionId,streaming,needsReconnect}),setPrivate:v=>setupPrivate=v};
 `,context);
 const h=sandbox.hb;
 await h.recover(true);
 assert.deepEqual(sandbox.mounts,['https://room.hyperbeam.com/?token=test']);
 assert.equal(h.state().streaming,true);assert.equal(h.state().busy,false);
 h.setClient({reconnect:()=>Promise.reject(new Error('timeout'))});
 await h.recover(true);
 assert.equal(sandbox.cleared,1);assert.equal(h.state().needsReconnect,true);
 await h.recover(false);
 assert.equal(sandbox.mounts.length,2);assert.equal(h.state().streaming,true);
 h.setPrivate(false);
 let reject;
 h.setClient({reconnect:()=>new Promise((_,r)=>reject=r)});
 const pending=h.recover(true);await Promise.resolve();await Promise.resolve();
 h.invalidate();reject(new Error('old failure'));await pending;
 assert.equal(sandbox.cleared,1);assert.equal(h.state().sessionId,'room-B');
 sandbox.navigator.onLine=false;await h.recover(true);
 assert.equal(sandbox.mounts.length,2);
 console.log('Hyperbeam local recovery tests passed');
})().catch(e=>{console.error(e);process.exitCode=1});

{
 const retain=vm.runInNewContext(take('function wiredWatchRetainableSource(', 'function protectWiredWatchView(')+';wiredWatchRetainableSource');
 assert.equal(retain({youtube:true,joined:true,videoId:'video'}),'youtube');
 assert.equal(retain({youtube:true,joined:false,videoId:'video'}),null);
 assert.equal(retain({hyperbeam:true,hasRoom:true,isPrivate:false}),'hyperbeam');
 assert.equal(retain({hyperbeam:true,hasRoom:true,isPrivate:true}),null);
 assert.equal(retain({hyperbeam:true,hasRoom:false,isPrivate:false}),null);
 const context=vm.createContext({console});
 vm.runInContext(`
 class Element{
  get innerHTML(){return this.content;}
  set innerHTML(v){this.content=v;}
  contains(p){return p===this.panel;}
 }
 const view=new Element();view.panel={};
 let attempts=0;
 const document={body:{moveBefore(){}}};
 const wiredWatchProtectedViews=new WeakSet();
 let wiredWatchDocked={panel:view.panel,minimize(){attempts++;throw Error('move failed')}};
 `+take('function protectWiredWatchView(', 'function clearWiredWatchReturn(')+`
 protectWiredWatchView(view);
 protectWiredWatchView(view);
 view.innerHTML='next route';
 globalThis.result={attempts,content:view.innerHTML};
 `,context);
 assert.equal(context.result.attempts,1);
 assert.equal(context.result.content,'next route');
 console.log('Watch Party navigation retention tests passed');
}

{
 const inPip=vm.runInNewContext(take('function wiredWatchVideoInPip(', 'function wiredWatchRetainableSource(')+';wiredWatchVideoInPip');
 const doc={pictureInPictureElement:null};
 const v={webkitPresentationMode:'inline',getRootNode:()=>({pictureInPictureElement:null})};
 assert.equal(inPip(null,doc),false);
 assert.equal(inPip(v,doc),false);
 v.webkitPresentationMode='picture-in-picture';
 assert.equal(inPip(v,doc),true);
 v.webkitPresentationMode='inline';doc.pictureInPictureElement=v;
 assert.equal(inPip(v,doc),true);
 doc.pictureInPictureElement={};v.getRootNode=()=>({pictureInPictureElement:v});
 assert.equal(inPip(v,doc),true);
 v.getRootNode=()=>({pictureInPictureElement:{}});
 assert.equal(inPip(v,doc),false);
 console.log('Native PiP ownership tests passed');
}

(async()=>{
 const sandbox={Date,Promise,events:[],commands:[],toast:()=>{}};
 const context=vm.createContext(sandbox);
 vm.runInContext(`
 const document={pictureInPictureElement:null};
 const video={paused:false,play(){this.paused=false;events.push('video play');return Promise.resolve()},pause(){this.paused=true;events.push('video pause')}};
 const audio={play(){events.push('audio play');return Promise.resolve()},pause(){events.push('audio pause')}};
 const surface={shadowRoot:{querySelector:()=>video,querySelectorAll:()=>[video,audio]}};
 const player={firstElementChild:surface},client={sendEvent:e=>commands.push(e)};
 let canControlMovie=false,needsReconnect=false,setupPrivate=false,expiresAt=Date.now()+60000;
 const valid=()=>true,details={hidden:false},panel={hasAttribute:()=>true};
 const buttons={};const q=k=>buttons[k]||=( {});
 const mediaToggle={};
 const wiredWatchVideoInPip=()=>true;
 `+take(' let localPipBusy=false;', ' function paintPip(active)')+take(' function toggleSharedMovie(){',' q(\'browser-play\').onclick=')+`
 globalThis.test={toggleLocalStream,toggleSharedMovie,refreshPipControls,buttons,role:v=>canControlMovie=v,privacy:v=>setupPrivate=v};
 `,context);
 const t=sandbox.test;
 t.refreshPipControls();
 assert.equal(t.buttons['pip-movie'].hidden,true);
 await t.toggleLocalStream();assert.deepEqual(sandbox.events,['video pause','audio pause']);
 assert.equal(t.buttons['pip-local'].textContent,'Resume my stream');
 await t.toggleLocalStream();assert.deepEqual(sandbox.events,['video pause','audio pause','video play','audio play']);
 t.toggleSharedMovie();assert.equal(sandbox.commands.length,0);
 t.role(true);t.refreshPipControls();assert.equal(t.buttons['pip-movie'].hidden,false);
 t.toggleSharedMovie();assert.equal(sandbox.commands.length,2);
 t.privacy(true);t.refreshPipControls();assert.equal(t.buttons['pip-controls'].hidden,true);
 console.log('PiP local playback and host permission tests passed');
})().catch(e=>{console.error(e);process.exitCode=1});

{
 const context=vm.createContext({Date});
 vm.runInContext(`let sessionId='room',client={},expiresAt=Date.now()+60000,needsReconnect=false,streaming=true;
 const valid=()=>true,details={hidden:false},q=()=>({hidden:false});
 let media={paused:true,ended:false,srcObject:{getVideoTracks:()=>[{readyState:'live'}]}};
 const player={firstElementChild:{shadowRoot:{querySelector:()=>media}}};
 `+take(' function checkWakeStream(){',' return {close,connect,recover,checkWakeStream')+`
 globalThis.wake={check:checkWakeStream,state:()=>({needsReconnect,streaming}),dead:()=>{media.srcObject={getVideoTracks:()=>[{readyState:'ended'}]}},reset:()=>{needsReconnect=false;streaming=true;},clear:()=>sessionId=null};
 `,context);
 const w=context.wake;w.check();assert.equal(w.state().needsReconnect,false);assert.equal(w.state().streaming,true);
 w.dead();w.check();assert.equal(w.state().needsReconnect,true);assert.equal(w.state().streaming,false);
 w.reset();w.clear();w.check();assert.equal(w.state().needsReconnect,false);
 console.log('Hyperbeam wake track checks passed');
}
(async()=>{
 const context=vm.createContext({document:{visibilityState:'visible'},navigator:{onLine:true},calls:[]});
 vm.runInContext(`let recoveryPending=false,ready=true,loadedItem='item',playedItem='item',row={playing:true,current_item:'item',video_id:'video'};
 let target=20,duration=100;const canControl=()=>true,action=f=>f,position=()=>target;
 const player={getPlayerState:()=>0,getVideoData:()=>({video_id:'video'}),getDuration:()=>duration};const command=async op=>calls.push(op);
 `+take(' const advance=action(async()=>{',' async function join(')+`
 globalThis.end={advance,target:v=>target=v,pending:v=>recoveryPending=v,duration:v=>duration=v};
 `,context);
 const a=context.end;await a.advance();assert.equal(context.calls.length,0);
 a.target(100);context.document.visibilityState='hidden';await a.advance();assert.equal(context.calls.length,0);
 context.document.visibilityState='visible';a.pending(true);await a.advance();assert.equal(context.calls.length,0);
 a.pending(false);a.duration(0);await a.advance();assert.equal(context.calls.length,0);
 a.duration(100);await a.advance();assert.deepEqual(context.calls,['advance']);
 console.log('Suspended YouTube end safeguards passed');
})().catch(e=>{console.error(e);process.exitCode=1});

{
 const context=vm.createContext({});
 vm.runInContext(`
 const controls={};const q=k=>controls[k]||={hidden:false};
 const shortcuts=['queue','search','people'].map(k=>({dataset:{watchSheetShortcut:k},hidden:true}));
 let active=true,ready=true,joined=true,operator=true,row={playing:true,video_id:'id',queue:[]};
 let pendingSharedPlay=null,busy=false;
 const optionsButton={setAttribute(){},focus(){}};
 const panel={toggleAttribute(){},hasAttribute:()=>active,querySelectorAll:s=>s==='[data-watch-sheet-shortcut]'?shortcuts:[]};
 const closeWatchSheet=()=>{};
 `+take(' function setOptionsCollapsed(', ' function autoFoldWatchOptions()')+`
 function update(){`+take("  q('controls').hidden=!(joined&&operator);","  const members=row?.members||[];")+`}
 globalThis.ui={q,shortcuts,update,setOptionsCollapsed,playing:v=>row.playing=v,youtube:v=>q('youtube').hidden=!v,joined:v=>joined=v,operator:v=>operator=v,active:v=>active=v};
 `,context);
 const u=context.ui;
 u.update();assert.equal(u.q('play').hidden,true);assert.equal(u.q('pause').hidden,false);
 u.playing(false);u.update();assert.equal(u.q('play').hidden,false);assert.equal(u.q('pause').hidden,true);
 u.operator(false);u.update();assert.equal(u.q('controls').hidden,true);
 u.operator(true);u.joined(false);u.update();assert.equal(u.q('controls').hidden,true);
 u.youtube(true);u.setOptionsCollapsed(true);assert(u.shortcuts.every(s=>!s.hidden));
 u.youtube(false);u.setOptionsCollapsed(true);assert(u.shortcuts[0].hidden&&u.shortcuts[1].hidden&&!u.shortcuts[2].hidden);
 u.setOptionsCollapsed(false);assert(u.shortcuts.every(s=>s.hidden));
 u.active(false);u.setOptionsCollapsed(true);assert(u.shortcuts.every(s=>s.hidden));
 assert(source.includes('aria-label="Paste YouTube link"'));
 assert(!/data-watch-(?:search-box|restart-track|shuffle-next)/.test(source));
 const layout=fs.readFileSync('wired-layout.css','utf8');
 assert(!/data-watch-(?:search-box|restart-track|shuffle-next)/.test(layout));
 console.log('Streamlined Watch Party control checks passed');
}

(async()=>{
 const context=vm.createContext({Date,events:[],notices:[],pending:[]});
 vm.runInContext(`
 let pipTransition=null,client={},setupPrivate=false,expiresAt=Date.now()+60000;
 const video={readyState:4,paused:false,requestPictureInPicture:()=>new Promise(resolve=>pending.push(resolve))};
 let mounted=video;
 const player={firstElementChild:{shadowRoot:{querySelector:()=>mounted}}};
 const document={pictureInPictureEnabled:true,visibilityState:'visible',pictureInPictureElement:null,addEventListener(){},exitPictureInPicture:async()=>{events.push('exit');document.pictureInPictureElement=null}};
 const window={addEventListener(){}},viewportOptions={};
 const valid=()=>true,details={hidden:false},q=()=>({hidden:false}),panel={hasAttribute:()=>true};
 const wiredWatchVideoInPip=v=>!!v&&(v.webkitPresentationMode==='picture-in-picture'||document.pictureInPictureElement===v);
 const bindPictureInPicture=v=>events.push(['sync',wiredWatchVideoInPip(v)]),paintPip=v=>events.push(['paint',v]),toast=v=>notices.push(v);
 `+take(' function supportsNativePip(video){'," q('browser-pip').onclick=")+`
 globalThis.pip={video,document,canPip,togglePip,syncPipOnReturn,privacy:v=>setupPrivate=v,unmount:()=>mounted=null};
 `,context);
 const p=context.pip;
 assert.equal(p.canPip(),true);p.document.pictureInPictureEnabled=false;assert.equal(p.canPip(),false);
 p.document.pictureInPictureEnabled=true;p.privacy(true);assert.equal(p.canPip(),false);
 await p.togglePip();assert.equal(context.pending.length,0);
 p.privacy(false);const opening=p.togglePip();await p.togglePip();assert.equal(context.pending.length,1);
 p.document.pictureInPictureElement=p.video;context.pending[0]();await opening;
 assert.equal(JSON.stringify(context.events.at(-1)),JSON.stringify(['paint',true]));
 await p.togglePip();assert.equal(p.document.pictureInPictureElement,null);
 p.document.pictureInPictureElement=p.video;p.syncPipOnReturn();assert.equal(JSON.stringify(context.events.at(-1)),JSON.stringify(['sync',true]));
 p.document.pictureInPictureElement=null;const abandoned=p.togglePip();p.unmount();p.document.pictureInPictureElement=p.video;context.pending[1]();await abandoned;
 assert.equal(p.document.pictureInPictureElement,null);
 console.log('PiP lifecycle regression checks passed');
})().catch(e=>{console.error(e);process.exitCode=1});

(async()=>{
 const context=vm.createContext({navigator:{onLine:true},events:[],controls:{},requests:[]});
 vm.runInContext(`
 let pendingSharedPlay=null,snapshotEpoch=1,busy=false,ready=true,joined=true,recoveryPending=false,operator=true,visible=true;
 let row={current_item:'item',revision:1,video_id:'video',playing:false};
 const q=k=>controls[k]||={hidden:false};const canControl=()=>operator,valid=()=>visible,youtubeVisible=()=>visible;
 const position=()=>10,join=async()=>events.push('join'),status=()=>{},poll=async()=>{},render=()=>events.push('render');
 let stateCode=2;const player={playVideo(){events.push('local play');stateCode=1},getPlayerState:()=>stateCode};
 const synchronize=()=>events.push(['sync',sharedPlayPending(),row.playing]);
 const command=(op,args)=>new Promise(resolve=>{events.push([op,args]);requests.push(resolve)});
 `+take(' function sharedPlayPending(){',' function synchronize(){')+`
 `+take(' async function startSharedPlayback(){'," q('play').onclick=action(startSharedPlayback);")+`
 globalThis.t={startSharedPlayback,sharedPlayPending,operator:v=>operator=v,playing:v=>row.playing=v,change:()=>row.revision++,recover:v=>recoveryPending=v};
 `,context);
 const t=context.t;t.operator(false);await t.startSharedPlayback();assert.equal(context.requests.length,0);
 t.operator(true);t.recover(true);await t.startSharedPlayback();assert.equal(context.requests.length,0);
 t.recover(false);const starting=t.startSharedPlayback();assert.equal(context.requests.length,1);
 assert.equal(t.sharedPlayPending(),true);assert.equal(context.events[1],'local play');
 assert.equal(context.events[0][1].should_play,true);assert.equal(context.events[0][1].at_seconds,10);
 await t.startSharedPlayback();assert.equal(context.requests.length,1);
 t.playing(true);t.change();assert.equal(t.sharedPlayPending(),false);
 context.requests[0](true);await starting;assert.equal(t.sharedPlayPending(),false);
 t.playing(false);const rejected=t.startSharedPlayback();assert.equal(t.sharedPlayPending(),true);
 context.requests[1](false);await rejected;assert.equal(t.sharedPlayPending(),false);
 assert.equal(context.events.at(-2)[0],'sync');assert.equal(context.events.at(-2)[2],false);
 console.log('YouTube shared host resume checks passed');
})().catch(e=>{console.error(e);process.exitCode=1});

{
 const context=vm.createContext({});
 const measure=source.slice(source.indexOf('function wiredWatchChatHeight('),source.indexOf('function updateWatchChatHeight('));
 vm.runInContext(measure+';globalThis.height=wiredWatchChatHeight;',context);
 const h=context.height, dock={top:730,bottom:800,height:70,width:390};
 assert.equal(h(120,0,800,[dock]),610);
 assert.equal(h(120,0,800,[]),680);
 assert.equal(h(120,0,800,[{top:0,bottom:65,height:65,width:390},dock]),610);
 assert.equal(h(120,0,800,[{top:750,bottom:800,height:0,width:390}]),680);
 assert.equal(h(-30,0,800,[dock]),730);
 assert.equal(h(120,20,800,[{top:750,bottom:820,height:70,width:390}]),630);
 const layout=fs.readFileSync('wired-layout.css','utf8');
 assert(layout.includes('height:var(--watch-chat-height,calc(100dvh - 155px))'));
 assert(!layout.includes('height:78dvh'));
 console.log('Watch Party chat viewport sizing checks passed');
}

(async()=>{
 const context=vm.createContext({events:[],requests:[],titles:[],controls:{}});
 vm.runInContext(`
 let row={video_id:null,revision:'idle'},operator=true,busy=false,pendingLinkAdd=null,joined=true,ready=true,snapshotEpoch=1,visible=true;
 let autoFoldedOptions=true,active=true;
 const panel={hasAttribute:()=>active,removeAttribute:()=>active=false};
 const resetWatchGestures=()=>events.push('reset'),setOptionsCollapsed=v=>events.push(['collapse',v]),applyChatView=()=>events.push('layout');
 const canControl=()=>operator,youtubeVisible=()=>visible;
 const q=k=>controls[k]||={value:k==='url'?'https://youtu.be/abcdefghijk':'',classList:{toggle(){}},focus(){}};
 const wiredYouTubeId=()=> 'abcdefghijk',videoTitle=()=>new Promise(resolve=>titles.push(resolve));
 const command=async(...args)=>{requests.push(args);return true;};
 const errorText=e=>String(e);
 `+take(' function updateYouTubeLinkControls(){',' function render(){')+`
 `+take(' async function submit(){'," q('start').onclick=action(submit);")+`
 globalThis.t={updateYouTubeLinkControls,reopenFinishedYouTubeQueue,submit,q,setRow:v=>row=v,setOperator:v=>operator=v,setEpoch:v=>snapshotEpoch=v,setActive:v=>active=v};
 `,context);
 const t=context.t;
 t.updateYouTubeLinkControls();
 assert.equal(t.q('start').textContent,'Play now');assert.equal(t.q('start').hidden,false);
 assert.equal(t.q('join').hidden,true);
 t.reopenFinishedYouTubeQueue();assert.equal(JSON.stringify(context.events),JSON.stringify(['reset',['collapse',false],'layout']));
 t.reopenFinishedYouTubeQueue();assert.equal(context.events.length,3);
 const play=t.submit();assert.equal(t.q('start').disabled,true);
 await t.submit();assert.equal(context.titles.length,1);
 context.titles[0]('New video');await play;
 assert.equal(context.requests[0][0],'replace');assert.equal(context.requests[0][2],true);
 assert.equal(t.q('url').value,'');assert.equal(t.q('start').disabled,false);
 t.setOperator(false);t.updateYouTubeLinkControls();assert.equal(t.q('start').hidden,true);
 assert.equal(t.q('add').disabled,false);await t.submit();assert.equal(context.requests.length,1);
 t.setOperator(true);t.setRow({video_id:'current',revision:'live'});t.updateYouTubeLinkControls();
 assert.equal(t.q('start').textContent,'Replace video');assert.equal(t.q('join').hidden,false);
 const stale=t.submit();t.setRow({video_id:'other',revision:'changed'});context.titles[1]('Late title');await stale;assert.equal(context.requests.length,1);
 t.setRow(null);t.updateYouTubeLinkControls();assert.equal(t.q('start').textContent,'Start party');assert.equal(t.q('add').disabled,true);assert.equal(t.q('join').hidden,true);
 const start=t.submit();context.titles[2]('First video');await start;assert.equal(context.requests[1][0],'start');
 console.log('YouTube finished queue Play now checks passed');
})().catch(e=>{console.error(e);process.exitCode=1});

{
 const context=vm.createContext({document:{visibilityState:'visible'},navigator:{onLine:true}});
 vm.runInContext(`
 let ready=true,joined=true,recoveryPending=false,loadedItem='item',playedItem='item';
 let row={playing:true,current_item:'item',video_id:'video',revision:1};
 let playbackProgress=null,seconds=15,now=0,target=20;
 const performance={now:()=>now},youtubeVisible=()=>true,position=()=>target;
 const player={getCurrentTime:()=>seconds,getDuration:()=>100,getVideoData:()=>({video_id:'video'})};
 `+take(' function playbackStalled(stateCode){',' function render(){')+`
 globalThis.stall={check:playbackStalled,time:v=>now=v,seconds:v=>seconds=v,playing:v=>row.playing=v,rev:v=>row.revision=v,target:v=>target=v,recovery:v=>recoveryPending=v};
 `,context);
 const t=context.stall;
 assert.equal(t.check(3),false);t.time(11999);assert.equal(t.check(3),false);
 t.time(12000);assert.equal(t.check(3),true);
 t.seconds(16);assert.equal(t.check(1),false);
 t.time(24000);assert.equal(t.check(1),true);
 t.rev(2);assert.equal(t.check(3),false);
 t.time(36000);assert.equal(t.check(3),true);
 t.playing(false);assert.equal(t.check(2),false);
 t.playing(true);assert.equal(t.check(2),false);
 context.document.visibilityState='hidden';t.time(50000);assert.equal(t.check(2),false);
 context.document.visibilityState='visible';assert.equal(t.check(2),false);
 t.recovery(true);t.time(64000);assert.equal(t.check(2),false);
 t.recovery(false);t.target(100);assert.equal(t.check(0),false);
 console.log('YouTube local stall detection checks passed');
}
{
 const context=vm.createContext({navigator:{onLine:true},calls:[]});
 vm.runInContext(`
 let joined=true,ready=true,busy=false,pendingSharedPlay=null,recoveryPending=false;
 let row={playing:true,video_id:'video'};
 const youtubeVisible=()=>true,action=f=>f,player={playVideo:()=>calls.push('local play')};
 const controls={},q=k=>controls[k]||={};let autoplayBlocked=true;
 const close=keep=>calls.push(['close',keep]),join=native=>calls.push(['join',native]);
 `+take(" q('resume').onclick=action(()=>{"," async function startSharedPlayback(){")+`
 globalThis.retry={q,playing:v=>row.playing=v,busy:v=>busy=v};
 `,context);
 const t=context.retry;t.q('resume').onclick();assert.equal(context.calls[0],'local play');
 t.q('retry').onclick();assert.equal(JSON.stringify(context.calls.slice(1)),JSON.stringify([['close',true],['join',true]]));
 t.busy(true);t.q('retry').onclick();assert.equal(context.calls.length,3);
 t.playing(false);t.q('resume').onclick();assert.equal(context.calls.length,3);
 console.log('YouTube retry stays local and preserves shared commands');
}
