(()=>{"use strict";
const source=new Image(), MW=67,MH=59, K=4, L=30,R=30,T=28,B=28;
const selector='.profile-chat-text.pink-pig-chat-text',tracked=new Set();
let master, ears=[], bow;
const fixedCorners=new Map();
function surface(w,h){const c=document.createElement('canvas');c.width=w*K;c.height=h*K;const x=c.getContext('2d');x.scale(K,K);return [c,x]}
function build(){
 // All nine regions come from the same seamless master. Nested uniform
 // material bands keep the highlight, outline and thickness continuous.
 let c;[master,c]=surface(MW,MH);
 const layers=[[0,'#7b3043'],[.65,'#f785a3'],[1.35,'#ffe3ec'],[2.05,'#ffb5c9'],[3.05,'#f78ca8'],[4.25,'#d96b88'],[4.9,'#a34d64'],[5.55,'#ffd8e3']];
 for(const [i,fill] of layers){
  c.fillStyle=fill;c.beginPath();c.roundRect(6+i,6+i,55-2*i,47-2*i,Math.max(1,21-i));c.fill();
 }
 // Original fixed ear silhouettes, clipped at their natural roots.
 // The face, blush, eyes and snout are deliberately excluded.
 const makeEar=(mirror)=>{
  const [a,x]=surface(27,19);x.save();x.scale(.15,.15);x.translate(-32,-19);
  x.beginPath();x.moveTo(34,18);
  // Right-hand source contains three floating comic accents above the ear.
  // Follow the actual outer ear silhouette, excluding those accents at source
  // resolution before rasterization (coordinates are in mirrored source space).
  if(mirror){x.lineTo(150,18);x.lineTo(160,27);x.lineTo(175,39);x.lineTo(190,53);x.lineTo(200,60);x.lineTo(210,65);}
  else{x.lineTo(200,18);x.lineTo(210,58);}
  x.bezierCurveTo(204,69,197,77,189,81);
  x.bezierCurveTo(173,76,147,84,130,100);
  x.bezierCurveTo(117,112,113,129,103,143);
  x.lineTo(32,147);x.closePath();x.clip();
  if(mirror){x.translate(512,0);x.scale(-1,1);}
  x.drawImage(source,0,0);x.restore();return a;
 };
 ears=[makeEar(false),makeEar(true)];
 // Integrate the ears into the same source master as the rim, before slicing.
 c.drawImage(ears[0],1,0,27,19);
 c.save();c.translate(MW-1,0);c.scale(-1,1);c.drawImage(ears[1],0,0,27,19);c.restore();
 // Original bow, independently anchored at bottom center, never stretched.
 let x;[bow,x]=surface(17.4,9.6);
 x.save();x.scale(.15,.15);x.translate(-198,-375);
 x.beginPath();x.moveTo(201,391);x.bezierCurveTo(200,376,217,372,231,378);x.lineTo(256,391);
 x.bezierCurveTo(279,377,296,370,306,380);x.bezierCurveTo(318,389,309,405,309,411);
 x.bezierCurveTo(312,423,300,437,288,439);x.lineTo(258,423);x.lineTo(231,439);
 x.bezierCurveTo(217,437,204,427,206,417);x.lineTo(208,406);x.closePath();x.clip();
 x.drawImage(source,0,0);x.restore();
}
function paint(el){
 if(!master||!el.isConnected)return;
 const w=el.clientWidth,h=el.clientHeight,d=Math.min(devicePixelRatio||1,3),W=Math.round(w*d),H=Math.round(h*d);
 if(w<MW||h<MH)return;
 let canvas=el.querySelector(':scope > .wired-pink-pig-canvas');if(!canvas){canvas=document.createElement('canvas');canvas.className='wired-pink-pig-canvas';canvas.setAttribute('aria-hidden','true');el.prepend(canvas)}
 if(canvas.width===W&&canvas.height===H&&el.hasAttribute('data-wired-pink-pig-ready'))return;
 canvas.width=W;canvas.height=H;
 const c=canvas.getContext('2d');
 // Pixel-aligned destination cuts eliminate hairline seams at all DPRs.
 const sx=[0,L,MW-R,MW].map(v=>v*K),sy=[0,T,MH-B,MH].map(v=>v*K);
 const dx=[0,Math.round(L*d),W-Math.round(R*d),W],dy=[0,Math.round(T*d),H-Math.round(B*d),H];
 for(let j=0;j<3;j++)for(let i=0;i<3;i++){
  const sw=sx[i+1]-sx[i],sh=sy[j+1]-sy[j],dw=dx[i+1]-dx[i],dh=dy[j+1]-dy[j];
  if(dw>0&&dh>0)c.drawImage(master,sx[i],sy[j],sw,sh,dx[i],dy[j],dw,dh);
 }
 // Rasterize each complete corner once per device pixel ratio. Using isolated
 // source tiles and copying their pixels avoids browser interpolation changes
 // at slice boundaries as the destination canvas grows.
 if(!fixedCorners.has(d)){
  const result=[];
  for(const [i,j] of [[0,0],[2,0],[0,2],[2,2]]){
   const sw=sx[i+1]-sx[i],sh=sy[j+1]-sy[j];
   const tile=document.createElement('canvas');tile.width=Math.round(sw*d/K);tile.height=Math.round(sh*d/K);
   const tc=tile.getContext('2d');
   tc.drawImage(master,sx[i],sy[j],sw,sh,0,0,tile.width,tile.height);
   result.push(tc.getImageData(0,0,tile.width,tile.height));
  }
  fixedCorners.set(d,result);
 }
 const corners=fixedCorners.get(d);
 for(const [n,x,y] of [[0,0,0],[1,dx[2],0],[2,0,dy[2]],[3,dx[2],dy[2]]])c.putImageData(corners[n],x,y);
 c.scale(d,d);
 c.drawImage(bow,(w-17.4)/2,h-10.2,17.4,9.6);
 el.setAttribute('data-wired-pink-pig-ready','');
}
const ro=new ResizeObserver(es=>es.forEach(e=>paint(e.target)));
function add(el){if(tracked.has(el))return;tracked.add(el);ro.observe(el);paint(el)}
function remove(el){ro.unobserve(el);tracked.delete(el);el.removeAttribute('data-wired-pink-pig-ready');el.querySelector(':scope > .wired-pink-pig-canvas')?.remove()}
function scan(n){if(n.nodeType!==1)return;if(n.matches(selector))add(n);n.querySelectorAll(selector).forEach(add)}
function start(){scan(document.body);new MutationObserver(records=>{for(const r of records){if(r.type==='attributes'){if(r.target.matches(selector))add(r.target);else if(tracked.has(r.target))remove(r.target)}else for(const n of r.addedNodes)scan(n)}for(const el of tracked)if(!el.isConnected||!el.matches(selector))remove(el)}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});window.addEventListener('resize',()=>tracked.forEach(paint),{passive:true})}
source.onload=()=>{if(source.naturalWidth!==512||source.naturalHeight!==512)return;build();if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start()};
source.src=new URL('assets/profile/pink-pig/frame.webp',document.currentScript.src).href;
})();
