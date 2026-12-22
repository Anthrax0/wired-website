/* WIRED Appearance: reversible, device-local presentation preferences. */
(function(){
 'use strict';
 const KEY='wired.appearance.livewire.v1';
 const defaults={theme:'livewire',accent:'crimson',surface:'brushed',background:'cables',edge:'industrial',effects:'static',density:'normal',type:'normal',chat:'graphite',nav:'glow',community:'respect',glow:'standard',trim:'standard',backdrop:'normal',panelopacity:'solid',finish:'classic',contrast:'standard',heading:'metal',border:'steel',controlfinish:'standard',framefinish:'standard'};
 const fields=[
 ['theme','App theme',[['livewire','Livewire (default)'],['anarchy','Anarchy'],['neon','Neon']]],
 ['chat','Chat bubble style',[['graphite','Graphite'],['dark','Black'],['tinted','Accent tint']]],
 ['type','Chat text size',[['normal','Standard'],['large','Large'],['small','Small']]],
 ['accent','Accent color',[['crimson','Electric red'],['blue','Electric blue'],['violet','Violet'],['amber','Amber'],['green','Acid green'],['silver','Silver']]],
 ['finish','Artwork style',[['classic','Classic Livewire (default)'],['rebellion','Rebellion (optional)']]],
 ['surface','Panel finish',[['brushed','Brushed steel'],['graphite','Graphite'],['matte','Matte black']]],
 ['background','App background',[['cables','Electrical cable rails'],['steel','Dark steel'],['carbon','Carbon weave'],['signal','Red signal glow'],['plain','Plain black'],['grid','Crimson grid'],['arc','Arc flash'],['silver-plate','Silver plate'],['stripe','Hazard stripes']]],
 ['edge','Frame shape',[['industrial','Industrial'],['square','Square'],['rounded','Rounded'],['cables','Electrical Cables']]],
 ['trim','Frame Thickness',[['minimal','Minimal'],['standard','Standard'],['heavy','Heavy']]],
 ['controlfinish','Control finish',[['standard','Standard'],['machined','Machined metal']]],
 ['framefinish','Frame finish',[['standard','Standard steel'],['cable','Layered cable trim'],['rail','Polished rail']]],
 ['effects','Electrical effects',[['static','Static glow'],['subtle','Gentle pulse'],['flow','Traveling current'],['current','Slow electrical current'],['off','Off']]],
 ['density','Card spacing',[['normal','Standard'],['compact','Compact'],['spacious','Spacious']]],
 ['nav','Active navigation',[['glow','Glow'],['line','Underline']]],
 ['glow','Glow intensity',[['low','Low'],['standard','Standard'],['high','High']]],
 ['backdrop','Background intensity',[['normal','Original'],['dim','Dimmed'],['muted','Very subtle']]],
 ['panelopacity','Panel material opacity',[['solid','Solid'],['soft','Soft translucency'],['glass','Translucent']]],
 ['contrast','Text contrast',[['standard','Standard'],['high','High contrast']]],
 ['heading','Section titles',[['metal','Steel plate'],['line','Accent underline'],['plain','Minimal']]],
 ['border','Panel border',[['steel','Brushed steel'],['cable','Insulated cable'],['electric','Electric edge'],['minimal','Minimal graphite']]],
 ['community','Community Color Override',[['respect','Keep community colors'],['personal','Use my accent']]]
 ];
 const initial={...defaults};
 const normalize=value=>Object.fromEntries(fields.map(([key,,opts])=>[key,opts.some(([v])=>v===value?.[key])?value[key]:initial[key]]));
 let saved=initial;
 try{
  const previous=JSON.parse(localStorage.getItem(KEY)||'null');
  saved=normalize(previous?.finishRevision===2?previous:{...previous,finish:'classic'});
  if(previous&&previous.finishRevision!==2)localStorage.setItem(KEY,JSON.stringify({...saved,finishRevision:2}));
 }catch{}
 const root=document.documentElement;
 const neonAssets={
  icon:'assets/wired-electric-icon.svg?v=electric-3',
  emblem:'assets/wired-electric-w-pink.svg?v=1',
  wordmark:'assets/wired-electric-ired.webp?v=electric-3'
 };
 function syncThemeAssets(){
  const neon=root.dataset.wiredTheme==='neon';
  document.getElementById('wiredSocialTheme')?.setAttribute('media',neon?'not all':'all');
  document.getElementById('wiredNeonTheme')?.setAttribute('media',neon?'all':'not all');
  for(const [selector,source] of [
   ['.topbar .brand-icon', neon ? neonAssets.emblem : 'assets/wired-anarchy-w.svg?v=2'],
   ['.topbar .brand-wordmark', neon ? neonAssets.wordmark : 'assets/wired-anarchy-ired.svg?v=2']
  ]){
   const img=document.querySelector(selector);
   if(img&&img.getAttribute('src')!==source)img.setAttribute('src',source);
  }
 }
 function apply(value){
  const config=normalize(value);root.dataset.wiredTheme=config.theme;
  for(const [key,val] of Object.entries(config))if(key!=='theme')root.setAttribute('data-lw-'+key,val);
  syncThemeAssets();
 }
 apply(saved);
 const slogan=new Image();slogan.onload=()=>root.toggleAttribute('data-lw-slogan-ready',slogan.naturalWidth>0);slogan.onerror=()=>root.removeAttribute('data-lw-slogan-ready');slogan.src='assets/livewire-rebellion/slogan.webp';
 // Never replace a working brand with a missing image. Check each asset independently.
 const logoPaths={wordmark:'assets/wired-livewire-wordmark.webp?v=1',emblem:'assets/wired-livewire-w.webp?v=1'};
 const logoReady={wordmark:false,emblem:false};
 function syncBrand(){
  for(const key of Object.keys(logoReady))root.toggleAttribute('data-lw-'+key+'-ready',logoReady[key]);
  const useLivewire=root.dataset.wiredTheme==='livewire'&&logoReady.emblem;
  const icon=document.querySelector('link[rel="icon"]');
  if(icon){
   icon.href=useLivewire?logoPaths.emblem:root.dataset.wiredTheme==='neon'?neonAssets.icon:'assets/wired-anarchy-icon.svg?v=2';
   icon.type=useLivewire?'image/webp':'image/svg+xml';
  }
 }
 for(const [key,path] of Object.entries(logoPaths)){
  const img=new Image();
  img.onload=()=>{logoReady[key]=img.naturalWidth>0;syncBrand();};
  img.onerror=()=>{logoReady[key]=false;syncBrand();};
  img.src=path;
 }
 new MutationObserver(syncBrand).observe(root,{attributes:true,attributeFilter:['data-wired-theme']});
 function attachCurrent(panel){
  if(!panel||panel.querySelector(':scope > .lw-current-track'))return;
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');
  svg.setAttribute('class','lw-current-track');svg.setAttribute('viewBox','0 0 300 100');svg.setAttribute('preserveAspectRatio','none');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
  const rect=document.createElementNS(ns,'rect');
  for(const [k,v] of Object.entries({x:1.5,y:1.5,width:297,height:97,rx:4,pathLength:100,'vector-effect':'non-scaling-stroke'}))rect.setAttribute(k,v);
  svg.append(rect);panel.append(svg);
 }
 let dialog;
 function open(){
  if(dialog?.open||document.querySelector('dialog[open]'))return;
  dialog=document.createElement('dialog');dialog.id='wiredAppearanceDialog';dialog.setAttribute('aria-labelledby','wiredAppearanceTitle');
  const form=document.createElement('form');
  form.innerHTML='<h2 id="wiredAppearanceTitle">App Appearance</h2><p>Changes preview as you edit. Save to keep them on this device.</p>';
  const grid=document.createElement('div');grid.className='lw-fields';
  const preview=document.createElement('section');
  preview.className='lw-preview';
  preview.setAttribute('aria-labelledby','lwPreviewTitle');
  preview.innerHTML='<h3 id="lwPreviewTitle">Chat preview</h3><p class="lw-preview-message">See you in chat!</p><p class="lw-preview-help">Try a bubble style or text size below.</p>';
  const groups=[
   ['Materials & lighting',['accent','finish','surface','background','edge','trim','border','framefinish','controlfinish','effects','glow','backdrop','panelopacity']],
   ['Layout & readability',['density','nav','contrast','heading']],
   ['Communities',['community']]
  ];
  const groupGrids=new Map();
  form.append(grid);
  for(const [title,keys] of groups){
   const section=document.createElement('details');section.className='lw-group';section.dataset.lwOnly='';section.open=true;
   const summary=document.createElement('summary');summary.textContent=title;
   const fieldsGrid=document.createElement('div');fieldsGrid.className='lw-fields';
   section.append(summary,fieldsGrid);form.append(section);
   for(const key of keys)groupGrids.set(key,fieldsGrid);
  }
  for(const [key,label,opts] of fields){
   const row=document.createElement('label');row.textContent=label;
   if(key!=='theme')row.dataset.lwOnly='';
   const select=document.createElement('select');select.name=key;
   for(const [value,title] of opts){const o=new Option(title,value);select.add(o);}
   select.value=saved[key];row.append(select);(groupGrids.get(key)||grid).append(row);
   if(key==='theme')grid.append(preview);
   if(key==='background'){
    const sample=document.createElement('span');
    sample.className='lw-background-sample';
    sample.setAttribute('aria-hidden','true');
    row.append(sample);
   }
  }
  const sample=document.createElement('div');sample.className='lw-style-preview';sample.dataset.lwOnly='';
  sample.textContent='Panel border preview';
  attachCurrent(sample);form.append(sample);
  const actions=document.createElement('div');actions.className='lw-actions';
  actions.innerHTML='<button type="button" data-lw-preview-page data-lw-only>Preview full page</button><button type="button" data-lw-edit>Back to settings</button><button type="submit">Save appearance</button><button type="button" data-lw-reset data-lw-only>Reset Livewire</button><button type="button" data-lw-cancel>Cancel</button>';
  const status=document.createElement('p');status.setAttribute('role','status');
  actions.prepend(status);form.append(actions);
  dialog.append(form);document.body.append(dialog);
  const values=()=>normalize(Object.fromEntries(new FormData(form)));
  form.addEventListener('change',()=>apply(values()));
  const previewButton=actions.querySelector('[data-lw-preview-page]');
  const editButton=actions.querySelector('[data-lw-edit]');
  // Use the actual global home renderer rather than recreating its UI.
  // The settings form retains its unsaved draft while the nonmodal toolbar is open.
  const currentDialog=dialog;
  let previewing=false, resizeObserver=null;
  const measureToolbar=()=>root.style.setProperty('--lw-preview-toolbar-height',Math.ceil(currentDialog.getBoundingClientRect().height)+'px');
  function blockPreviewAction(event){
   if(!previewing||currentDialog.contains(event.target))return;
   if(event.type==='keydown'&&event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();togglePagePreview(false);return;}
   // Leave native scrolling, swiping and zooming available; suppress app actions.
   if(event.type==='click'||event.type==='submit'||event.type==='contextmenu'||(event.type==='keydown'&&!['ArrowDown','ArrowUp','PageDown','PageUp','Home','End',' '].includes(event.key)))event.preventDefault();
   event.stopImmediatePropagation();
  }
  const guardedEvents=['click','auxclick','dblclick','pointerdown','pointerup','contextmenu','submit','keydown','dragstart'];
  function clearPreview(){
   previewing=false;
   resizeObserver?.disconnect();resizeObserver=null;
   guardedEvents.forEach(type=>window.removeEventListener(type,blockPreviewAction,true));
   root.removeAttribute('data-lw-real-preview');
   root.style.removeProperty('--lw-preview-toolbar-height');
   currentDialog.removeAttribute('data-lw-page-preview');
  }
  function togglePagePreview(show){
   if(show===previewing)return;
   if(show){
    // Switch off the modal backdrop before using the normal route.
    currentDialog.close();
    previewing=true;
    currentDialog.setAttribute('data-lw-page-preview','');
    root.setAttribute('data-lw-real-preview','');
    try{
     if(typeof goGlobalHome==='function')goGlobalHome();
     else document.querySelector('#app>.tabs [data-page="home"]')?.click();
     currentDialog.show();
     measureToolbar();
     if(typeof ResizeObserver==='function'){resizeObserver=new ResizeObserver(measureToolbar);resizeObserver.observe(currentDialog);}
     guardedEvents.forEach(type=>window.addEventListener(type,blockPreviewAction,true));
     window.scrollTo({top:0,behavior:'instant'});
     editButton.focus({preventScroll:true});
    }catch(error){
     clearPreview();
     if(currentDialog.open)currentDialog.close();
     currentDialog.showModal();
     status.textContent='Home preview could not open. Your changes are still here.';
     console.error('WIRED home preview failed',error);
    }
   }else{
    currentDialog.close();
    clearPreview();
    currentDialog.showModal();
    previewButton.focus({preventScroll:true});
   }
  }
  previewButton.onclick=()=>togglePagePreview(true);
  editButton.onclick=()=>togglePagePreview(false);
  currentDialog.addEventListener('cancel',event=>{
   if(!previewing)return;
   event.preventDefault();togglePagePreview(false);
  });
  currentDialog.addEventListener('keydown',event=>{
   if(previewing&&event.key==='Escape'){event.preventDefault();togglePagePreview(false);}
  });
  actions.querySelector('[data-lw-reset]').onclick=()=>{for(const [key,value] of Object.entries(defaults))form.elements.namedItem(key).value=value;apply(defaults);status.textContent='Livewire defaults previewed.';};
  actions.querySelector('[data-lw-cancel]').onclick=()=>dialog.close();
  form.addEventListener('submit',e=>{e.preventDefault();const next=values();try{localStorage.setItem(KEY,JSON.stringify({...next,finishRevision:2}));}catch{status.textContent='Device storage is unavailable. Changes were not saved.';return;}saved=next;dialog.close();});
  currentDialog.addEventListener('close',()=>{if(currentDialog.open||dialog!==currentDialog)return;clearPreview();apply(saved);currentDialog.remove();dialog=null;});
  try{dialog.showModal();}catch(error){apply(saved);dialog.remove();dialog=null;console.error('WIRED appearance dialog could not open',error);}
 }
 function mount(){
  syncThemeAssets();
  syncBrand();
  let observedDrawer=null,observedView=null;
  const drawerObserver=new MutationObserver(injectDrawer);
  // Keep community icons available beneath covers, even if a cover request fails.
  function syncCommunityCardFallbacks(){
   if(!observedView)return;
   for(const card of observedView.querySelectorAll('.amino-community-card,.wired-community-tile')){
    const icon=card.querySelector('.amino-community-icon img,.wired-tile-icon img');
    const source=icon?.getAttribute('src')?.trim();
    if(!source){
     const fallback='assets/wired-livewire-w.webp';
     if(icon){icon.setAttribute('src',fallback);icon.setAttribute('alt','');}
     const url='url('+JSON.stringify(fallback)+')';
     card.style.setProperty('--lw-card-icon-fallback',url);continue;
    }
    // CSS string escaping prevents URL contents from breaking the declaration.
    const url='url('+JSON.stringify(source)+')';
    if(card.style.getPropertyValue('--lw-card-icon-fallback')!==url)card.style.setProperty('--lw-card-icon-fallback',url);
   }
  }
  const viewObserver=new MutationObserver(()=>{injectAccount();syncCommunityCardFallbacks();});
  function makeButton(onClick){
   const button=document.createElement('button');
   button.type='button';button.className='ghost';button.dataset.wiredAppearance='';
   button.textContent='App Appearance';
   button.addEventListener('click',onClick);
   return button;
  }
  function injectDrawer(){
   const drawer=observedDrawer;
   if(!drawer||!drawer.isConnected||drawer.querySelector('[data-wired-appearance]'))return;
   const target=drawer.querySelector('[data-drawer-section="customization"] .wired-drawer-items')||
    drawer.querySelector('[data-drawer-section="account"] .wired-drawer-items')||
    drawer.querySelector('[data-drawer-section="navigation"] .wired-drawer-items')||
    drawer.querySelector('.wired-drawer-scroll');
   if(!target)return;
   target.append(makeButton(()=>{if(drawer.open)drawer.close();open();}));
  }
  function injectAccount(){
   const panel=observedView?.querySelector('#accountSettingsPanel');
   if(!panel||panel.querySelector('[data-wired-appearance]'))return;
   const button=makeButton(open);
   const heading=panel.querySelector('.section-head');
   if(heading)heading.after(button);else panel.prepend(button);
  }
  function attach(){
   const drawer=document.getElementById('wiredGlobalMenu');
   if(drawer!==observedDrawer){
    drawerObserver.disconnect();observedDrawer=drawer;
    if(drawer)drawerObserver.observe(drawer,{childList:true,subtree:true});
   }
   const view=document.getElementById('view');
   if(view!==observedView){
    viewObserver.disconnect();observedView=view;
    if(view)viewObserver.observe(view,{childList:true,subtree:true,attributes:true,attributeFilter:['src']});
   }
   injectDrawer();injectAccount();syncCommunityCardFallbacks();attachCurrent(document.querySelector('#app > .hero'));
  }
  new MutationObserver(attach).observe(document.body,{childList:true});
  const app=document.getElementById('app');
  if(app)new MutationObserver(attach).observe(app,{childList:true});
  attach();
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();
