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
    // Photo extends about 2% beneath the artwork, preventing a seam.
    const size=N/(2*radius*1.02)*100;
    return {size,left:50-cx/N*size,top:50-cy/N*size};
  }
  // Watermelon only: the bottom fruit projects inward and biases the
  // generic aperture-center estimator. Find a circular perimeter lying on
  // the actual opaque vine rail, including the top and both side arcs.
  function measureWatermelon(pixels) {
    const directions=Array.from({length:144},(_,i)=>[Math.cos(i*Math.PI/72),Math.sin(i*Math.PI/72)]);
    const alpha=(x,y)=>x<0||y<0||x>=N||y>=N?0:pixels[(Math.round(y)*N+Math.round(x))*4+3]||0;
    let best=null;
    function candidate(cx,cy,r) {
      const sectors=Array(12).fill(0);
      let total=0;
      for(let i=0;i<directions.length;i++){
        const [dx,dy]=directions[i];
        // Require opaque art on either side of the photo seam as well.
        const a=Math.min(...[-.75,0,.75].map(d=>alpha(cx+dx*(r+d),cy+dy*(r+d))));
        const covered=a>=180?1:a/255;
        sectors[Math.floor(i/12)]+=covered;
        total+=covered;
      }
      const score=Math.min(...sectors)*24+total-Math.hypot(cx-127.5,cy-127.5)*.12-Math.abs(r-113)*.04;
      if(!best||score>best.score)best={cx,cy,r,score,total,minSector:Math.min(...sectors)};
    }
    for(let y=119.5;y<=135.5;y+=2)for(let x=121.5;x<=133.5;x+=2)
      for(let r=104;r<=122;r+=1)candidate(x,y,r);
    const coarse=best;
    for(let y=coarse.cy-1;y<=coarse.cy+1;y+=.5)for(let x=coarse.cx-1;x<=coarse.cx+1;x+=.5)
      for(let r=coarse.r-1;r<=coarse.r+1;r+=.25)candidate(x,y,r);
    if(best.total<126||best.minSector<8)return null;
    const size=N/(2*best.r)*100;
    return {size,left:50-best.cx/N*size,top:50-best.cy/N*size};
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
          const pixels=ctx.getImageData(0,0,N,N).data;
          const watermelon=/\/assets\/profile\/watermelon\/frame\.webp$/.test(new URL(url).pathname);
          resolve(watermelon ? (measureWatermelon(pixels)||measure(pixels)) : measure(pixels));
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
