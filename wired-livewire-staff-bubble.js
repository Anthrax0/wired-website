/* Approved integrated-corner Livewire Staff renderer; exact preview drawing. */
(()=>{"use strict";
const source=new Image(),selector='.profile-chat-text.wired-staff-livewire-chat-text',tracked=new Set();
const Q=4,MW=72,MH=48,L=17,R=17,T=16,B=16,cache={};
function makeMaster(){
 const master=document.createElement('canvas');master.width=MW*Q;master.height=MH*Q;
 const c=master.getContext('2d');c.scale(Q,Q);
 const shape=(inset)=>{const x=2+inset,y=4+inset,r=MW-2-inset,b=MH-4-inset,k=Math.max(2,9-inset);c.beginPath();c.moveTo(x+k,y);c.lineTo(r-k,y);c.lineTo(r,y+k);c.lineTo(r,b-k);c.lineTo(r-k,b);c.lineTo(x+k,b);c.lineTo(x,b-k);c.lineTo(x,y+k);c.closePath();};
 // One uninterrupted chamfered steel frame. Its rail cross-section is
 // uniform at every slice boundary; only its four corners carry hardware.
 shape(0);c.fillStyle='#161619';c.fill();c.strokeStyle='#08090a';c.lineWidth=4;c.stroke();
 shape(.6);c.strokeStyle='#77777a';c.lineWidth=3.2;c.stroke();
 shape(1.5);c.strokeStyle='#a2a1a2';c.lineWidth=.8;c.stroke();
 shape(2.6);c.strokeStyle='#353436';c.lineWidth=1.2;c.stroke();
 // Neutral recessed rail: the red color belongs to the independent cables,
 // not to the chamfered metal corners.
 shape(4);c.strokeStyle='#111113';c.lineWidth=2.5;c.stroke();
 shape(4.2);c.strokeStyle='#444448';c.lineWidth=1.1;c.stroke();
 // The dark center is deliberately uniform, never an array of cropped boxes.
 shape(5.4);c.fillStyle='#18181a';c.fill();
 // The chamfered rail itself forms each corner. No separate cropped
 // corner plates, triangular inserts, masks, or outward-facing tips.
 // One small flush screw sits on the same continuous metal rail.
 c.save();shape(0);c.clip();
 for(const [x,y] of [[7,9],[MW-7,9],[7,MH-9],[MW-7,MH-9]]){
  const steel=c.createRadialGradient(x-.35,y-.35,.1,x,y,1.45);
  steel.addColorStop(0,'#d0d0d2');steel.addColorStop(.65,'#77777b');steel.addColorStop(1,'#353538');
  c.beginPath();c.arc(x,y,1.35,0,Math.PI*2);c.fillStyle=steel;c.fill();
  c.strokeStyle='#232326';c.lineWidth=.45;c.stroke();
  c.beginPath();c.moveTo(x-.55,y-.55);c.lineTo(x+.55,y+.55);
  c.moveTo(x-.55,y+.55);c.lineTo(x+.55,y-.55);
  c.strokeStyle='#424246';c.lineWidth=.4;c.stroke();
 }
 c.restore();
 cache.master=master;
 // Extract both original vent plates without the surrounding cable ends,
 // stone rectangle, or background. They are separate fixed decorations.
 const plate=(sx,sy,sw,sh)=>{const p=document.createElement('canvas');p.width=sw;p.height=sh;const g=p.getContext('2d');g.beginPath();g.moveTo(sw*.18,0);g.lineTo(sw*.82,0);g.lineTo(sw,sh*.66);g.lineTo(sw*.88,sh);g.lineTo(sw*.12,sh);g.lineTo(0,sh*.66);g.closePath();g.clip();g.drawImage(source,sx,sy,sw,sh,0,0,sw,sh);return p;};
 cache.top=plate(292,17,315,82);cache.bottom=plate(304,277,261,64);
 // A low-contrast continuous material texture from the original center.
 const tex=document.createElement('canvas');tex.width=128;tex.height=128;const tc=tex.getContext('2d');tc.drawImage(source,350,130,140,140,0,0,128,128);
 const im=tc.getImageData(0,0,128,128),d=im.data;
 for(let i=0;i<d.length;i+=4){const v=Math.round(24+(d[i]+d[i+1]+d[i+2])/3*.20);d[i]=v;d[i+1]=v;d[i+2]=v+1;d[i+3]=255;}tc.putImageData(im,0,0);cache.texture=tex;
}
function paint(el){
 if(!source.complete||source.naturalWidth!==900||source.naturalHeight!==420||!el.isConnected)return;
 if(!cache.master)makeMaster();
 const w=el.clientWidth,h=el.clientHeight,dpr=Math.min(devicePixelRatio||1,3);
 if(w<=L+R||h<=T+B)return;
 let can=el.querySelector(':scope > .wired-livewire-staff-canvas');if(!can){can=document.createElement('canvas');can.className='wired-livewire-staff-canvas';can.setAttribute('aria-hidden','true');el.prepend(can);}
 can.width=Math.ceil(w*dpr);can.height=Math.ceil(h*dpr);can.style.width=w+'px';can.style.height=h+'px';
 const ctx=can.getContext('2d');ctx.scale(can.width/w,can.height/h);
 // True nine-slice frame, from a single continuous compact master.
 const sx=[0,L,MW-R,MW],sy=[0,T,MH-B,MH],dx=[0,L,w-R,w],dy=[0,T,h-B,h];
 for(let row=0;row<3;row++)for(let col=0;col<3;col++){
  const a=sx[col],b=sy[row],sw=sx[col+1]-a,sh=sy[row+1]-b,x=dx[col],y=dy[row],dw=dx[col+1]-x,dh=dy[row+1]-y;
  ctx.drawImage(cache.master,a*Q,b*Q,sw*Q,sh*Q,x,y,dw,dh);
 }
 // Render one continuous low-contrast center over the frame interior.
 // A single softly blended texture has no cropped rectangular edge seams.
 const k=4,x=8,y=10,r=w-8,b=h-10;
 ctx.save();ctx.beginPath();ctx.moveTo(x+k,y);ctx.lineTo(r-k,y);ctx.lineTo(r,y+k);ctx.lineTo(r,b-k);ctx.lineTo(r-k,b);ctx.lineTo(x+k,b);ctx.lineTo(x,b-k);ctx.lineTo(x,y+k);ctx.closePath();ctx.clip();
 ctx.globalAlpha=.38;ctx.fillStyle=ctx.createPattern(cache.texture,'repeat');ctx.fillRect(x,y,r-x,b-y);ctx.restore();
 // Two separate, uninterrupted cables. Their curves and cross-sections
 // are drawn in CSS pixels, never stretched as an image. The colored
 // jackets never merge, cross, or change color.
 function cable(y,dir,color,highlight){
  const left=10,right=w-10,len=right-left;
  const path=()=>{ctx.beginPath();for(let x=left;x<=right;x+=.5){
   const t=(x-left)/len,fade=Math.min(1,(x-left)/7,(right-x)/7);
   const yy=y+dir*fade*(1.15*Math.sin((x-left)*Math.PI/19)+.30*Math.sin((x-left)*Math.PI/33));
   if(x===left)ctx.moveTo(x,yy);else ctx.lineTo(x,yy);
  }ctx.lineTo(right,y);};
  ctx.lineCap='round';ctx.lineJoin='round';path();ctx.strokeStyle='#060607';ctx.lineWidth=3.6;ctx.stroke();path();ctx.strokeStyle=color;ctx.lineWidth=2.6;ctx.stroke();
  ctx.save();ctx.translate(0,-.55);path();ctx.strokeStyle=highlight;ctx.lineWidth=.65;ctx.stroke();ctx.restore();
 }
 cable(4.5,1,'#242326','#77767a');cable(8.5,1,'#a91418','#f75a57');
 cable(h-4.5,-1,'#242326','#77767a');cable(h-8.5,-1,'#a91418','#f75a57');
 // Original vent hardware is anchored at the center, covers the cables
 // naturally, and keeps exactly the same proportions at all sizes.
 const plateW=23,topH=plateW*82/315,botH=plateW*64/261;
 ctx.drawImage(cache.top,(w-plateW)/2,3,plateW,topH);
 ctx.drawImage(cache.bottom,(w-plateW)/2,h-3-botH,plateW,botH);
 el.setAttribute('data-wired-livewire-staff-ready','');
}

const resize=new ResizeObserver(entries=>entries.forEach(e=>paint(e.target)));
function add(el){if(tracked.has(el))return;tracked.add(el);el.setAttribute('data-wired-livewire-staff','');resize.observe(el);paint(el);}
function remove(el){resize.unobserve(el);tracked.delete(el);el.removeAttribute('data-wired-livewire-staff');el.removeAttribute('data-wired-livewire-staff-ready');el.querySelectorAll(':scope > .wired-livewire-staff-canvas').forEach(n=>n.remove());}
function scan(node){if(node.nodeType!==1)return;if(node.matches(selector))add(node);node.querySelectorAll(selector).forEach(add);}
function start(){if(source.naturalWidth!==900||source.naturalHeight!==420)return;scan(document.body);new MutationObserver(records=>{for(const record of records){if(record.type==='attributes'){if(record.target.matches(selector))add(record.target);else if(tracked.has(record.target))remove(record.target);}else for(const node of record.addedNodes)scan(node);}for(const el of tracked)if(!el.isConnected||!el.matches(selector))remove(el);}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});window.addEventListener('resize',()=>tracked.forEach(paint),{passive:true});}
source.onload=()=>{if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();};source.src=new URL('assets/profile/wired-staff-livewire/chat-bubble.webp',document.baseURI).href;
})();
