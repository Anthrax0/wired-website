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
  // Bounded shared canvases: one frame per visible affinity, never one
  // simulation per portrait. All motion uses closed, continuous phase cycles.
  const W=240,H=280,TAU=Math.PI*2;
  const modes={
    spirit:{rgb:[151,75,255],hot:[230,204,255],duration:9,spread:1,bend:1.1,rise:1.0,kind:"spectral"},
    fire:{rgb:[255,82,20],hot:[255,222,135],duration:6,spread:.8,bend:.65,rise:1.18,kind:"flame"},
    earth:{rgb:[143,155,172],hot:[216,225,235],duration:12,spread:1.06,bend:.48,rise:.55,kind:"dust"},
    lightning:{rgb:[44,139,255],hot:[215,245,255],duration:5,spread:.85,bend:.72,rise:1,kind:"electric"},
    shadow:{rgb:[84,44,135],hot:[155,115,204],duration:13,spread:1.06,bend:1.4,rise:.82,kind:"shadow"},
    ice:{rgb:[86,187,235],hot:[221,250,255],duration:11,spread:1.1,bend:.65,rise:.65,kind:"frost"},
    water:{rgb:[22,158,174],hot:[168,246,239],duration:10,spread:1.12,bend:1.5,rise:.72,kind:"current"}
  };
  const active=new Map(),fields=new Map(),motion=matchMedia("(prefers-reduced-motion: reduce)");
  const rgba=(rgb,a)=>"rgba("+rgb.join(",")+","+Math.max(0,Math.min(1,a))+")";
  const origin=performance.now();
  let raf=0,last=-Infinity;
  function surface(){
    const c=document.createElement("canvas");c.width=W;c.height=H;
    const ctx=c.getContext("2d",{alpha:true});
    return ctx?{c,ctx}:null;
  }
  // Interwoven, irregular luminous filaments sweep around the portrait.
  // Each strand has a different arc, pitch and thickness; no solid ribbons.
  function filament(ctx,m,i,phase){
    const q=i*2.399963, side=i%2?1:-1;
    const angle=q+.16*Math.sin(phase+q);
    const sweep=side*(1.2+1.8*(.5+.5*Math.sin(q*2.7)));
    const reach=.64+.33*(.5+.5*Math.cos(q*3.1));
    const points=[];
    for(let j=0;j<=48;j++){
      const u=j/48, t=angle+sweep*u;
      const pulse=.88+.12*Math.sin(phase+q+u*4);
      const r=(.32+.53*Math.sin(Math.PI*u*.86))*reach*pulse;
      const curl=Math.sin(7*u+q+phase)*.09+Math.sin(17*u-q+phase)*.026;
      const x=W*(.5+Math.cos(t)*r*.53*m.spread+curl*m.bend);
      const y=H*(.52+Math.sin(t)*r*.49-(u-.5)*.16*m.rise+Math.cos(11*u+q-phase)*.027);
      points.push([x,y]);
    }
    const brightness=.65+.35*Math.sin(phase+q);
    const width=.45+1.6*Math.pow(.5+.5*Math.cos(q*1.7),3);
    const a=points[0],b=points[points.length-1];
    for(const [scale,alpha,color,blur] of [[7,.055,m.rgb,9],[2.6,.15,m.rgb,4],[1,.57,m.hot,1.5]]){
      const g=ctx.createLinearGradient(a[0],a[1],b[0]+.01,b[1]);
      for(const [at,v] of [[0,0],[.15,.28],[.36,.94],[.62,1],[.83,.36],[1,0]])g.addColorStop(at,rgba(color,alpha*v*brightness));
      ctx.save();ctx.strokeStyle=g;ctx.lineWidth=width*scale;
      ctx.lineCap="round";ctx.lineJoin="round";ctx.shadowColor=rgba(m.rgb,alpha);ctx.shadowBlur=blur;
      ctx.beginPath();points.forEach((p,j)=>j?ctx.lineTo(...p):ctx.moveTo(...p));ctx.stroke();ctx.restore();
    }
  }
  function electric(ctx,m,phase,side){
    // Fine, irregular branches are exclusive to lightning. Continuous
    // movement and modest brightness, rather than a strobe or icon.
    for(let k=0;k<3;k++){
      const pts=[];
      for(let j=0;j<=10;j++){
        const u=j/10;
        pts.push([W*(.5+side*(.18+.06*Math.sin(u*3+k)))+Math.sin(j*2.37+k+phase)*10,
          H*(.82-.65*u)+Math.cos(j*2.1+k+phase)*4]);
      }
      const g=ctx.createLinearGradient(pts[0][0],pts[0][1],pts[10][0],pts[10][1]);
      g.addColorStop(0,rgba(m.hot,0));g.addColorStop(.35,rgba(m.hot,.53));g.addColorStop(.72,rgba(m.hot,.33));g.addColorStop(1,rgba(m.hot,0));
      ctx.save();ctx.strokeStyle=g;ctx.lineWidth=.85;ctx.shadowBlur=8;ctx.shadowColor=rgba(m.rgb,.85);ctx.lineJoin="round";
      ctx.beginPath();pts.forEach((v,j)=>j?ctx.lineTo(...v):ctx.moveTo(...v));ctx.stroke();
      const v=pts[4+k];ctx.beginPath();ctx.moveTo(...v);ctx.lineTo(v[0]+side*12,v[1]-8);ctx.lineTo(v[0]+side*19,v[1]-22);ctx.stroke();ctx.restore();
    }
  }
  function render(field,name,elapsed){
    const {ctx}=field,m=modes[name],phase=TAU*((elapsed/m.duration)%1);
    ctx.clearRect(0,0,W,H);
    ctx.globalCompositeOperation="source-over";
    // Light is anchored to the portrait's lower sides, not a flat card band.
    for(const side of [-1,1]){
      const x=W*(.5+side*.19),y=H*.67;
      const g=ctx.createRadialGradient(x,y,0,x,y,H*.32);
      g.addColorStop(0,rgba(m.rgb,.12));g.addColorStop(.5,rgba(m.rgb,.035));g.addColorStop(1,rgba(m.rgb,0));
      ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    }
    ctx.globalCompositeOperation=m.kind==="shadow"?"source-over":"lighter";
    for(const side of [-1,1]){
      if(m.kind==="electric")electric(ctx,m,phase,side);
    }
    for(let i=0;i<32;i++)filament(ctx,m,i,phase);
    if(["flame","dust","frost"].includes(m.kind)){
      for(let i=0;i<22;i++){
        const q=i*2.399,side=i%2?1:-1;
        const x=W*(.5+side*(.18+.12*Math.sin(q)))+8*Math.sin(phase+q);
        const y=H*(.26+.58*(.5+.5*Math.cos(q)))+12*Math.cos(phase+q);
        const a=.07+.18*Math.pow(.5+.5*Math.sin(phase+q),2);
        ctx.fillStyle=rgba(m.hot,a);ctx.beginPath();ctx.arc(x,y,m.kind==="dust"?1.35:.75,0,TAU);ctx.fill();
      }
    }
    // Transparent soft perimeter: blends with any equipped wallpaper.
    ctx.globalCompositeOperation="destination-in";
    // Fade every boundary independently, including the top and bottom.
    // A circular mask alone can leave a visible straight canvas edge.
    for(const [x,y] of [[W,0],[0,H]]){
      const mask=ctx.createLinearGradient(0,0,x,y);
      mask.addColorStop(0,"rgba(255,255,255,0)");
      mask.addColorStop(.045,"rgba(255,255,255,0)");
      mask.addColorStop(.19,"#fff");mask.addColorStop(.81,"#fff");
      mask.addColorStop(.955,"rgba(255,255,255,0)");
      mask.addColorStop(1,"rgba(255,255,255,0)");
      ctx.fillStyle=mask;ctx.fillRect(0,0,W,H);
    }
    ctx.globalCompositeOperation="source-over";
  }
  const observer=typeof IntersectionObserver==="function"?new IntersectionObserver(records=>{
    for(const r of records){const entry=active.get(r.target);if(entry){entry.visible=r.isIntersecting;if(entry.visible)entry.key=null}}
    refresh();
  },{rootMargin:"100px"}):null;
  function attach(art){
    if(active.has(art))return;
    const field=surface();if(!field)return;
    field.c.className="wired-aura-fluid";field.c.setAttribute("aria-hidden","true");
    art.prepend(field.c);active.set(art,{...field,visible:true,key:null});observer?.observe(art);
  }
  function paint(now){
    const elapsed=motion.matches?0:(now-origin)/1000,rendered=new Set();
    for(const [art,entry] of active){
      if(!art.isConnected){observer?.unobserve(art);active.delete(art);continue}
      if(!entry.visible)continue;
      const name=art.dataset.wiredAura,key=name+"|"+art.dataset.wiredAuraStage;
      if(!modes[name]||(motion.matches&&entry.key===key))continue;
      let field=fields.get(name);
      if(!field){field=surface();if(!field)continue;fields.set(name,field)}
      if(!rendered.has(name)){render(field,name,elapsed);rendered.add(name)}
      entry.ctx.clearRect(0,0,W,H);entry.ctx.drawImage(field.c,0,0);
      art.dataset.wiredFlow="active";art.dataset.wiredMotion=motion.matches?"still":"animated";
      entry.key=key;
    }
  }
  const hasVisible=()=>Array.from(active.values()).some(e=>e.visible);
  let reduced=motion.matches;
  function syncMotion(){
    if(reduced===motion.matches)return;
    reduced=motion.matches;
    for(const e of active.values())e.key=null;
    last=-Infinity;
  }
  function tick(now){
    raf=0;if(document.hidden||!hasVisible())return;
    syncMotion();
    // Paint the deterministic still frame even when the media-query change
    // notification arrives after this animation frame.
    if(reduced){paint(now);return}
    if(now-last>=1000/30){last=now;paint(now)}
    if(hasVisible())raf=requestAnimationFrame(tick);
  }
  function refresh(){
    if(raf){cancelAnimationFrame(raf);raf=0}
    syncMotion();
    if(document.hidden)return;
    paint(performance.now());
    if(!reduced&&hasVisible())raf=requestAnimationFrame(tick);
  }
  if(typeof motion.addEventListener==="function")motion.addEventListener("change",refresh);
  else if(typeof motion.addListener==="function")motion.addListener(refresh);
  document.addEventListener("visibilitychange",refresh);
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
    // Awakened Nekomata portraits use orange fire; retain the existing
    // visual affinities for all other species.
    art.dataset.wiredAura = species === "nekomata" && level >= 45 ? "fire" : (affinities.get(species) || "spirit");
    art.dataset.wiredAuraStage = String(level >= 90 ? 4 : level >= 45 ? 3 : level >= 15 ? 2 : 1);
    attach(art);
  }
  let scheduled = false;
  const scan = () => { scheduled = false; document.querySelectorAll(selector).forEach(decorate); refresh(); };
  function schedule() {
    if (!scheduled) { scheduled = true; requestAnimationFrame(scan); }
  }
  function start() {
    scan();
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
