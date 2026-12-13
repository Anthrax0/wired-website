/* Owner-approved Boneyard: fixed original skull artwork and tiled parchment. */
(() => {
 "use strict";
 const selector=".profile-chat-text.boneyard-chat-text";
 const img=new Image(), tracked=new Map();
 let loaded=false;
 function boneyard(ctx,img,w,h){
  const inset=5,scale=.10;
  ctx.save();
  ctx.beginPath();ctx.moveTo(12,inset);ctx.lineTo(w-12,inset);ctx.quadraticCurveTo(w-inset,inset,w-inset,12);
  ctx.lineTo(w-inset,h-12);ctx.quadraticCurveTo(w-inset,h-inset,w-12,h-inset);ctx.lineTo(12,h-inset);
  ctx.quadraticCurveTo(inset,h-inset,inset,h-12);ctx.lineTo(inset,12);ctx.quadraticCurveTo(inset,inset,12,inset);ctx.closePath();
  ctx.fillStyle='#d7b681';ctx.fill();ctx.clip();
  // Tile the actual parchment at a fixed scale, alternating direction to soften joins.
  const tw=56,th=28;
  for(let y=0;y<h;y+=th)for(let x=0;x<w;x+=tw){
   ctx.save();ctx.translate(x+(x/tw%2?tw:0),y+(y/th%2?th:0));ctx.scale(x/tw%2?-1:1,y/th%2?-1:1);
   ctx.drawImage(img,375,102,280,140,0,0,tw,th);ctx.restore();
  }
  ctx.restore();
  ctx.strokeStyle='#3e2816';ctx.lineWidth=5;ctx.stroke();
  ctx.strokeStyle='#b28a52';ctx.lineWidth=3;ctx.stroke();
  ctx.strokeStyle='#eed6a4';ctx.lineWidth=1.1;ctx.stroke();
  function decal(sx,sy,sw,sh,dx,dy,poly){
   ctx.save();ctx.translate(dx,dy);ctx.scale(scale,scale);
   ctx.beginPath();poly.forEach(([x,y],i)=>i?ctx.lineTo(x-sx,y-sy):ctx.moveTo(x-sx,y-sy));ctx.closePath();ctx.clip();
   ctx.drawImage(img,sx,sy,sw,sh,0,0,sw,sh);ctx.restore();
  }
  // Real horned skull and smaller skull on the left; fixed right skull cluster.
  decal(10,0,270,240,0,0,[[10,0],[280,0],[280,70],[230,110],[208,150],[190,226],[150,240],[110,204],[65,217],[10,190]]);
  decal(930,68,156,240,w-15.6,h-24,[[980,68],[1086,68],[1086,308],[930,308],[930,238],[952,195],[947,150]]);
  // Preserve the original little bone speech point, independently anchored.
  decal(45,263,128,99,2,h-9.9,[[45,263],[173,263],[115,314],[68,362],[45,345]]);
 }

 function remove(el){
  const state=tracked.get(el);if(!state)return;
  observer.unobserve(el);tracked.delete(el);state.canvas.remove();
  el.removeAttribute("data-wired-boneyard");
 }
 function paint(el){
  const state=tracked.get(el);if(!state||!el.isConnected)return;
  const w=el.clientWidth,h=el.clientHeight;if(w<34||h<34)return;
  const dpr=Math.min(window.devicePixelRatio||1,2,4096/Math.max(w,h));
  if(state.w===w&&state.h===h&&state.dpr===dpr)return;
  const canvas=state.canvas;canvas.width=Math.ceil(w*dpr);canvas.height=Math.ceil(h*dpr);
  canvas.style.width=w+"px";canvas.style.height=h+"px";
  const ctx=canvas.getContext("2d");if(!ctx){remove(el);return;}
  ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
  boneyard(ctx,img,w,h);state.w=w;state.h=h;state.dpr=dpr;
 }
 const observer=new ResizeObserver(entries=>{for(const entry of entries)paint(entry.target);});
 function add(el){
  if(!loaded||tracked.has(el)||!el.matches(selector))return;
  const canvas=document.createElement("canvas");
  canvas.className="wired-boneyard-canvas";canvas.setAttribute("aria-hidden","true");
  tracked.set(el,{canvas});el.setAttribute("data-wired-boneyard","");
  el.prepend(canvas);observer.observe(el);paint(el);
 }
 function scan(node){if(node.nodeType!==1)return;if(node.matches(selector))add(node);node.querySelectorAll(selector).forEach(add);}
 function start(){
  if(img.naturalWidth!==1086||img.naturalHeight!==362)return;
  loaded=true;scan(document.body);
  new MutationObserver(records=>{
   for(const record of records){
    if(record.type==="attributes"){
     if(record.target.matches(selector))add(record.target);else remove(record.target);
    }else for(const n of record.addedNodes)scan(n);
   }
   for(const el of tracked.keys())if(!el.isConnected||!el.matches(selector))remove(el);
  }).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["class"]});
  window.addEventListener("resize",()=>{for(const el of tracked.keys())paint(el);},{passive:true});
 }
 img.onload=()=>{if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();};
 img.src=new URL("assets/profile/boneyard/chat-bubble.webp",document.baseURI).href;
})();