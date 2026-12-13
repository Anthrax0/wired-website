/* Owner-approved Neon Splatter: exact isolated preview slices and scale. */
(()=>{"use strict";
const source=new Image(),selector=".profile-chat-text.neon-splatter-chat-text",tracked=new Set();
const S=.08,cornerCache=new Map();
function paint(el){
 if(!source.complete||source.naturalWidth!==1086||source.naturalHeight!==362||!el.isConnected)return;
 const w=el.clientWidth,h=el.clientHeight;
 if(w<=500*S||h<=335*S)return;
 let can=el.querySelector(':scope > .wired-neon-splatter-canvas');if(!can){can=document.createElement('canvas');can.className='wired-neon-splatter-canvas';can.setAttribute('aria-hidden','true');el.prepend(can);}
 const dpr=Math.min(devicePixelRatio||1,3);
 can.width=Math.ceil(w*dpr);can.height=Math.ceil(h*dpr);can.style.width=w+'px';can.style.height=h+'px';
 const ctx=can.getContext('2d');
 // Snap each fixed corner to the device-pixel grid independently of bubble size.
 // WebKit can otherwise resample fractional joins differently as the canvas grows.
 const px=can.width,py=can.height;
 const L=Math.round(240*S*dpr),R=Math.round(260*S*dpr),T=Math.round(165*S*dpr),B=Math.round(170*S*dpr);
 const r=px-R,b=py-B,mw=px-L-R,mh=py-T-B;
 const draw=(sx,sy,sw,sh,x,y,dw,dh)=>{if(dw>0&&dh>0)ctx.drawImage(source,sx,sy,sw,sh,x,y,dw,dh);};
 // The actual source has transparent outer margins. Use its occupied
 // 710px width, not the empty margins. Four corners stay uniformly scaled.
 // Extend only clean one-dimensional rails; no starburst or paint motif
 // is repeated along the rails. The interior uses a clean dark sample.
 draw(480,145,35,35,L,T,mw,mh);
 draw(520,0,1,165,L,0,mw,T);
 draw(472,192,1,170,L,b,mw,B);
 draw(190,175,240,1,0,T,L,mh);
 draw(640,155,260,1,r,T,R,mh);
 // Cache each original corner at its exact device-pixel size. Reuse the
 // same raster on every repaint; changing canvas dimensions cannot resample it.
 const key=[L,R,T,B].join(':');
 if(!cornerCache.has(key)){
  const make=(sx,sy,sw,sh,dw,dh)=>{
   const tile=document.createElement('canvas');tile.width=dw;tile.height=dh;
   const tc=tile.getContext('2d',{willReadFrequently:true});
   tc.drawImage(source,sx,sy,sw,sh,0,0,dw,dh);
   return tc.getImageData(0,0,dw,dh);
  };
  cornerCache.set(key,[make(190,0,240,165,L,T),make(640,0,260,165,R,T),make(190,192,240,170,L,B),make(640,192,260,170,R,B)]);
 }
 const corners=cornerCache.get(key);
 ctx.putImageData(corners[0],0,0);
 ctx.putImageData(corners[1],r,0);
 ctx.putImageData(corners[2],0,b);
 ctx.putImageData(corners[3],r,b);
 el.setAttribute('data-wired-neon-splatter-ready','');
}
const resize=new ResizeObserver(entries=>entries.forEach(e=>paint(e.target)));
function add(el){if(tracked.has(el))return;tracked.add(el);el.setAttribute('data-wired-neon-splatter','');resize.observe(el);paint(el);}
function remove(el){resize.unobserve(el);tracked.delete(el);el.removeAttribute('data-wired-neon-splatter');el.removeAttribute('data-wired-neon-splatter-ready');el.querySelector(':scope > .wired-neon-splatter-canvas')?.remove();}
function scan(node){if(node.nodeType!==1)return;if(node.matches(selector))add(node);node.querySelectorAll(selector).forEach(add);}
function start(){if(source.naturalWidth!==1086||source.naturalHeight!==362)return;scan(document.body);new MutationObserver(records=>{for(const record of records){if(record.type==='attributes'){if(record.target.matches(selector))add(record.target);else if(tracked.has(record.target))remove(record.target);}else for(const node of record.addedNodes)scan(node);}for(const el of tracked)if(!el.isConnected||!el.matches(selector))remove(el);}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});window.addEventListener('resize',()=>tracked.forEach(paint),{passive:true});}
source.onload=()=>{if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();};source.src=new URL('assets/profile/neon-splatter/chat-bubble.webp',document.baseURI).href;
})();
