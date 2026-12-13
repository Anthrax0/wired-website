/* Owner-approved Tech Fox: exact isolated preview slices and scale. */
(()=>{"use strict";
const source=new Image(),selector=".profile-chat-text.tech-fox-chat-text",tracked=new Set();
const S=.085,frame=new Image(),cache=new Map();
function paint(el){
 if(!source.complete||source.naturalWidth!==1086||source.naturalHeight!==362||!frame.complete||frame.naturalWidth!==640||frame.naturalHeight!==640||!el.isConnected)return;
 const w=el.clientWidth,h=el.clientHeight,dpr=Math.min(devicePixelRatio||1,3);
 const q=n=>Math.round(n*S*dpr);
 const L=q(220),R=q(270),T=q(126),B=q(145),W=Math.ceil(w*dpr),H=Math.ceil(h*dpr);
 const r=W-R,b=H-B,mw=W-L-R,mh=H-T-B;
 if(mw<=0||mh<=0)return;
 let can=el.querySelector(':scope > .wired-tech-fox-canvas');if(!can){can=document.createElement('canvas');can.className='wired-tech-fox-canvas';can.setAttribute('aria-hidden','true');el.prepend(can);}
 can.width=W;can.height=H;can.style.width=w+'px';can.style.height=h+'px';
 const ctx=can.getContext('2d',{willReadFrequently:true});
 const draw=(sx,sy,sw,sh,x,y,dw,dh)=>{if(dw>0&&dh>0)ctx.drawImage(source,sx,sy,sw,sh,x,y,dw,dh);};
 draw(380,120,110,60,L,T,mw,mh);
 draw(385,0,1,126,L,0,mw,T);
 draw(570,217,1,145,L,b,mw,B);
 draw(0,143,220,1,0,T,L,mh);
 draw(816,143,270,1,r,T,R,mh);
 const key=[L,R,T,B].join(':');
 if(!cache.has(key)){
 const make=(sx,sy,sw,sh,dw,dh)=>{const tile=document.createElement('canvas');tile.width=dw;tile.height=dh;const tc=tile.getContext('2d',{willReadFrequently:true});tc.drawImage(source,sx,sy,sw,sh,0,0,dw,dh);return tc.getImageData(0,0,dw,dh);};
 cache.set(key,[make(0,0,220,126,L,T),make(816,0,270,126,R,T),make(0,217,220,145,L,B),make(816,217,270,145,R,B)]);
 }
 const corners=cache.get(key);ctx.putImageData(corners[0],0,0);ctx.putImageData(corners[1],r,0);ctx.putImageData(corners[2],0,b);ctx.putImageData(corners[3],r,b);
 let emblem=el.querySelector('.wired-tech-fox-emblem');if(!emblem){emblem=document.createElement('canvas');emblem.className='wired-tech-fox-emblem';emblem.setAttribute('aria-hidden','true');el.append(emblem);}
 emblem.width=Math.ceil(26*dpr);emblem.height=Math.ceil(27*dpr);const ec=emblem.getContext('2d');
 // Isolate the original fox head from the profile frame. The angular clip
 // excludes the circular frame rails; the complete head is never resized.
 ec.save();ec.scale(emblem.width/144,emblem.height/149);ec.beginPath();ec.moveTo(0,0);ec.lineTo(54,25);ec.lineTo(90,25);ec.lineTo(144,0);ec.lineTo(137,69);ec.lineTo(123,100);ec.lineTo(98,133);ec.lineTo(72,149);ec.lineTo(46,133);ec.lineTo(21,100);ec.lineTo(7,69);ec.closePath();ec.clip();ec.drawImage(frame,248,0,144,149,0,0,144,149);ec.restore();
 el.setAttribute('data-wired-tech-fox-ready','');
}
const resize=new ResizeObserver(entries=>entries.forEach(e=>paint(e.target)));
function add(el){if(tracked.has(el))return;tracked.add(el);el.setAttribute('data-wired-tech-fox','');resize.observe(el);paint(el);}
function remove(el){resize.unobserve(el);tracked.delete(el);el.removeAttribute('data-wired-tech-fox');el.removeAttribute('data-wired-tech-fox-ready');el.querySelectorAll(':scope > .wired-tech-fox-canvas,:scope > .wired-tech-fox-emblem').forEach(n=>n.remove());}
function scan(node){if(node.nodeType!==1)return;if(node.matches(selector))add(node);node.querySelectorAll(selector).forEach(add);}
function start(){if(source.naturalWidth!==1086||source.naturalHeight!==362||frame.naturalWidth!==640||frame.naturalHeight!==640)return;scan(document.body);new MutationObserver(records=>{for(const record of records){if(record.type==='attributes'){if(record.target.matches(selector))add(record.target);else if(tracked.has(record.target))remove(record.target);}else for(const node of record.addedNodes)scan(node);}for(const el of tracked)if(!el.isConnected||!el.matches(selector))remove(el);}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});window.addEventListener('resize',()=>tracked.forEach(paint),{passive:true});}
let started=false;
function ready(){if(started||source.naturalWidth!==1086||source.naturalHeight!==362||frame.naturalWidth!==640||frame.naturalHeight!==640)return;started=true;if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();}
source.onload=ready;frame.onload=ready;
source.src=new URL('assets/profile/tech-fox/chat-bubble.webp',document.baseURI).href;
frame.src=new URL('assets/profile/tech-fox/frame.webp',document.baseURI).href;
})();
