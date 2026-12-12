/* WIRED illustrated-frame fit, shared by all profile portraits.
 * Fit the transparent aperture rather than the original image's canvas.
 * Square transparent artwork is required; preserve the original art pixels.
 */
(() => {
  "use strict";
  const N = 256, cache = new Map(), pending = new WeakMap();
  const quantile = (a, q) => a.slice().sort((x,y)=>x-y)[Math.floor((a.length-1)*q)];
  function measure(pixels) {
    const alpha = (x,y) => pixels[(Math.round(y)*N+Math.round(x))*4+3];
    function rays(cx,cy) {
      const hits = [];
      for (let i=0;i<96;i++) {
        const a=i*Math.PI/48, dx=Math.cos(a), dy=Math.sin(a);
        let run=0;
        for (let r=1;r<N;r++) {
          const x=cx+dx*r,y=cy+dy*r;
          if(x<1||y<1||x>=N-2||y>=N-2) break;
          if(alpha(x,y)>=96) {
            if(++run===3){hits.push({dx,dy,r:r-2,i});break;}
          } else run=0;
        }
      }
      return hits;
    }
    let cx=(N-1)/2,cy=cx;
    if(alpha(cx,cy)>48) return null;
    const first=rays(cx,cy), byIndex=new Map(first.map(h=>[h.i,h]));
    if(first.length<80) return null;
    const ox=[],oy=[];
    for(const h of first) {
      if(h.i>=48) continue;
      const opposite=byIndex.get(h.i+48);
      if(!opposite) continue;
      const shift=(h.r-opposite.r)/2;
      if(Math.abs(h.dx)>.7)ox.push(shift/h.dx);
      if(Math.abs(h.dy)>.7)oy.push(shift/h.dy);
    }
    if(ox.length && oy.length) {
      cx+=Math.max(-N*.10,Math.min(N*.10,quantile(ox,.5)));
      cy+=Math.max(-N*.10,Math.min(N*.10,quantile(oy,.5)));
    }
    if(alpha(cx,cy)>48)return null;
    const fitted=rays(cx,cy);
    if(fitted.length<80)return null;
    // Normalize the actual artwork to a mathematical annulus, not an oval.
    // Every angle has the same inner and outer radius. The source artwork
    // supplies the texture; its original irregular outline does not.
    const edges=new Map(fitted.map(h=>[h.i,h.r]));
    const canvas=document.createElement("canvas");
    canvas.width=canvas.height=N;
    const ctx=canvas.getContext("2d"), out=ctx.createImageData(N,N);
    const center=(N-1)/2, inner=N*.36, outer=N*.46;
    for(let y=0;y<N;y++)for(let x=0;x<N;x++){
      const dx=x-center,dy=y-center,r=Math.hypot(dx,dy);
      if(r<inner-1||r>outer+1)continue;
      const a=Math.atan2(dy,dx), idx=((a*48/Math.PI)%96+96)%96;
      const i=Math.round(idx)%96, edge=edges.get(i)??quantile(fitted.map(h=>h.r),.5);
      const ux=Math.cos(a),uy=Math.sin(a);
      let last=edge;
      for(let k=edge;k<N*.72;k++){
        const sx=cx+ux*k,sy=cy+uy*k;
        if(sx<1||sy<1||sx>=N-2||sy>=N-2)break;
        if(alpha(sx,sy)>128)last=k;
      }
      const t=Math.max(0,Math.min(1,(r-inner)/(outer-inner)));
      let sr=edge+(last-edge)*t;
      let sx=Math.round(cx+ux*sr),sy=Math.round(cy+uy*sr);
      if(alpha(sx,sy)<128){
        for(let k=edge;k<=last;k++){const xx=Math.round(cx+ux*k),yy=Math.round(cy+uy*k);if(alpha(xx,yy)>=128){sx=xx;sy=yy;break;}}
      }
      const src=(sy*N+sx)*4,dst=(y*N+x)*4;
      out.data[dst]=pixels[src];out.data[dst+1]=pixels[src+1];out.data[dst+2]=pixels[src+2];
      out.data[dst+3]=Math.round(255*Math.max(0,Math.min(1,r-inner+0.5,outer-r+0.5)));
    }
    ctx.putImageData(out,0,0);
    const size=N/(2*(inner+2))*100;
    return {size,left:(100-size)/2,top:(100-size)/2,art:canvas.toDataURL("image/png")};
  }
  function fit(url) {
    if(!cache.has(url))cache.set(url,new Promise(resolve=>{
      const img=new Image();
      img.onload=()=>{
        try {
          if(Math.abs(img.naturalWidth-img.naturalHeight)>1){resolve(null);return;}
          const canvas=document.createElement("canvas");
          canvas.width=canvas.height=N;
          const ctx=canvas.getContext("2d",{willReadFrequently:true});
          ctx.drawImage(img,0,0,N,N);
          resolve(measure(ctx.getImageData(0,0,N,N).data));
        }catch(e){resolve(null);}
      };
      img.onerror=()=>resolve(null);
      img.src=url;
    }));
    return cache.get(url);
  }
  function sync(portrait) {
    if(!portrait.isConnected)return;
    const raw=getComputedStyle(portrait).getPropertyValue("--frame-art").trim();
    const match=/^url\(["']?(.*?)["']?\)$/.exec(raw);
    const url=match?new URL(match[1],document.baseURI):null;
    const key=url&&url.origin===location.origin?url.href:"";
    if(pending.get(portrait)===key)return;
    pending.set(portrait,key);
    portrait.removeAttribute("data-wired-frame-fit");
    if(!key)return;
    fit(key).then(result=>{
      if(!result||!portrait.isConnected||pending.get(portrait)!==key)return;
      for(const name of ["width","height"])portrait.style.removeProperty("--wired-fit-"+name);
      for(const name of ["size","left","top"])
        portrait.style.setProperty("--wired-fit-"+name,result[name].toFixed(3)+"%");
      portrait.style.setProperty("--wired-fit-art",`url("${result.art}")`);
      portrait.setAttribute("data-wired-frame-fit","");
    });
  }
  function scan(node) {
    if(node.nodeType!==1)return;
    if(node.matches(".profile-portrait"))sync(node);
    node.querySelectorAll(".profile-portrait").forEach(sync);
  }
  function start(){
    scan(document.body);
    new MutationObserver(records=>{
      for(const r of records) {
        if(r.type==="attributes"){if(r.target.matches(".profile-portrait"))sync(r.target);}
        else for(const node of r.addedNodes)scan(node);
      }
    }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["class"]});
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});
  else start();
})();
