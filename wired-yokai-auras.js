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
  function paint(el,entry,elapsed,rendered){
    const name=el.dataset.wiredAura;
    if(!modes[name])return;
    let field=fields.get(name);
    if(!field){field=makeField(name);if(!field)return;fields.set(name,field)}
    if(!rendered.has(name)){render(field,elapsed);rendered.add(name)}
    entry.ctx.clearRect(0,0,W,H);
    entry.ctx.drawImage(field.surface,0,0);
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
    el.prepend(canvas);active.set(el,{canvas,ctx});
  }
  function drawFrame(now,all=false){
    const elapsed=motion.matches?0:(now-phaseOrigin)/1000;
    const rendered=new Set();
    for(const [el,entry] of active){
      if(!el.isConnected){active.delete(el);continue}
      const rect=el.getBoundingClientRect();
      if(all||(rect.width&&rect.height&&rect.bottom>=-150&&rect.top<=window.innerHeight+150))paint(el,entry,elapsed,rendered);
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
  motion.addEventListener("change",()=>{if(raf){cancelAnimationFrame(raf);raf=0}refreshFlow()});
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
    attachFlow(art);
  }
  let scheduled = false;
  const scan = () => { scheduled = false; document.querySelectorAll(selector).forEach(decorate); refreshFlow(); };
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
