/* WIRED Appearance: reversible, device-local presentation preferences. */
(function(){
 'use strict';
 const KEY='wired.appearance.livewire.v1';
 const defaults={theme:'livewire',accent:'crimson',surface:'brushed',background:'cables',edge:'industrial',effects:'static',density:'normal',type:'normal',chat:'graphite',nav:'glow',community:'respect',contrast:'standard',heading:'metal'};
 const fields=[
 ['theme','App theme',[['livewire','Livewire (preview)'],['anarchy','Anarchy (default)']]],
 ['accent','Accent color',[['crimson','Electric red'],['blue','Electric blue'],['violet','Violet'],['amber','Amber'],['green','Acid green'],['silver','Silver']]],
 ['surface','Panel finish',[['brushed','Brushed steel'],['graphite','Graphite'],['matte','Matte black']]],
 ['background','App background',[['cables','Cable edges'],['steel','Dark steel'],['plain','Plain black']]],
 ['edge','Frame shape',[['industrial','Industrial'],['square','Square'],['rounded','Rounded']]],
 ['effects','Electrical effects',[['static','Static glow'],['subtle','Gentle pulse'],['off','Off']]],
 ['density','Card spacing',[['normal','Standard'],['compact','Compact'],['spacious','Spacious']]],
 ['type','Chat text size',[['normal','Standard'],['large','Large'],['small','Small']]],
 ['chat','Default chat bubbles',[['graphite','Graphite'],['dark','Black'],['tinted','Accent tint']]],
 ['nav','Active navigation',[['glow','Glow'],['line','Underline']]],
 ['community','Community accents',[['respect','Keep community colors'],['personal','Use my accent']]],
 ['contrast','Text contrast',[['standard','Standard'],['high','High contrast']]],
 ['heading','Section titles',[['metal','Steel plate'],['line','Accent underline'],['plain','Minimal']]]
 ];
 const initial={...defaults,theme:'anarchy'};
 const normalize=value=>Object.fromEntries(fields.map(([key,,opts])=>[key,opts.some(([v])=>v===value?.[key])?value[key]:initial[key]]));
 let saved=initial;
 try{saved=normalize(JSON.parse(localStorage.getItem(KEY)||'null'));}catch{}
 const root=document.documentElement;
 function apply(value){
  const config=normalize(value);root.dataset.wiredTheme=config.theme;
  for(const [key,val] of Object.entries(config))if(key!=='theme')root.setAttribute('data-lw-'+key,val);
 }
 apply(saved);
 // Never replace a working brand with a missing image. Check each asset independently.
 const logoPaths={wordmark:'assets/wired-livewire-wordmark.webp?v=1',emblem:'assets/wired-livewire-w.webp?v=1'};
 const logoReady={wordmark:false,emblem:false};
 function syncBrand(){
  for(const key of Object.keys(logoReady))root.toggleAttribute('data-lw-'+key+'-ready',logoReady[key]);
  const useLivewire=root.dataset.wiredTheme==='livewire'&&logoReady.emblem;
  const icon=document.querySelector('link[rel="icon"]');
  if(icon){
   icon.href=useLivewire?logoPaths.emblem:'assets/wired-anarchy-icon.svg?v=2';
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
 let dialog;
 function open(){
  if(dialog?.open||document.querySelector('dialog[open]'))return;
  dialog=document.createElement('dialog');dialog.id='wiredAppearanceDialog';dialog.setAttribute('aria-labelledby','wiredAppearanceTitle');
  const form=document.createElement('form');
  form.innerHTML='<h2 id="wiredAppearanceTitle">App Appearance</h2><p>Try the optional Livewire preview, or keep Anarchy. Preview changes live, then save or cancel. Expand a section to customize Livewire. Livewire settings do not change Anarchy. Preferences stay on this device; community artwork and equipped cosmetics remain unchanged.</p>';
  const themeGrid=document.createElement('div');themeGrid.className='lw-fields';
  form.append(themeGrid);
  const groups=[['Materials & lighting',['accent','surface','background','edge','effects']],['Layout & readability',['density','type','contrast','heading','nav']],['Chat & communities',['chat','community']]];
  const grids={theme:themeGrid};
  for(const [title,keys] of groups){
   const section=document.createElement('details');section.className='lw-group';
   const summary=document.createElement('summary');summary.textContent=title;
   const grid=document.createElement('div');grid.className='lw-fields';
   section.append(summary,grid);form.append(section);
   for(const key of keys)grids[key]=grid;
  }
  for(const [key,label,opts] of fields){
   const row=document.createElement('label');row.textContent=label;
   const select=document.createElement('select');select.name=key;
   for(const [value,title] of opts){const o=new Option(title,value);select.add(o);}
   select.value=saved[key];row.append(select);grids[key].append(row);
  }
  const actions=document.createElement('div');actions.className='lw-actions';
  actions.innerHTML='<button type="submit">Save appearance</button><button type="button" data-lw-reset>Reset Livewire</button><button type="button" data-lw-cancel>Cancel</button>';
  form.append(actions);const status=document.createElement('p');status.setAttribute('role','status');form.append(status);
  dialog.append(form);document.body.append(dialog);
  const values=()=>normalize(Object.fromEntries(new FormData(form)));
  form.addEventListener('change',()=>apply(values()));
  actions.querySelector('[data-lw-reset]').onclick=()=>{for(const [key,value] of Object.entries(defaults))form.elements.namedItem(key).value=value;apply(defaults);status.textContent='Livewire defaults previewed.';};
  actions.querySelector('[data-lw-cancel]').onclick=()=>dialog.close();
  form.addEventListener('submit',e=>{e.preventDefault();const next=values();try{localStorage.setItem(KEY,JSON.stringify(next));}catch{status.textContent='Device storage is unavailable. Changes were not saved.';return;}saved=next;dialog.close();});
  dialog.addEventListener('close',()=>{apply(saved);dialog.remove();dialog=null;},{once:true});
  try{dialog.showModal();}catch(error){apply(saved);dialog.remove();dialog=null;console.error('WIRED appearance dialog could not open',error);}
 }
 function mount(){
  let observedDrawer=null,observedView=null;
  const drawerObserver=new MutationObserver(injectDrawer);
  const viewObserver=new MutationObserver(injectAccount);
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
   const target=drawer.querySelector('[data-drawer-section="account"] .wired-drawer-items')||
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
    if(view)viewObserver.observe(view,{childList:true,subtree:true});
   }
   injectDrawer();injectAccount();
  }
  new MutationObserver(attach).observe(document.body,{childList:true});
  const app=document.getElementById('app');
  if(app)new MutationObserver(attach).observe(app,{childList:true});
  attach();
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();
