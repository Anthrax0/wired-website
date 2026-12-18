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
  const W=120,H=132, N=128, TAU=Math.PI*2;
  const modes={
    spirit:{rgb:[131,56,255],hot:[252,233,255],seed:17,spin:.72,rise:.19,speed:.85},
    fire:{rgb:[255,78,22],hot:[255,245,207],seed:29,spin:1.24,rise:.32,speed:1.17},
    earth:{rgb:[174,133,63],hot:[255,239,191],seed:41,spin:.47,rise:.12,speed:.67},
    lightning:{rgb:[42,143,255],hot:[240,255,255],seed:53,spin:1.05,rise:.24,speed:1.29},
    shadow:{rgb:[104,52,177],hot:[231,204,255],seed:67,spin:-.65,rise:.16,speed:.64},
    ice:{rgb:[75,182,231],hot:[244,255,255],seed:79,spin:.87,rise:.18,speed:.76},
    water:{rgb:[34,173,181],hot:[232,255,248],seed:97,spin:-1.12,rise:.08,speed:.82}
  };
  const clamp=x=>Math.max(0,Math.min(1,x));
  const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
  const lerp=(a,b,t)=>a+(b-a)*t;
  const noise=new Float32Array(N*N);
  let seed=72917;
  for(let i=0;i<noise.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;noise[i]=seed/4294967296}
  function sample(x,y){
    const ix=Math.floor(x),iy=Math.floor(y),u=smooth(x-ix),v=smooth(y-iy);
    const a=iy&(N-1),b=(iy+1)&(N-1),c=ix&(N-1),d=(ix+1)&(N-1);
    return lerp(lerp(noise[a*N+c],noise[a*N+d],u),lerp(noise[b*N+c],noise[b*N+d],u),v);
  }
  const coords=new Float32Array(W*H*5);
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){
    const k=(j*W+i)*5,x=(i+.5-W/2)/(W/2),y=(j+.5-H/2)/(H/2);
    const r=Math.hypot(x,y),feather=smooth((1.10-r)/.31)*smooth((1-Math.abs(x))/.18)*smooth((1-Math.abs(y))/.18);
    const shoulder=Math.exp(-((Math.abs(x)-.59)**2/.10+(y+.06)**2/.51));
    const crown=Math.exp(-((x+.06)**2/.27+(y+.62)**2/.11));
    const orbit=Math.exp(-((r-.67)**2/.14));
    coords.set([x,y,feather,Math.max(shoulder,crown*.97,orbit*.77),r],k);
  }
  const active=new Map(), fields=new Map();
  const motion=window.matchMedia("(prefers-reduced-motion: reduce)");
  let raf=0,last=-Infinity,phaseOrigin=performance.now();
  function makeField(name){
    const surface=document.createElement("canvas");surface.width=W;surface.height=H;
    const ctx=surface.getContext("2d",{alpha:true});
    if(!ctx)return null;
    return {surface,ctx,pixels:ctx.createImageData(W,H),mode:modes[name]};
  }
  function render(field,elapsed){
    const m=field.mode,t=elapsed*m.speed, data=field.pixels.data;
    // Backtrace a curling current. The envelope remains fixed while the internal
    // folds flow upward or circulate around the portrait and continuously deform.
    const offset=m.seed, sinT=Math.sin(t*.62),cosT=Math.cos(t*.47);
    for(let i=0;i<W*H;i++){
      const k=i*5,p=i*4,x=coords[k],y=coords[k+1],edge=coords[k+2],focus=coords[k+3],r=coords[k+4];
      if(edge<.002){data[p+3]=0;continue}
      const angle=m.spin*(1.6*r+.32*t)+.27*Math.sin(y*4+t*.63);
      const ca=Math.cos(angle),sa=Math.sin(angle);
      let u=x*ca-y*sa,v=x*sa+y*ca+t*m.rise;
      const q=sample(u*2.9+offset,v*3.1+11+t*.09);
      const q2=sample(u*3.6+19,v*2.8+offset-t*.11);
      u+=(q-.5)*.66+.09*sinT;v+=(q2-.5)*.48+.06*cosT;
      // Directionally stretched, overlapping luminous sheets, with fine creases
      // inside the brighter body of the current, rather than detached outlines.
      const foldA=sample(u*7.2+offset,v*2.0+7);
      const foldB=sample(u*4.4-v*1.4+19,v*2.7+offset);
      const foldC=sample(u*12.8+offset,v*4.0+21);
      const density=.57*foldA+.29*foldB+.14*foldC;
      const body=smooth((density-.16)/.63);
      const sheet=smooth((.24-Math.abs(foldA-.55))/.24);
      const filament=Math.pow(clamp(1-Math.abs(foldA-.52)/.17),3);
      const hot=smooth((density+.18*foldB-.44)/.42);
      const luminous=focus*(.35*body+.36*sheet+.22*hot+.12*filament);
      const halo=.16*Math.exp(-(x*x+y*y)/.66);
      const alpha=clamp(edge*(luminous+halo)*1.31);
      const white=smooth((luminous-.34)/.50);
      data[p]=Math.round(lerp(m.rgb[0],m.hot[0],white));
      data[p+1]=Math.round(lerp(m.rgb[1],m.hot[1],white));
      data[p+2]=Math.round(lerp(m.rgb[2],m.hot[2],white));
      data[p+3]=Math.round(255*Math.pow(alpha,.83));
    }
    field.ctx.putImageData(field.pixels,0,0);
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
