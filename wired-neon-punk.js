/* Owner-approved Neon Punk: exact preview master, fixed corners and native-scale tiled edges. */
(()=>{"use strict";
const source=new Image(),selector=".profile-chat-text.neon-punk-chat-text",tracked=new Set();
const C=23,T=20,B=21,W=60,H=48,Q=4;
let master=null;
function makeMaster(){
 const tile=document.createElement('canvas');tile.width=W*Q;tile.height=H*Q;
 const c=tile.getContext('2d');c.scale(Q,Q);
 // One continuous leather strap with fine pink piping. All joins are
 // made from the same master, not mismatched pieces of the wide original.
 function ring(inset){
  const x=5+inset,y=7+inset,r=W-5-inset,b=H-7-inset,rad=Math.max(2,12-inset);
  c.beginPath();c.moveTo(x+rad,y);c.lineTo(r-rad,y);c.quadraticCurveTo(r,y,r,y+rad);
  c.lineTo(r,b-rad);c.quadraticCurveTo(r,b,r-rad,b);c.lineTo(x+rad,b);
  c.quadraticCurveTo(x,b,x,b-rad);c.lineTo(x,y+rad);c.quadraticCurveTo(x,y,x+rad,y);c.closePath();
 }
 ring(0);c.fillStyle='#0c090d';c.fill();
 c.strokeStyle='#42152d';c.lineWidth=7.2;c.stroke();
 c.strokeStyle='#d52b79';c.lineWidth=6.0;c.stroke();
 c.strokeStyle='#151116';c.lineWidth=4.8;c.stroke();
 // Sample the original dark leather surface, without eyelets or graphics.
 const leather=document.createElement('canvas');leather.width=16;leather.height=16;
 const lc=leather.getContext('2d');lc.drawImage(source,330,57,10,16,0,0,16,16);
 c.strokeStyle=c.createPattern(leather,'repeat');c.lineWidth=3.5;c.stroke();
 ring(2.4);c.strokeStyle='#ed4b9c';c.lineWidth=.65;c.stroke();
 // Isolate one COMPLETE original safety pin using a generous rotated
 // capsule rather than an irregular polygon through its metal body.
 const pin=document.createElement('canvas');pin.width=120;pin.height=100;
 const pc=pin.getContext('2d');pc.drawImage(source,211,0,120,100,0,0,120,100);
 const pixels=pc.getImageData(0,0,120,100),d=pixels.data;
 const a=[23,17],b=[98,73],vx=b[0]-a[0],vy=b[1]-a[1],vv=vx*vx+vy*vy;
 for(let y=0;y<100;y++)for(let x=0;x<120;x++){
  const i=4*(y*120+x),t=Math.max(0,Math.min(1,((x-a[0])*vx+(y-a[1])*vy)/vv));
  const dist=Math.hypot(x-a[0]-t*vx,y-a[1]-t*vy);
  const hi=Math.max(d[i],d[i+1],d[i+2]),lo=Math.min(d[i],d[i+1],d[i+2]);
  // Keep neutral metallic pixels and antialias only outside the complete pin.
  const metal=Math.max(0,Math.min(1,(hi-37)/35))*Math.max(0,Math.min(1,(.43-(hi-lo)/Math.max(1,hi))/.2));
  d[i+3]=Math.round(d[i+3]*metal*Math.max(0,Math.min(1,(22-dist)/3)));
 }
 pc.putImageData(pixels,0,0);
 // Balanced original pins sit ON the leather, not in the message interior.
 // All four copies exist in the compact master; none can appear on growth.
 function place(x,y,mirror,flip){
  c.save();c.translate(x,y);c.scale(mirror?-1:1,flip?-1:1);
  c.drawImage(pin,-7.2,-6,14.4,12);c.restore();
 }
 place(12,9,false,false);place(W-12,9,true,false);
 place(12,H-9,false,true);place(W-12,H-9,true,true);
 return tile;
}
function paint(el){
 if(!source.complete||source.naturalWidth!==1086||source.naturalHeight!==362||!el.isConnected)return;
 if(!master)master=makeMaster();
 const w=el.clientWidth,h=el.clientHeight;
 if(w<=2*C||h<=T+B)return;
 let can=el.querySelector(':scope > .wired-neon-punk-canvas');if(!can){can=document.createElement('canvas');can.className='wired-neon-punk-canvas';can.setAttribute('aria-hidden','true');el.prepend(can);}
 const dpr=Math.min(devicePixelRatio||1,3);
 can.width=Math.ceil(w*dpr);can.height=Math.ceil(h*dpr);can.style.width=w+'px';can.style.height=h+'px';
 const ctx=can.getContext('2d');ctx.scale(can.width/w,can.height/h);
 const sx=[0,C,W-C,W],sy=[0,T,H-B,H],dx=[0,C,w-C,w],dy=[0,T,h-B,h];
 // True nine slices of one master. All four joins use the same continuous
 // rail; all original decals are confined to fixed corners.
 for(let row=0;row<3;row++)for(let col=0;col<3;col++){
  const a=sx[col],b=sy[row],sw=sx[col+1]-a,sh=sy[row+1]-b;
  const x=dx[col],y=dy[row],dw=dx[col+1]-x,dh=dy[row+1]-y;
  if(col===1&&row!==1){
   for(let p=0;p<dw;p+=sw){const n=Math.min(sw,dw-p);ctx.drawImage(master,a*Q,b*Q,n*Q,sh*Q,x+p,y,n,dh);}
  }else if(row===1&&col!==1){
   for(let p=0;p<dh;p+=sh){const n=Math.min(sh,dh-p);ctx.drawImage(master,a*Q,b*Q,sw*Q,n*Q,x,y+p,dw,n);}
  }else ctx.drawImage(master,a*Q,b*Q,sw*Q,sh*Q,x,y,dw,dh);
 }
 el.setAttribute('data-wired-neon-punk','');
}

const resize=new ResizeObserver(entries=>entries.forEach(e=>paint(e.target)));
function add(el){if(tracked.has(el))return;tracked.add(el);el.setAttribute('data-wired-neon-punk','');resize.observe(el);paint(el);}
function remove(el){resize.unobserve(el);tracked.delete(el);el.removeAttribute('data-wired-neon-punk');el.querySelector(':scope > .wired-neon-punk-canvas')?.remove();}
function scan(node){if(node.nodeType!==1)return;if(node.matches(selector))add(node);node.querySelectorAll(selector).forEach(add);}
function start(){if(source.naturalWidth!==1086||source.naturalHeight!==362)return;scan(document.body);new MutationObserver(records=>{for(const record of records){if(record.type==='attributes'){if(record.target.matches(selector))add(record.target);else if(tracked.has(record.target))remove(record.target);}else for(const node of record.addedNodes)scan(node);}for(const el of tracked)if(!el.isConnected||!el.matches(selector))remove(el);}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});window.addEventListener('resize',()=>tracked.forEach(paint),{passive:true});}
source.onload=()=>{if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();};source.src=new URL('assets/profile/neon-punk/chat-bubble.webp',document.baseURI).href;
})();