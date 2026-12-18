(() => {
  "use strict";
  const selector = ".yokai-owned-art, .pet-adopt-art.yokai-motion, .profile-yokai-card .profile-yokai-art";
  // Visual affinities only: they do not alter skills, stats or elemental combat.
  const families = {
    spirit: "nekomata bakeneko kitsune kasaobake zashikiwarashi moonfox cloudkit",
    fire: "oni akamanto makuwaurinobakemono auroraphenix glimmerdragon",
    earth: "nurikabe sasquatch bigfoot kodama mossling yanari komainu",
    lightning: "tengu yatagarasu kamaitachi",
    shadow: "onryo shinigami gashadokuro jinmenken nuppeppo nurarihyon betobetosan dodomeki kejoro keukegen jorogumo jurogumo rokurokubi futakuchionna ushioni shironeri tsutsugamushi",
    ice: "yeti yukionna mythicalyeti snowyeti yokaiyeti",
    water: "kappa emberpup nureonna amabie starwhale"
  };

  // Shared, bounded-resolution renderer: animate the actual light field, not its card.
  // One frame per visible affinity is reused across all cards. PNG/CSS remains the fallback.
  const W=360,H=320, TAU=Math.PI*2;
  // Generated artwork trial: nine genuine alpha-blended plasma frames.
  // Preserve all original companion assets and game affinities.
  const artwork=new Image();
  artwork.addEventListener("load",()=>refreshFlow());
  if(window.WIRED_FIRE_AURA_ATLAS)artwork.src=window.WIRED_FIRE_AURA_ATLAS;
  const artworkReady=()=>artwork.complete&&artwork.naturalWidth===768&&artwork.naturalHeight===513;
  function drawArtwork(ctx,elapsed,w,h,opacity=1,scale=1,cy=.5){
    const t=elapsed/.14,frame=Math.floor(t)%9,next=(frame+1)%9,mix=t-Math.floor(t);
    const dw=Math.min(w,h*256/171)*scale,dh=dw*171/256;
    ctx.save();
    ctx.imageSmoothingEnabled=true;
    ctx.imageSmoothingQuality="high";
    const draw=(i,a)=>{
      ctx.globalAlpha=opacity*a;
      ctx.drawImage(artwork,(i%3)*256,Math.floor(i/3)*171,256,171,(w-dw)/2,h*cy-dh/2,dw,dh);
    };
    draw(frame,1-mix);if(mix>0)draw(next,mix);
    ctx.restore();
  }
  const modes={
    spirit:{rgb:[148,62,255],hot:[247,213,255],seed:17,spin:1,rise:.82,speed:.88},
    fire:{rgb:[255,91,25],hot:[255,231,167],seed:29,spin:1.2,rise:1.12,speed:1.1},
    earth:{rgb:[194,147,65],hot:[255,241,187],seed:41,spin:.65,rise:.54,speed:.63},
    lightning:{rgb:[45,155,255],hot:[235,252,255],seed:53,spin:1.16,rise:.95,speed:1.27},
    shadow:{rgb:[108,52,182],hot:[216,180,255],seed:67,spin:-.85,rise:.72,speed:.67},
    ice:{rgb:[68,193,233],hot:[229,255,255],seed:79,spin:1.04,rise:.73,speed:.77},
    water:{rgb:[48,188,175],hot:[223,255,242],seed:97,spin:-1.05,rise:.54,speed:.84}
  };
  const clamp=x=>Math.max(0,Math.min(1,x));
  const rgba=(rgb,a)=>"rgba("+rgb.join(",")+","+clamp(a)+")";
  const rand=(seed)=>{let s=seed>>>0;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}};
  const active=new Map(),fields=new Map();
  const motion=window.matchMedia("(prefers-reduced-motion: reduce)");
  let raf=0,last=-Infinity,phaseOrigin=performance.now();
  function makeField(name){
    const surface=document.createElement("canvas");surface.width=W;surface.height=H;
    const ctx=surface.getContext("2d",{alpha:true});
    if(!ctx)return null;
    const mode=modes[name],random=rand(mode.seed);
    // Adjacent filaments share a curved current, with individual turbulent offsets.
    const streams=Array.from({length:8},(_,i)=>({
      theta:i*TAU/8+(random()-.5)*.65,
      twist:(.78+random()*1.9)*mode.spin,
      radius:.57+random()*.29,
      drift:(random()-.5)*.9,
      lift:.22+random()*.3,
      phase:random()*TAU,
      fibers:Array.from({length:16},()=>({offset:(random()-.5)*.26,phase:random()*TAU,width:.35+random()*1.15,energy:.35+random()*.65,shorten:random()*.24}))
    }));
    const sparks=Array.from({length:35},()=>({angle:random()*TAU,radius:.35+random()*.55,phase:random()*TAU,size:.35+random()*.85}));
    return {surface,ctx,mode,streams,sparks};
  }
  function trace(ctx,stream,fiber,t,mode){
    const pts=[],q=stream.phase,off=fiber.offset,turn=stream.twist;
    const shimmer=Math.sin(t*.8+q), drift=Math.cos(t*.43+q);
    const steps=46;
    for(let j=0;j<=steps;j++){
      const u=j/steps*(1-fiber.shorten),v=u+.028*Math.sin(t*.65+q);
      // Spiral outward, with a predominantly upward current and a turbulent
      // envelope. Never distort the whole texture to the card aspect ratio.
      const angle=stream.theta+turn*(v-.26)+.28*shimmer+.20*Math.sin(v*7+q+t*.82)+off*.62;
      const r=(.33+stream.radius*.70*v+off)*(.94+.10*Math.sin(v*5+q-t*.62));
      const ripple=.027*Math.sin(v*22+fiber.phase-t*1.4)+.016*Math.sin(v*39+q+t*.75);
      const x=Math.cos(angle)*(r+ripple)+stream.drift*.14*v+.04*Math.sin(v*12+t+q);
      const y=Math.sin(angle)*(r+ripple)*.80-stream.lift*v*mode.rise+.10*Math.sin(v*5+q);
      pts.push([W/2+x*W*.45,H*.56+y*H*.47]);
    }
    return pts;
  }
  function stroke(ctx,pts,width,color,alpha){
    const a=pts[0],b=pts[pts.length-1];
    if(Math.hypot(b[0]-a[0],b[1]-a[1])<.1)return;
    const g=ctx.createLinearGradient(a[0],a[1],b[0],b[1]);
    for(const [at,opacity] of [[0,0],[.14,.48],[.38,1],[.68,.73],[.88,.28],[1,0]])g.addColorStop(at,rgba(color,alpha*opacity));
    ctx.strokeStyle=g;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(a[0],a[1]);
    for(let j=1;j<pts.length;j++)ctx.lineTo(pts[j][0],pts[j][1]);
    ctx.stroke();
  }
  function render(field,elapsed){
    const {ctx,mode:m,streams,sparks}=field,t=elapsed*m.speed;
    ctx.clearRect(0,0,W,H);ctx.globalCompositeOperation="source-over";ctx.lineCap="round";ctx.lineJoin="round";
    // Subtle volumetric light underneath; the bright, fine currents do the work.
    const glow=ctx.createRadialGradient(W*.5,H*.56,12,W*.5,H*.53,H*.49);
    glow.addColorStop(0,rgba(m.rgb,.12));glow.addColorStop(.51,rgba(m.rgb,.085));glow.addColorStop(1,rgba(m.rgb,0));
    ctx.fillStyle=glow;ctx.fillRect(0,0,W,H);
    ctx.globalCompositeOperation="lighter";
    for(const stream of streams){
      const spine=trace(ctx,stream,{offset:0,phase:stream.phase,width:1,shorten:0},t,m);
      stroke(ctx,spine,19,m.rgb,.025);stroke(ctx,spine,9,m.rgb,.075);stroke(ctx,spine,3.6,m.rgb,.18);
      for(const f of stream.fibers){
        const p=trace(ctx,stream,f,t,m);
        const pulse=.72+.28*Math.sin(t*1.1+f.phase);
        stroke(ctx,p,f.width*3.0,m.rgb,.045*f.energy*pulse);
        stroke(ctx,p,f.width,m.hot,.30*f.energy*pulse);
      }
    }
    for(const s of sparks){
      const a=s.angle+m.spin*t*.08,r=s.radius+.025*Math.sin(t+s.phase);
      const x=W*.5+Math.cos(a)*r*W*.43,y=H*.54+Math.sin(a)*r*H*.42;
      const alpha=.23*Math.pow(.5+.5*Math.sin(t*1.4+s.phase),2);
      ctx.fillStyle=rgba(m.hot,alpha);ctx.beginPath();ctx.arc(x,y,s.size,0,TAU);ctx.fill();
    }
    ctx.globalCompositeOperation="destination-in";
    const edge=ctx.createRadialGradient(W*.5,H*.50,H*.23,W*.5,H*.50,H*.49);
    edge.addColorStop(0,"#fff");edge.addColorStop(.68,"#fff");edge.addColorStop(1,"rgba(255,255,255,0)");
    ctx.fillStyle=edge;ctx.fillRect(0,0,W,H);ctx.globalCompositeOperation="source-over";
  }
  // Read the portrait's alpha silhouette, including gaps between tails and legs.
  // Cache contours per displayed source/size; never change the underlying portrait.
  function buildContour(img,w,h){
    const c=document.createElement("canvas");c.width=w;c.height=h;
    const ctx=c.getContext("2d",{willReadFrequently:true});if(!ctx)return [];
    const scale=Math.min((w*.86)/img.naturalWidth,(h*.86)/img.naturalHeight);
    const iw=img.naturalWidth*scale,ih=img.naturalHeight*scale;
    ctx.drawImage(img,(w-iw)/2,(h-ih)/2,iw,ih);
    const data=ctx.getImageData(0,0,w,h).data;
    const solid=(x,y)=>x>=0&&y>=0&&x<w&&y<h&&data[(y*w+x)*4+3]>110;
    let count=0;
    const edges=new Map(),stride=w+1;
    const add=(x,y,xx,yy)=>{
      const a=y*stride+x,b=yy*stride+xx;
      if(!edges.has(a))edges.set(a,[]);
      edges.get(a).push(b);
    };
    for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++)if(solid(x,y)){
      count++;
      if(!solid(x,y-1))add(x,y,x+1,y);
      if(!solid(x+1,y))add(x+1,y,x+1,y+1);
      if(!solid(x,y+1))add(x+1,y+1,x,y+1);
      if(!solid(x-1,y))add(x,y+1,x,y);
    }
    // Skip nontransparent rectangular images and tiny fragments.
    if(count>w*h*.86*.86*.96)return [];
    const loops=[];
    while(edges.size){
      const start=edges.keys().next().value;let at=start;const loop=[];
      for(let i=0;i<w*h*4;i++){
        loop.push([at%stride,Math.floor(at/stride)]);
        const next=edges.get(at);if(!next?.length)break;
        const to=next.pop();if(!next.length)edges.delete(at);
        at=to;if(at===start)break;
      }
      // Ignore isolated animated particles. Smooth pixel stair steps without
      // erasing the character's distinct limbs and tail contours.
      if(at===start&&loop.length>=28){
        const n=loop.length;
        loops.push(loop.map((p,i)=>{
          let x=0,y=0;for(let k=-3;k<=3;k++){const a=loop[(i+k+n)%n];x+=a[0];y+=a[1]}
          return [x/7,y/7];
        }));
      }else if(edges.has(at)&&!edges.get(at).length)edges.delete(at);
    }
    return loops.sort((a,b)=>b.length-a.length).slice(0,12);
  }
  function frontLayer(el,entry,t,mode){
    const img=el.querySelector(":scope > .yokai-portrait-image"),c=entry.front;
    if(!img?.complete||!img.naturalWidth||!img.naturalHeight){c.style.visibility="hidden";return}
    const ir=img.getBoundingClientRect(),ar=el.getBoundingClientRect();
    if(!ir.width||!ir.height||!ar.width||!ar.height){c.style.visibility="hidden";return}
    // Canvas is aligned to the displayed image, not to the full card background.
    const pad=1/.86,w=192,h=Math.max(48,Math.min(384,Math.round(w*ir.height/ir.width)));
    const sx=el.offsetWidth/ar.width||1,sy=el.offsetHeight/ar.height||1;
    Object.assign(c.style,{left:((ir.left-ar.left-ir.width*(pad-1)/2)*sx)+"px",top:((ir.top-ar.top-ir.height*(pad-1)/2)*sy)+"px",width:ir.width*pad*sx+"px",height:ir.height*pad*sy+"px"});
    if(el.dataset.wiredArtTrial==="fire"){
      if(!artworkReady()){c.style.visibility="hidden";return}
      if(c.width!==w||c.height!==h){c.width=w;c.height=h;entry.maskKey=null}
      const ctx=entry.frontCtx;ctx.clearRect(0,0,w,h);
      const stage=Number(el.dataset.wiredAuraStage)||1;
      drawArtwork(ctx,t,w,h,.12+stage*.045,1.05,.65);
      // Fade the central area so the portrait remains dominant; use actual
      // artwork at the edges rather than painting lines over the fur.
      ctx.save();ctx.globalCompositeOperation="destination-out";
      const center=ctx.createRadialGradient(w*.52,h*.48,0,w*.52,h*.48,Math.min(w,h)*.48);
      center.addColorStop(0,"rgba(0,0,0,1)");center.addColorStop(.53,"rgba(0,0,0,.9)");center.addColorStop(1,"rgba(0,0,0,0)");
      ctx.fillStyle=center;ctx.fillRect(0,0,w,h);ctx.restore();
      c.style.visibility="visible";el.dataset.wiredContour="artwork";
      return;
    }
    const key=(img.currentSrc||img.src)+"|"+w+"x"+h;
    if(entry.maskKey!==key){
      entry.maskKey=key;c.width=w;c.height=h;
      try{entry.loops=buildContour(img,w,h)}catch(_){entry.loops=[]}
    }
    const ctx=entry.frontCtx;ctx.clearRect(0,0,w,h);
    if(!entry.loops?.length){c.style.visibility="hidden";el.dataset.wiredContour="unavailable";return}
    c.style.visibility="visible";el.dataset.wiredContour="active";
    const stage=Number(el.dataset.wiredAuraStage)||1, time=t*mode.speed;
    ctx.lineCap="round";ctx.lineJoin="round";
    ctx.globalCompositeOperation="lighter";
    for(let k=0;k<entry.loops.length;k++){
      const loop=entry.loops[k],n=loop.length;
      const pieces=Math.max(1,Math.min(10,Math.round(n/85*(.8+stage*.17))));
      for(let i=0;i<pieces;i++){
        const phase=(i+1)*2.399+k*1.41+mode.seed;
        const start=Math.floor((i/pieces*n+time*(4+stage)*mode.spin+Math.sin(time*.48+phase)*9)%n+n)%n;
        const length=Math.min(Math.floor(n*.29),Math.round(28+stage*6+10*Math.sin(phase)));
        const pts=[];
        for(let j=0;j<=length;j+=2){
          const p=loop[(start+j)%n],a=loop[(start+j+n-3)%n],b=loop[(start+j+3)%n];
          const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy)||1,u=j/length;
          // Offset along the normal, crossing the edge organically instead of
          // painting a solid outline. Flame tongues curl away from the body.
          const offset=1.3+5.3*Math.sin(u*TAU+phase-time*.9)+2.5*Math.sin(u*TAU*2+phase+time*.6);
          pts.push([p[0]+dy/d*offset,p[1]-dx/d*offset]);
        }
        const pulse=(.66+.34*Math.sin(time*1.3+phase))*(.58+stage*.105);
        stroke(ctx,pts,8,mode.rgb,.065*pulse);
        stroke(ctx,pts,3.5,mode.rgb,.35*pulse);
        stroke(ctx,pts,1.35,mode.hot,.86*pulse);
      }
    }
    ctx.globalCompositeOperation="source-over";
  }
  function paint(el,entry,elapsed,rendered){
    const name=el.dataset.wiredAura;
    if(!modes[name])return;
    if(el.dataset.wiredArtTrial==="fire"){
      if(!artworkReady()){delete el.dataset.wiredArtReady;return}
      entry.ctx.clearRect(0,0,W,H);
      const stage=Number(el.dataset.wiredAuraStage)||1;
      drawArtwork(entry.ctx,elapsed,W,H,.57+stage*.105,1.08,.52);
      frontLayer(el,entry,elapsed,modes.fire);
      el.dataset.wiredFlow="active";
      el.dataset.wiredArtReady="true";
      return;
    }
    delete el.dataset.wiredArtReady;
    let field=fields.get(name);
    if(!field){field=makeField(name);if(!field)return;fields.set(name,field)}
    if(!rendered.has(name)){render(field,elapsed);rendered.add(name)}
    entry.ctx.clearRect(0,0,W,H);
    entry.ctx.globalAlpha=.62;
    entry.ctx.drawImage(field.surface,0,0);
    entry.ctx.globalAlpha=1;
    frontLayer(el,entry,elapsed,modes[name]);
    el.dataset.wiredFlow="active";
  }
  function attachFlow(el){
    if(active.has(el))return;
    const canvas=document.createElement("canvas");
    canvas.width=W;canvas.height=H;canvas.className="wired-aura-fluid";
    canvas.setAttribute("aria-hidden","true");
    canvas.style.objectFit="contain";
    canvas.style.objectPosition="center";
    const ctx=canvas.getContext("2d",{alpha:true});
    if(!ctx)return;
    const front=document.createElement("canvas");front.className="wired-aura-contour";front.setAttribute("aria-hidden","true");
    Object.assign(front.style,{position:"absolute",pointerEvents:"none",zIndex:"2",visibility:"hidden",display:"block"});
    const frontCtx=front.getContext("2d",{alpha:true});if(!frontCtx)return;
    el.prepend(canvas);el.append(front);active.set(el,{canvas,ctx,front,frontCtx,maskKey:null,loops:[]});
  }
  function drawFrame(now,all=false){
    const elapsed=motion.matches?0:(now-phaseOrigin)/1000;
    const rendered=new Set();
    for(const [el,entry] of active){
      if(!el.isConnected){active.delete(el);continue}
      const rect=el.getBoundingClientRect();
      if(all||(rect.width&&rect.height&&rect.bottom>=-150&&rect.top<=window.innerHeight+150)){
        const image=el.querySelector(":scope > .yokai-portrait-image");
        const ir=image?.getBoundingClientRect();
        const key=[el.dataset.wiredAura,el.dataset.wiredAuraStage,el.dataset.wiredArtTrial,artworkReady(),image?.currentSrc,image?.complete,image?.naturalWidth,ir?.width,ir?.height,rect.width,rect.height].join("|");
        // A static frame must stay untouched after the motion preference settles.
        // Repaint only for real content/layout changes, not duplicate observer scans.
        if(motion.matches&&entry.staticKey===key)continue;
        paint(el,entry,elapsed,rendered);
        entry.staticKey=motion.matches?key:null;
        el.dataset.wiredMotion=motion.matches?"still":"animated";
      }
    }
  }
  function tick(now){
    raf=0;
    if(document.hidden||motion.matches||!active.size)return;
    if(now-last>=83){last=now;drawFrame(now)}
    raf=requestAnimationFrame(tick);
  }
  function wake(){if(!raf&&!motion.matches&&!document.hidden&&active.size)raf=requestAnimationFrame(tick)}
  function refreshFlow(){
    for(const [el] of active)if(!el.isConnected)active.delete(el);
    drawFrame(performance.now(),true);wake();
  }
  motion.addEventListener("change",()=>{if(raf){cancelAnimationFrame(raf);raf=0}for(const entry of active.values())entry.staticKey=null;refreshFlow()});
  document.addEventListener("visibilitychange",()=>{if(document.hidden&&raf){cancelAnimationFrame(raf);raf=0}else wake()});

  const affinities = new Map();
  for (const [effect, keys] of Object.entries(families)) for (const key of keys.split(" ")) affinities.set(key, effect);
  const normalize = value => value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]/g,"");
  function decorate(art) {
    const profile = art.closest(".profile-yokai-card");
    const owned = art.closest("[data-owned-yokai]");
    const source = profile || art;
    const species = [...source.classList].filter(c => c.startsWith("yokai-")).map(c => normalize(c.slice(6))).find(c => affinities.has(c));
    const levelText = owned?.querySelector(".pet-level")?.textContent || profile?.querySelector(".profile-yokai-info p")?.textContent || "";
    const level = Number(levelText.match(/(?:LVL|Level)\s+(\d+)/i)?.[1] || 1);
    art.dataset.wiredAura = affinities.get(species) || "spirit";
    art.dataset.wiredAuraStage = String(level >= 90 ? 4 : level >= 45 ? 3 : level >= 15 ? 2 : 1);
    // Test the orange-gold artwork on fire companions and awakened Nekomata.
    // Do not recolor the other families until the artwork trial is approved.
    if(art.dataset.wiredAura==="fire"||(species==="nekomata"&&level>=45))art.dataset.wiredArtTrial="fire";
    else delete art.dataset.wiredArtTrial;
    attachFlow(art);
  }
  let scheduled = false;
  const scan = () => { scheduled = false; document.querySelectorAll(selector).forEach(decorate); refreshFlow(); };
  function schedule() {
    if (!scheduled) { scheduled = true; requestAnimationFrame(scan); }
  }
  function start() {
    scan();
    document.body.addEventListener('load',e=>{if(e.target?.matches?.('.yokai-portrait-image'))schedule()},true);
    window.addEventListener('resize',schedule,{passive:true});
    new MutationObserver(records => {
      if (records.some(r => {
        const target = r.target.nodeType === 1 ? r.target : r.target.parentElement;
        return target?.closest(".pet-level, .profile-yokai-info") ||
          [...r.addedNodes].some(n => n.nodeType === 1 && (n.matches(selector) || n.querySelector(selector)));
      })) schedule();
    }).observe(document.body, {childList:true, characterData:true, subtree:true});
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded",start,{once:true}); else start();
})();
