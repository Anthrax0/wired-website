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
  const W=320,H=280,TAU=Math.PI*2;
  const modes={
    spirit:{rgb:[151,75,255],hot:[230,204,255],duration:9,spread:1,bend:1.1,rise:1.0,kind:"spectral"},
    fire:{rgb:[255,82,20],hot:[255,222,135],duration:6,spread:1.02,bend:.65,rise:1.18,kind:"flame"},
    earth:{rgb:[143,155,172],hot:[216,225,235],duration:12,spread:1.06,bend:.48,rise:.55,kind:"dust"},
    lightning:{rgb:[44,139,255],hot:[215,245,255],duration:5,spread:.85,bend:.72,rise:1,kind:"electric"},
    shadow:{rgb:[84,44,135],hot:[155,115,204],duration:13,spread:1.06,bend:1.4,rise:.82,kind:"shadow"},
    ice:{rgb:[86,187,235],hot:[221,250,255],duration:11,spread:1.1,bend:.65,rise:.65,kind:"frost"},
    water:{rgb:[22,158,174],hot:[168,246,239],duration:10,spread:1.12,bend:1.5,rise:.72,kind:"current"}
  };
  const active=new Map(),fields=new Map(),motion=matchMedia("(prefers-reduced-motion: reduce)");
  const origin=performance.now();
  let raf=0,last=-Infinity;
  function surface(){
    const c=document.createElement("canvas");c.width=W;c.height=H;
    const ctx=c.getContext("2d",{alpha:true});
    return ctx?{c,ctx}:null;
  }
  const N=256, SW=192, SH=168;
  const clamp=v=>Math.max(0,Math.min(1,v));
  const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)};
  // Tileable fractal density textures; no paths, strokes or drawn shapes.
  function hash(x,y,seed){let h=Math.imul(x+seed*97,374761393)+Math.imul(y,668265263);h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967295}
  function noise(x,y,f,seed){const ix=Math.floor(x),iy=Math.floor(y),u=x-ix,v=y-iy,fx=u*u*(3-2*u),fy=v*v*(3-2*v);const p=(n)=>(n%f+f)%f;const a=hash(p(ix),p(iy),seed),b=hash(p(ix+1),p(iy),seed),c=hash(p(ix),p(iy+1),seed),d=hash(p(ix+1),p(iy+1),seed);return (a+(b-a)*fx)*(1-fy)+(c+(d-c)*fx)*fy}
  function texture(seed){const t=new Float32Array(N*N);for(let y=0;y<N;y++)for(let x=0;x<N;x++){let sum=0,weight=0;for(let k=0,f=3,a=1;k<6;k++,f*=2,a*=.54){sum+=a*noise(x*f/N,y*f/N,f,seed+k*13);weight+=a}t[y*N+x]=sum/weight}return t}
  let texA,texB,texC;
  function sample(t,x,y){x*=N;y*=N;const ix=Math.floor(x),iy=Math.floor(y),u=x-ix,v=y-iy;const a=iy&255,b=(iy+1)&255,c=ix&255,d=(ix+1)&255;return (t[a*N+c]*(1-u)+t[a*N+d]*u)*(1-v)+(t[b*N+c]*(1-u)+t[b*N+d]*u)*v}
  let smokeCanvas,smokeCtx,pixels;
  function initSmoke(){
    if(smokeCtx)return true;
    try{
      smokeCanvas=document.createElement('canvas');smokeCanvas.width=SW;smokeCanvas.height=SH;
      smokeCtx=smokeCanvas.getContext('2d',{alpha:true});
      if(!smokeCtx)return false;
      pixels=smokeCtx.createImageData(SW,SH);
      texA=texture(7);texB=texture(31);texC=texture(53);
      return true;
    }catch(e){smokeCtx=null;return false}
  }
  function render(field,name,elapsed){
    const {ctx}=field,m=modes[name],phase=TAU*((elapsed/m.duration)%1),cs=Math.cos(phase),sn=Math.sin(phase);
    const data=pixels.data,seed=Object.keys(modes).indexOf(name)*.137;
    for(let j=0;j<SH;j++)for(let i=0;i<SW;i++){
      const x=(i+.5)/SW,y=(j+.5)/SH,dx=(x-.5),dy=(y-.54);
      const px=x*.83+seed+.055*cs,py=y*.85+.06*sn;
      const wx=sample(texA,px+.22,py+.31)-.5,wy=sample(texB,px-.17,py+.13)-.5;
      const u=px+wx*.72*m.bend, v=py+wy*.65;
      const eddy=sample(texC,u+.32,v+.11);
      const broad=sample(texB,u+eddy*.28,v-eddy*.34);
      const detail=sample(texA,u*2.3+wy*.7,v*2.1-wx*.6);
      const fine=sample(texC,u*4.1+wx*.4,v*3.7+wy*.4);
      const density=broad*.60+detail*.28+fine*.12;
      // Irregular envelope: soft outer space, denser on the sides and below.
      const ex=dx+wx*.16,ey=dy+wy*.12;
      const r=Math.sqrt((ex/(.48*m.spread))**2+(ey/.51)**2);
      const envelope=(1-smooth(.38,1.09,r))*(.78+.22*smooth(-.24,.18,dy));
      const fade=smooth(.025,.16,x)*smooth(.025,.16,1-x)*smooth(.025,.15,y)*smooth(.025,.15,1-y);
      const cloud=smooth(.32,.66,density);
      const fold=smooth(.48,.73,density)*(.45+.55*smooth(.3,.64,detail));
      const glow=smooth(.38,.67,density)*(.6+.4*eddy);
      const alpha=clamp(envelope*fade*(cloud*.58+fold*.54));
      const heat=clamp(glow*.94+fold*.52);
      const off=(j*SW+i)*4;
      for(let k=0;k<3;k++)data[off+k]=m.rgb[k]*(1-heat)+m.hot[k]*heat;
      data[off+3]=alpha*255;
    }
    smokeCtx.putImageData(pixels,0,0);
    ctx.clearRect(0,0,W,H);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(smokeCanvas,0,0,W,H);
  }
  const observer=typeof IntersectionObserver==="function"?new IntersectionObserver(records=>{
    for(const r of records){const entry=active.get(r.target);if(entry){entry.visible=r.isIntersecting;if(entry.visible)entry.key=null}}
    refresh();
  },{rootMargin:"100px"}):null;
  function attach(art){
    if(active.has(art)||!initSmoke())return;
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
