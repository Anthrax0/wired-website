/* Owner-approved Electric Aura: exact isolated preview slices and scale. */
(()=>{"use strict";
const source=new Image(),selector=".profile-chat-text.electric-aura-chat-text",tracked=new Set();
const S=.085,cornerCache=new Map();
function paint(el){
 if(!source.complete||source.naturalWidth!==1086||source.naturalHeight!==362||!el.isConnected)return;
 const w=el.clientWidth,h=el.clientHeight;
 const dpr=Math.min(devicePixelRatio||1,3);
 const q=n=>Math.round(n*S*dpr);
 const L=q(230),R=q(230),T=q(130),B=q(114),W=Math.ceil(w*dpr),H=Math.ceil(h*dpr);
 const r=W-R,b=H-B,mw=W-L-R,mh=H-T-B;
 const starW=q(160),starH=q(88);
 if(mw<starW||mh<starH)return;
 let can=el.querySelector(':scope > .wired-electric-aura-canvas');if(!can){can=document.createElement('canvas');can.className='wired-electric-aura-canvas';can.setAttribute('aria-hidden','true');el.prepend(can);}
 can.width=W;can.height=H;can.style.width=w+'px';can.style.height=h+'px';
 const ctx=can.getContext('2d',{willReadFrequently:true});
 const draw=(sx,sy,sw,sh,x,y,dw,dh)=>{if(dw>0&&dh>0)ctx.drawImage(source,sx,sy,sw,sh,x,y,dw,dh);};
 // Nine independent regions: fixed corners, expandable clean rails and dark center.
 draw(450,145,90,60,L,T,mw,mh);
 draw(350,0,1,130,L,0,mw,T);
 draw(350,248,1,114,L,b,mw,B);
 draw(0,142,230,1,0,T,L,mh);
 draw(856,142,230,1,r,T,R,mh);
 const key=[L,R,T,B,starW,starH].join(':');
 if(!cornerCache.has(key)){
  const make=(sx,sy,sw,sh,dw,dh)=>{
   const tile=document.createElement('canvas');tile.width=dw;tile.height=dh;
   const tc=tile.getContext('2d',{willReadFrequently:true});tc.drawImage(source,sx,sy,sw,sh,0,0,dw,dh);
   return tc.getImageData(0,0,dw,dh);
  };
  cornerCache.set(key,[make(0,0,230,130,L,T),make(856,0,230,130,R,T),make(0,248,230,114,L,B),make(856,248,230,114,R,B),make(470,0,160,130,starW,T),make(478,248,160,114,starW,B),make(0,151,230,88,L,starH),make(856,151,230,88,R,starH)]);
 }
 const corners=cornerCache.get(key);
 ctx.putImageData(corners[0],0,0);ctx.putImageData(corners[1],r,0);
 ctx.putImageData(corners[2],0,b);ctx.putImageData(corners[3],r,b);
 // Four original starbursts are separate, fixed-size edge ornaments.
 // The lower-left speech point remains part of its fixed corner.
 const x=L+Math.floor((mw-starW)/2), y=T+Math.floor((mh-starH)/2);
 ctx.putImageData(corners[4],x,0);
 ctx.putImageData(corners[5],x,b);
 ctx.putImageData(corners[6],0,y);
 ctx.putImageData(corners[7],r,y);
 el.setAttribute('data-wired-electric-aura-ready','');
}
const resize=new ResizeObserver(entries=>entries.forEach(e=>paint(e.target)));
function add(el){if(tracked.has(el))return;tracked.add(el);el.setAttribute('data-wired-electric-aura','');resize.observe(el);paint(el);}
function remove(el){resize.unobserve(el);tracked.delete(el);el.removeAttribute('data-wired-electric-aura');el.removeAttribute('data-wired-electric-aura-ready');el.querySelector(':scope > .wired-electric-aura-canvas')?.remove();}
function scan(node){if(node.nodeType!==1)return;if(node.matches(selector))add(node);node.querySelectorAll(selector).forEach(add);}
function start(){if(source.naturalWidth!==1086||source.naturalHeight!==362)return;scan(document.body);new MutationObserver(records=>{for(const record of records){if(record.type==='attributes'){if(record.target.matches(selector))add(record.target);else if(tracked.has(record.target))remove(record.target);}else for(const node of record.addedNodes)scan(node);}for(const el of tracked)if(!el.isConnected||!el.matches(selector))remove(el);}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});window.addEventListener('resize',()=>tracked.forEach(paint),{passive:true});}
source.onload=()=>{if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();};source.src=new URL('assets/profile/electric-aura/chat-bubble.webp',document.baseURI).href;
})();
