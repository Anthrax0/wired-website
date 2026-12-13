/* Owner-approved Red Tech: fixed original artwork, nine regions. */
(()=>{"use strict";
const source=new Image(), S=.09,C=230*S,T=152*S,B=169*S,selector=".profile-chat-text.red-tech-chat-text",tracked=new Set();
function paint(el){
 if(!source.complete||source.naturalWidth!==1086||source.naturalHeight!==362||!el.isConnected)return;
 const w=el.clientWidth,h=el.clientHeight;
 if(w<=2*C||h<=T+B)return;
 let can=el.querySelector(':scope > .wired-red-tech-canvas');if(!can){can=document.createElement('canvas');can.className='wired-red-tech-canvas';can.setAttribute('aria-hidden','true');el.prepend(can);}
 const dpr=Math.min(devicePixelRatio||1,3);
 can.width=Math.ceil(w*dpr);can.height=Math.ceil(h*dpr);can.style.width=w+'px';can.style.height=h+'px';
 const ctx=can.getContext('2d');ctx.scale(can.width/w,can.height/h);
 const r=w-C,b=h-B,mw=w-2*C,mh=h-T-B;
 const draw=(sx,sy,sw,sh,x,y,dw,dh)=>{if(dw>0&&dh>0)ctx.drawImage(source,sx,sy,sw,sh,x,y,dw,dh);};
 // Nine regions: only plain seam samples and interior grow.
 draw(490,150,80,35,C,T,mw,mh);
 draw(490,0,1,152,C,0,mw,T);
 draw(490,193,1,169,C,b,mw,B);
 draw(0,178,230,1,0,T,C,mh);
 draw(856,178,230,1,r,T,C,mh);
 // Original tech markings, angular corners, target and tail at fixed scale.
 draw(0,0,230,152,0,0,C,T);
 draw(856,0,230,152,r,0,C,T);
 draw(0,193,230,169,0,b,C,B);
 draw(856,193,230,169,r,b,C,B);
 el.setAttribute('data-wired-red-tech','');
}

const resize=new ResizeObserver(entries=>entries.forEach(e=>paint(e.target)));
function add(el){if(tracked.has(el))return;tracked.add(el);el.setAttribute('data-wired-red-tech','');resize.observe(el);paint(el);}
function remove(el){resize.unobserve(el);tracked.delete(el);el.removeAttribute('data-wired-red-tech');el.querySelector(':scope > .wired-red-tech-canvas')?.remove();}
function scan(node){if(node.nodeType!==1)return;if(node.matches(selector))add(node);node.querySelectorAll(selector).forEach(add);}
function start(){if(source.naturalWidth!==1086||source.naturalHeight!==362)return;scan(document.body);new MutationObserver(records=>{for(const record of records){if(record.type==='attributes'){if(record.target.matches(selector))add(record.target);else if(tracked.has(record.target))remove(record.target);}else for(const node of record.addedNodes)scan(node);}for(const el of tracked)if(!el.isConnected||!el.matches(selector))remove(el);}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});window.addEventListener('resize',()=>tracked.forEach(paint),{passive:true});}
source.onload=()=>{if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();};source.src=new URL('assets/profile/red-tech/chat-bubble.webp',document.baseURI).href;
})();