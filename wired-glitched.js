/* Approved compact Glitched skin. */
(() => {
 "use strict";
 const selector=".profile-chat-text.glitched-chat-text";
 const img=new Image(), tracked=new Map();
 let loaded=false;
 const cfg={file:'glitched',scale:.065,x:[[0,420],[420,421],[825,826],[826,1086]],y:[[0,145],[145,146],[146,362]],min:48};
 function axis(parts,length,scale){
  const fixed=parts.reduce((sum,[a,b])=>sum+(b-a===1?0:(b-a)*scale),0);
  const n=parts.filter(([a,b])=>b-a===1).length;
  if(length<fixed+n)return null;
  let at=0;return parts.map(([a,b])=>{const size=b-a===1?(length-fixed)/n:(b-a)*scale;const out=[a,b-a,at,size];at+=size;return out;});
 }

 function remove(el){
  const state=tracked.get(el);if(!state)return;
  observer.unobserve(el);tracked.delete(el);state.canvas.remove();
  el.removeAttribute("data-wired-glitched");
 }
 function paint(el){
  const state=tracked.get(el);if(!state||!el.isConnected)return;
  const w=el.clientWidth,h=el.clientHeight;const xx=axis(cfg.x,w,cfg.scale),yy=axis(cfg.y,h,cfg.scale);if(!xx||!yy)return;
  const dpr=Math.min(window.devicePixelRatio||1,2,4096/Math.max(w,h));
  if(state.w===w&&state.h===h&&state.dpr===dpr)return;
  const canvas=state.canvas;canvas.width=Math.ceil(w*dpr);canvas.height=Math.ceil(h*dpr);
  canvas.style.width=w+"px";canvas.style.height=h+"px";
  const ctx=canvas.getContext("2d");if(!ctx){remove(el);return;}
  ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
  for(const [sx,sw,dx,dw] of xx)for(const [sy,sh,dy,dh] of yy)ctx.drawImage(img,sx,sy,sw,sh,dx,dy,dw,dh);state.w=w;state.h=h;state.dpr=dpr;
 }
 const observer=new ResizeObserver(entries=>{for(const entry of entries)paint(entry.target);});
 function add(el){
  if(!loaded||tracked.has(el)||!el.matches(selector))return;
  const canvas=document.createElement("canvas");
  canvas.className="wired-glitched-canvas";canvas.setAttribute("aria-hidden","true");
  tracked.set(el,{canvas});el.setAttribute("data-wired-glitched","");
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
 img.src=new URL("assets/profile/glitched/chat-bubble.webp",document.baseURI).href;
})();