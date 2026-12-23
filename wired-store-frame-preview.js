/* Shop previews only: fit visible pixels, not the transparent source canvas. */
(() => {
 "use strict";
 const cache = new Map(), pending = new WeakSet();
 function fitted(src) {
  if (!cache.has(src)) cache.set(src, new Promise(resolve => {
   const img = new Image();
   img.onload = () => {
    try {
     const scale = Math.min(1, 1024 / Math.max(img.naturalWidth, img.naturalHeight));
     const w = Math.max(1, Math.round(img.naturalWidth * scale));
     const h = Math.max(1, Math.round(img.naturalHeight * scale));
     const source = document.createElement("canvas");
     source.width = w; source.height = h;
     const ctx = source.getContext("2d", {willReadFrequently:true});
     ctx.drawImage(img,0,0,w,h);
     const data = ctx.getImageData(0,0,w,h).data;
     let x0=w,y0=h,x1=-1,y1=-1;
     for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
      if (data[(y*w+x)*4+3] > 0) {
       x0=Math.min(x0,x); y0=Math.min(y0,y); x1=Math.max(x1,x); y1=Math.max(y1,y);
      }
     }
     if(x1<x0 || y1<y0) return resolve(null);
     // Uniform scale: preserve aspect ratio, every decoration and original color.
     const bw=x1-x0+1,bh=y1-y0+1, n=384, ratio=(n-8)/Math.max(bw,bh);
     const canvas=document.createElement("canvas");canvas.width=canvas.height=n;
     const target=canvas.getContext("2d");
     target.imageSmoothingQuality="high";
     target.drawImage(source,x0,y0,bw,bh,(n-bw*ratio)/2,(n-bh*ratio)/2,bw*ratio,bh*ratio);
     resolve(canvas);
    } catch (_) { resolve(null); }
   };
   img.onerror=()=>resolve(null);
   img.src=src;
  }));
  return cache.get(src);
 }
 function sync(wrapper) {
  if(pending.has(wrapper))return;
  const img=wrapper.querySelector(":scope > img");
  if(!img)return;
  const url=new URL(img.getAttribute("src"),document.baseURI);
  if(url.origin!==location.origin)return;
  pending.add(wrapper);
  fitted(url.href).then(source=>{
   if(!source||!wrapper.isConnected)return;
   const canvas=document.createElement("canvas");
   canvas.width=source.width;canvas.height=source.height;
   canvas.getContext("2d").drawImage(source,0,0);
   canvas.setAttribute("aria-hidden","true");
   wrapper.append(canvas);
   wrapper.dataset.framePreviewReady="";
  });
 }
 function scan(node) {
  if(node.nodeType!==1)return;
  if(node.matches(".store-frame-preview"))sync(node);
  node.querySelectorAll(".store-frame-preview").forEach(sync);
 }
 function start(){
  scan(document.body);
  new MutationObserver(records=>{for(const r of records)for(const node of r.addedNodes)scan(node);})
   .observe(document.body,{subtree:true,childList:true});
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});
 else start();
})();
