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
    const rs=fitted.map(h=>h.r), radius=quantile(rs,.9);
    if(radius<N*.23||radius>N*.49||quantile(rs,.15)<radius*.55)return null;
    // Scale both axes identically: inward decorations are not an elliptical
    // aperture. Stretching a circular rail independently makes it visibly oval.
    // Photo extends about 2% beneath the artwork, preventing a seam.
    // Find a uniform scale where the fixed photo perimeter is covered by
    // opaque artwork. Check actual alpha on the entire circle, not just
    // the first inner edge; ornaments can skew the aperture estimate.
    let best=null;
    for(let dy=-8;dy<=8;dy+=1)for(let dx=-8;dx<=8;dx+=1){
      for(let rad=Math.max(N*.23,radius-12);rad<=Math.min(N*.49,radius+12);rad+=.5){
        let covered=0;
        for(let i=0;i<144;i++){
          const a=i*Math.PI/72,x=cx+dx+rad*Math.cos(a),y=cy+dy+rad*Math.sin(a);
          if(x>=1&&y>=1&&x<N-2&&y<N-2&&alpha(x,y)>=200)covered++;
        }
        const score=covered*100-Math.abs(rad-radius)-Math.hypot(dx,dy)*.3;
        if(!best||score>best.score)best={score,covered,rad,x:cx+dx,y:cy+dy};
      }
    }
    const size=N/(2*best.rad)*100;
    return {size,left:50-best.x/N*size,top:50-best.y/N*size};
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
      for(const [name,value] of Object.entries(result))
        portrait.style.setProperty("--wired-fit-"+name,value.toFixed(3)+"%");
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
