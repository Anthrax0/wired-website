/* Approved Crimson Bloom preview renderer; fixed nine regions and original floral decal. */
(()=>{"use strict";
const source=new Image(), S=.1,C=8, selector=".profile-chat-text.crimson-bloom-chat-text", tracked=new Set();
function paint(el){
 if(!source.complete||!source.naturalWidth||!el.isConnected)return;
 const w=el.clientWidth,h=el.clientHeight-6;
 if(w<40||h<30)return;
 let can=el.querySelector(':scope > .wired-crimson-canvas');if(!can){can=document.createElement('canvas');can.className='wired-crimson-canvas';can.setAttribute('aria-hidden','true');el.prepend(can);}
 const dpr=Math.min(devicePixelRatio||1,3);
 can.width=Math.ceil(w*dpr);can.height=Math.ceil((h+6)*dpr);can.style.width=w+'px';can.style.height=h+6+'px';
 const ctx=can.getContext('2d');ctx.scale(can.width/w,can.height/(h+6));
 // A nine-region matrix. The left source cap is unillustrated; use its
 // reflected geometry for the right cap. Corners remain 8 by 8 CSS px.
 const srcX=[0,80,500,580],srcY=[25,105,199,279],dx=[0,C,w-C,w],dy=[0,C,h-C,h];
 for(let row=0;row<3;row++)for(let col=0;col<3;col++){
  const sy=srcY[row],sh=srcY[row+1]-sy,ty=dy[row],th=dy[row+1]-ty;
  const tx=dx[col],tw=dx[col+1]-tx;
  if(col===0)ctx.drawImage(source,0,sy,80,sh,tx,ty,tw,th);
  if(col===1)ctx.drawImage(source,500,sy,80,sh,tx,ty,tw,th);
  if(col===2){ctx.save();ctx.translate(w,0);ctx.scale(-1,1);ctx.drawImage(source,0,sy,80,sh,0,ty,tw,th);ctx.restore();}
 }
 // Fixed bottom-right floral decal from the original art. No repetition,
 // alpha filter, recoloring or independent x/y scaling. Keep it inside the frame.
 const flowerScale=.075,fw=292*flowerScale,fh=225*flowerScale;
 ctx.save();ctx.translate(w-fw-1,h-fh-1);ctx.scale(flowerScale,flowerScale);
 ctx.beginPath();[[5,218],[7,195],[38,174],[67,170],[93,137],[105,102],[88,62],[101,26],[129,12],[181,1],[251,0],[279,25],[282,140],[271,182],[245,205],[210,219],[5,218]].forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.clip();
 ctx.drawImage(source,794,43,292,225,0,0,292,225);ctx.restore();
 // Preserve the source speech point as a single fixed region.
 ctx.save();ctx.translate(5,h-2);ctx.scale(S,S);ctx.beginPath();ctx.moveTo(28,0);ctx.lineTo(93,0);ctx.lineTo(0,67);ctx.closePath();ctx.clip();ctx.drawImage(source,70,265,100,67,0,0,100,67);ctx.restore();
 el.setAttribute('data-wired-crimson','');
}

const resize=new ResizeObserver(entries=>entries.forEach(e=>paint(e.target)));
function add(el){if(tracked.has(el))return;tracked.add(el);el.setAttribute('data-wired-crimson','');resize.observe(el);paint(el);}
function remove(el){resize.unobserve(el);tracked.delete(el);el.removeAttribute('data-wired-crimson');el.querySelector(':scope > .wired-crimson-canvas')?.remove();}
function scan(node){if(node.nodeType!==1)return;if(node.matches(selector))add(node);node.querySelectorAll(selector).forEach(add);}
function start(){if(source.naturalWidth!==1086||source.naturalHeight!==362)return;scan(document.body);new MutationObserver(records=>{for(const record of records){if(record.type==='attributes'){if(record.target.matches(selector))add(record.target);else if(tracked.has(record.target))remove(record.target);}else for(const node of record.addedNodes)scan(node);}for(const el of tracked)if(!el.isConnected||!el.matches(selector))remove(el);}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});window.addEventListener('resize',()=>tracked.forEach(paint),{passive:true});}
source.onload=()=>{if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();};source.src=new URL('assets/profile/crimson-bloom/chat-bubble.webp',document.baseURI).href;
})();