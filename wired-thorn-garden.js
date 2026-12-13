/* Owner-approved Thorn Garden preview: fixed original artwork, nine regions. */
(()=>{"use strict";
const source=new Image(), S=.07,C=350*S,selector=".profile-chat-text.thorn-garden-chat-text",tracked=new Set();
function paint(el){
 if(!source.complete||source.naturalWidth!==1200||source.naturalHeight!==395||!el.isConnected)return;
 const w=el.clientWidth,h=el.clientHeight-5;
 if(w<=2*C||h<32)return;
 let can=el.querySelector(':scope > .wired-thorn-canvas');if(!can){can=document.createElement('canvas');can.className='wired-thorn-canvas';can.setAttribute('aria-hidden','true');el.prepend(can);}
 const dpr=Math.min(devicePixelRatio||1,3);
 can.width=Math.ceil(w*dpr);can.height=Math.ceil((h+5)*dpr);can.style.width=w+'px';can.style.height=h+5+'px';
 const ctx=can.getContext('2d');ctx.scale(can.width/w,can.height/(h+5));
 const left=C,right=w-C,middle=w-2*C;
 const bl=h-(335-120)*S,br=h-(335-220)*S;
 // Actual nine-region construction. The four source corners retain a single
 // uniform scale. Only straight, undecorated seam samples change length.
 const draw=(sx,sy,sw,sh,x,y,dw,dh)=>{if(dw>0&&dh>0)ctx.drawImage(source,sx,sy,sw,sh,x,y,dw,dh);};
 // Center, then four straight edges. No rabbit, flower or gem is repeated.
 draw(420,170,100,50,left,9,middle,h-17);
 draw(390,0,55,145,left,0,middle,145*S);
 draw(390,220,55,135,left,h-115*S,middle,135*S);
 draw(0,110,350,1,0,120*S,C,bl-120*S);
 draw(850,205,350,1,right,145*S,C,br-145*S);
 // Four fixed corners: original roses, rabbits, gem and the original tail.
 draw(0,0,350,120,0,0,C,120*S);
 draw(850,0,350,145,right,0,C,145*S);
 draw(0,120,350,235,0,bl,C,235*S);
 draw(850,220,350,175,right,br,C,175*S);
 el.setAttribute('data-wired-thorn','');
}

const resize=new ResizeObserver(entries=>entries.forEach(e=>paint(e.target)));
function add(el){if(tracked.has(el))return;tracked.add(el);el.setAttribute('data-wired-thorn','');resize.observe(el);paint(el);}
function remove(el){resize.unobserve(el);tracked.delete(el);el.removeAttribute('data-wired-thorn');el.querySelector(':scope > .wired-thorn-canvas')?.remove();}
function scan(node){if(node.nodeType!==1)return;if(node.matches(selector))add(node);node.querySelectorAll(selector).forEach(add);}
function start(){if(source.naturalWidth!==1200||source.naturalHeight!==395)return;scan(document.body);new MutationObserver(records=>{for(const record of records){if(record.type==='attributes'){if(record.target.matches(selector))add(record.target);else if(tracked.has(record.target))remove(record.target);}else for(const node of record.addedNodes)scan(node);}for(const el of tracked)if(!el.isConnected||!el.matches(selector))remove(el);}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});window.addEventListener('resize',()=>tracked.forEach(paint),{passive:true});}
source.onload=()=>{if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();};source.src=new URL('assets/profile/thorn-garden/chat-bubble.webp',document.baseURI).href;
})();