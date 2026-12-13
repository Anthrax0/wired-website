/* WIRED illustrated message skins. Decoration pixels are scaled uniformly,
 * never tiled or stretched vertically. Only the unillustrated body expands.
 * Original assets and ordinary chat bubbles are not modified.
 */
(() => {
 "use strict";
 const skins={
  "citrus":[.24,.76,"#30051c","#ff9c24"],
  "watermelon":[.29,.71,"#c90c0b","#497d18"],
  "thorn-garden":[.26,.74,"#170a20","#714587"],
  "emo-kitty":[.24,.76,"#111111","#484348"],
  "glitched":[.25,.75,"#10071a","#48c9ec"],
  "red-tech":[.22,.78,"#170403","#e92920"],
  "crimson-bloom":[.17,.73,"#161114","#bf1624"],
  "neon-punk":[.25,.75,"#0b080b","#d71b86"],
  "neon-splatter":[.28,.72,"#12091c","#bc2bcd"],
  "black-serpent":[.29,.71,"#1d1d1d","#757578"],
  "boneyard":[.32,.76,"#e3c79b","#a47b48"],
  "electric-aura":[.25,.75,"#110d48","#9449fc"],
  "tech-fox":[.25,.70,"#050e0c","#27dc98"],
  "wired-staff":[.23,.77,"#15151a","#8b8b94"],
  "wired-staff-anarchy":[.23,.77,"#24211e","#8e8776"],
  "wired-staff-livewire":[.25,.75,"#151517","#9a3133"]
 };
 const selector=Object.keys(skins).map(k=>".profile-chat-text."+k+"-chat-text").join(",");
 const jobs=new Map(),images=new Map(),renders=new Map(),queued=new Set();
 let frame=0;
 function getSource(el){
  const skin=Object.keys(skins).find(k=>el.classList.contains(k+"-chat-text"));
  if(!skin)return null;
  const saved=jobs.get(el);
  if(saved?.skin===skin)return saved;
  const raw=getComputedStyle(el).borderImageSource;
  const match=/^url\(["']?(.*?)["']?\)$/.exec(raw);
  if(!match)return null;
  const url=new URL(match[1],document.baseURI);
  if(url.origin!==location.origin)return null;
  return {skin,url:url.href};
 }
 function load(url){
  if(!images.has(url))images.set(url,new Promise(resolve=>{
   const img=new Image();
   img.onload=()=>resolve(img);
   img.onerror=()=>resolve(null);
   img.src=url;
  }));
  return images.get(url);
 }
 function compose(img,w,h,padL,padR,skin){
  const [lf,rf,fill,rail]=skins[skin],iw=img.naturalWidth,ih=img.naturalHeight;
  const a=Math.round(iw*lf),b=Math.round(iw*rf);
  // A single uniform scale for every illustrated region, even on narrow cards.
  const scale=Math.min(.22,w/iw,h/ih,(padL+12)/a,(padR+12)/(iw-b));
  if(!Number.isFinite(scale)||scale<=0)return "";
  const extraW=Math.max(0,w-iw*scale),extraH=Math.max(0,h-ih*scale);
  const dpr=Math.min(window.devicePixelRatio||1,2,4096/Math.max(w,h));
  const canvas=document.createElement("canvas");
  canvas.width=Math.max(1,Math.round(w*dpr));canvas.height=Math.max(1,Math.round(h*dpr));
  const ctx=canvas.getContext("2d");if(!ctx)return "";
  ctx.scale(canvas.width/w,canvas.height/h);
  const y=extraH, gap=extraW/2, left=a*scale, middle=(b-a)*scale, right=(iw-b)*scale;
  // When more lines are needed, put a matching expandable panel behind the
  // art. End caps stay together at the bottom instead of elongating fruit,
  // skulls, leaves or other motifs. The original tail stays at the bottom.
  if(extraH>1){
   const inset=Math.min(12,w*.055),top=Math.max(3,ih*scale*.16),bottom=Math.max(4,ih*scale*.20);
   ctx.fillStyle=fill;ctx.strokeStyle=rail;ctx.lineWidth=1.5;
   ctx.beginPath();ctx.roundRect(inset,top,Math.max(1,w-2*inset),Math.max(1,h-top-bottom),Math.min(12,w*.06));ctx.fill();ctx.stroke();
  }
  // Draw end caps and the center motif with exactly equal x/y scale.
  ctx.drawImage(img,0,0,a,ih,0,y,left,ih*scale);
  ctx.drawImage(img,b,0,iw-b,ih,left+extraW+middle,y,right,ih*scale);
  // Split the central illustration at its unobstructed interior row.
  // Its top and bottom rails retain their original height and proportions;
  // only the interior row expands vertically.
  const seam=Math.max(1,Math.floor(ih*.48)),topH=seam*scale,bottomH=(ih-seam)*scale;
  const bands=(sx,sw,dx,dw)=>{
   ctx.drawImage(img,sx,0,sw,seam,dx,0,dw,topH);
   if(extraH>0)ctx.drawImage(img,sx,seam,sw,1,dx,topH,dw,extraH);
   ctx.drawImage(img,sx,seam,sw,ih-seam,dx,topH+extraH,dw,bottomH);
  };
  // Only thin rail/texture columns are extended horizontally, never an
  // entire decorative end cap or the artwork in the central segment.
  if(gap>0){bands(a,1,left,gap);bands(b-1,1,left+gap+middle,gap);}
  bands(a,b-a,left+gap,middle);
  return canvas.toDataURL("image/webp",.92);
 }
 async function paint(el){
  const info=jobs.get(el);if(!info||!el.isConnected)return;
  const img=await load(info.url);
  if(!img||jobs.get(el)!==info||!el.isConnected)return;
  const w=el.offsetWidth,h=el.offsetHeight;if(w<10||h<10)return;
  const css=getComputedStyle(el),padL=parseFloat(css.paddingLeft)||0,padR=parseFloat(css.paddingRight)||0;
  const key=[info.skin,w,h,padL,padR,window.devicePixelRatio||1].join(":");
  if(info.last===key)return;
  let art=renders.get(key);
  if(!art){try{art=compose(img,w,h,padL,padR,info.skin);}catch{return;}
   if(!art)return;
   renders.set(key,art);if(renders.size>48)renders.delete(renders.keys().next().value);
  }
  info.last=key;
  el.style.setProperty("--wired-bubble-render",'url("'+art+'")');
  el.setAttribute("data-wired-bubble-safe","");
 }
 function enqueue(el){queued.add(el);if(!frame)frame=requestAnimationFrame(()=>{frame=0;for(const node of queued){queued.delete(node);void paint(node);}});}
 const resize=new ResizeObserver(entries=>{for(const e of entries)enqueue(e.target);});
 const visible=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting)enqueue(e.target);},{rootMargin:"160px"});
 function stop(el){resize.unobserve(el);visible.unobserve(el);jobs.delete(el);queued.delete(el);el.removeAttribute("data-wired-bubble-safe");el.style.removeProperty("--wired-bubble-render");}
 function register(el){
  const old=jobs.get(el),skin=Object.keys(skins).find(k=>el.classList.contains(k+"-chat-text"));
  if(old?.skin===skin)return;
  if(old)stop(el);
  if(!skin||!el.matches(selector))return;
  const info=getSource(el);if(!info)return;
  jobs.set(el,info);resize.observe(el);visible.observe(el);enqueue(el);
 }
 function scan(node){if(node.nodeType!==1)return;if(node.matches(selector))register(node);node.querySelectorAll(selector).forEach(register);}
 function start(){
  scan(document.body);
  new MutationObserver(records=>{
   for(const r of records){
    if(r.type==="attributes"){if(jobs.has(r.target)||r.target.matches(selector))register(r.target);}
    else{for(const n of r.addedNodes)scan(n);}
   }
   for(const el of jobs.keys())if(!el.isConnected)stop(el);
  }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["class"]});
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
})();
