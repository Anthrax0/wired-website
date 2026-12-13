/* Owner-approved Emo Kitty skin: exact preview decal geometry, dynamic chat and shop support. */
(() => {
 "use strict";
 const selector=".profile-chat-text.emo-kitty-chat-text";
 const img=new Image(), tracked=new Map();
 let loaded=false;
 function kitty(ctx,img,w,h){
  function decal(sx,sy,sw,sh,dx,dy,scale,poly){
   ctx.save();ctx.translate(dx,dy);ctx.scale(scale,scale);
   if(poly){ctx.beginPath();poly.forEach(([x,y],i)=>i?ctx.lineTo(x-sx,y-sy):ctx.moveTo(x-sx,y-sy));ctx.closePath();ctx.clip();}
   ctx.drawImage(img,sx,sy,sw,sh,0,0,sw,sh);ctx.restore();
  }
  const top=6,bottom=h-6,left=2,right=w-2,r=15;
  function ring(inset){const x=left+inset,y=top+inset,X=right-inset,Y=bottom-inset,R=r-inset;
   ctx.beginPath();ctx.moveTo(x+R,y);ctx.lineTo(X-R,y);ctx.lineTo(X-R*.36,y+R*.36);ctx.lineTo(X,y+R);
   ctx.lineTo(X,Y-R);ctx.lineTo(X-R*.36,Y-R*.36);ctx.lineTo(X-R,Y);ctx.lineTo(x+R,Y);ctx.lineTo(x+R*.36,Y-R*.36);ctx.lineTo(x,Y-R);ctx.lineTo(x,y+R);ctx.lineTo(x+R*.36,y+R*.36);ctx.closePath();}
  // Ears are cropped from the real profile frame and never stretched.
  decal(35,12,110,122,4,0,.091,[[35,12],[145,99],[92,134],[56,89]]);
  decal(367,12,110,122,w-14,0,.091,[[367,99],[477,12],[456,90],[420,134]]);
  ring(0);ctx.fillStyle='#111112';ctx.fill();
  ring(1.4);ctx.fillStyle='#303033';ctx.fill();
  ring(4.1);ctx.fillStyle='#0d0d0f';ctx.fill();
  // Fixed faceted highlights and red forehead markings.
  ctx.fillStyle='#444447';ctx.beginPath();ctx.moveTo(left+10,top+4);ctx.lineTo(left+15,top+1.4);ctx.lineTo(left+19,top+4);ctx.closePath();ctx.fill();
  ctx.fillStyle='#e51d28';for(const x of [w/2-4,w/2+1]){ctx.beginPath();ctx.moveTo(x,top+1.4);ctx.lineTo(x+3.6,top+1.4);ctx.lineTo(x+2.5,top+5);ctx.closePath();ctx.fill();}
  // Frame's original red/white bandages and upper-right piercings.
  decal(37,203,76,117,2,top+9,.068,[[37,203],[94,215],[81,241],[113,273],[93,318],[52,291],[37,269]]);
  decal(356,101,104,103,w-10,top+4,.075,[[356,126],[383,119],[400,105],[418,101],[425,135],[460,162],[450,189],[416,181],[408,204],[389,201],[391,166],[356,149]]);
  decal(426,65,50,60,w-7,1,.065,[[426,65],[476,65],[476,125],[426,125]]);
  // Exact original bow, fixed scale, anchored to bottom center independently.
  decal(113,372,280,132,w/2-12.6,h-12,.09,[[113,410],[126,381],[152,373],[200,394],[224,393],[256,391],[283,398],[328,380],[366,373],[388,388],[393,440],[377,478],[308,484],[279,499],[230,504],[205,485],[140,484],[116,459]]);
 }

 function remove(el){
  const state=tracked.get(el);if(!state)return;
  observer.unobserve(el);tracked.delete(el);state.canvas.remove();
  el.removeAttribute("data-wired-emo-kitty");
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
  kitty(ctx,img,w,h);state.w=w;state.h=h;state.dpr=dpr;
 }
 const observer=new ResizeObserver(entries=>{for(const entry of entries)paint(entry.target);});
 function add(el){
  if(!loaded||tracked.has(el)||!el.matches(selector))return;
  const canvas=document.createElement("canvas");
  canvas.className="wired-emo-kitty-canvas";canvas.setAttribute("aria-hidden","true");
  tracked.set(el,{canvas});el.setAttribute("data-wired-emo-kitty","");
  el.prepend(canvas);observer.observe(el);paint(el);
 }
 function scan(node){if(node.nodeType!==1)return;if(node.matches(selector))add(node);node.querySelectorAll(selector).forEach(add);}
 function start(){
  if(img.naturalWidth!==512||img.naturalHeight!==512)return;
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
 img.src=new URL("assets/profile/emo-kitty/frame.webp",document.baseURI).href;
})();