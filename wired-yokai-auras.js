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
  function ribbon(ctx,m,side,i,phase){
    const q=i*2.399+side*.63;
    const p=phase+q;
    const baseX=W*(.50+side*(.12+i*.018));
    const baseY=H*(.87-i*.04);
    const length=H*(.52+i*.037)*m.rise;
    const points=[];
    const breadth=(m.kind==="flame"?15:m.kind==="dust"?25:20)*m.spread*(1+i*.12);
    for(let j=0;j<=28;j++){
      const u=j/28;
      const curve=Math.sin(u*Math.PI*1.45+p)*Math.sin(Math.PI*u);
      const x=baseX+side*(W*.17*Math.sin(u*Math.PI*.79)*m.spread)+curve*W*.12*m.bend
        +Math.sin(u*9-p*2)*W*.014;
      const y=baseY-length*u+Math.sin(u*5+p)*H*.028*Math.sin(Math.PI*u);
      const width=breadth*Math.pow(Math.sin(Math.PI*u),.84)*(1+.23*Math.sin(u*9+p));
      points.push({x,y,width});
    }
    // Feathered closed sheets, with translucent outer energy and a luminous
    // asymmetric core. No hard outlines, symbols, or opaque cartoon flames.
    const a=points[0],b=points[points.length-1];
    const pulse=.82+.18*Math.sin(p);
    for(const [scale,alpha,color,blur] of [[1.45,.14,m.rgb,10],[.85,.25,m.rgb,5],[.33,m.kind==="shadow"?.16:.34,m.hot,2]]){
      const g=ctx.createLinearGradient(a.x,a.y,b.x,b.y);
      for(const [at,v] of [[0,0],[.19,.72],[.43,1],[.72,.47],[1,0]])g.addColorStop(at,rgba(color,alpha*v*pulse));
      ctx.save();
      // A soft shadow with the same color feathers the edge without relying on
      // Canvas filter support (not consistent on older iOS WebKit).
      ctx.shadowColor=rgba(color,alpha*.8);ctx.shadowBlur=blur;
      ctx.fillStyle=g;ctx.beginPath();
      points.forEach((v,j)=>{const x=v.x-v.width*scale;if(j===0)ctx.moveTo(x,v.y);else ctx.lineTo(x,v.y)});
      for(let j=points.length-1;j>=0;j--){const v=points[j];ctx.lineTo(v.x+v.width*scale*.75,v.y)}
      ctx.closePath();ctx.fill();ctx.restore();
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
      g.addColorStop(0,rgba(m.rgb,.18));g.addColorStop(.5,rgba(m.rgb,.08));g.addColorStop(1,rgba(m.rgb,0));
      ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    }
    ctx.globalCompositeOperation=m.kind==="shadow"?"source-over":"lighter";
    for(const side of [-1,1]){
      for(let i=0;i<4;i++)ribbon(ctx,m,side,i,phase);
      if(m.kind==="electric")electric(ctx,m,phase,side);
    }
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
    const mask=ctx.createRadialGradient(W*.5,H*.51,H*.21,W*.5,H*.51,H*.53);
    mask.addColorStop(0,"#fff");mask.addColorStop(.56,"#fff");mask.addColorStop(1,"rgba(255,255,255,0)");
    ctx.fillStyle=mask;ctx.fillRect(0,0,W,H);ctx.globalCompositeOperation="source-over";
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
