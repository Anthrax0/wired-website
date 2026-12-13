(()=>{"use strict";
const MW=68,MH=48,K=4,L=28,R=23,T=22,B=24;
const selector='.profile-chat-text.green-iguana-chat-text',tracked=new Set(),cache=new Map();
let master;
function surface(w,h){const c=document.createElement('canvas');c.width=w*K;c.height=h*K;const x=c.getContext('2d',{willReadFrequently:true});x.scale(K,K);return [c,x]}
function build(){
 let c;[master,c]=surface(MW,MH);
 function shape(draw,fill,stroke='#36521b',width=.9){
  c.beginPath();draw(c);c.closePath();c.fillStyle=fill;c.fill();
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.lineJoin='round';c.lineCap='round';c.stroke()}
 }
 // Fixed curled tail, attached to the lower right of the body.
 shape(p=>{p.moveTo(49,30);p.bezierCurveTo(57,31,61,35,64,33);p.bezierCurveTo(66,30,63,27,61,25);p.bezierCurveTo(67,26,68,32,66,36);p.bezierCurveTo(63,42,55,39,50,36);},'#7eaa3c');
 // Body is a single nine-region master. Only its plain straight material expands.
 for(const [i,color] of [[0,'#36521b'],[1,'#719b33'],[2.1,'#d0e88b'],[3.1,'#a9cd61']]){
  c.fillStyle=color;c.beginPath();c.roundRect(9+i,7+i,51-2*i,32-2*i,Math.max(1,11-i));c.fill()
 }
 // Three little dorsal spines stay in the fixed head corner.
 shape(p=>{p.moveTo(14,9);p.lineTo(15,2);p.lineTo(19,8);p.lineTo(21,1);p.lineTo(24,8);p.lineTo(27,4);p.lineTo(27,11);},'#d7a449','#52631e',.8);
 // Broad, blunt iguana snout and rounded cheek.
 shape(p=>{p.moveTo(5,7);p.quadraticCurveTo(12,3,19,6);p.bezierCurveTo(25,7,27,11,25,16);p.quadraticCurveTo(22,20,16,19);p.lineTo(11,17);p.lineTo(4,17);p.quadraticCurveTo(1,16,1.5,12);p.quadraticCurveTo(2,9,5,7);},'#91bd43');
 // Small dewlap, jaw, gold eye and round cheek scale identify an iguana.
 shape(p=>{p.moveTo(12,17);p.lineTo(17,21);p.lineTo(21,16);},'#b7cc5b','#56742a',.7);
 c.fillStyle='#557b2b';c.beginPath();c.arc(19,14.6,2.1,0,Math.PI*2);c.fill();
 c.fillStyle='#c7dc78';c.beginPath();c.arc(18.8,14.4,1.4,0,Math.PI*2);c.fill();
 c.fillStyle='#273a18';c.beginPath();c.ellipse(13.2,10,3.5,3,0,0,Math.PI*2);c.fill();
 c.fillStyle='#ffc951';c.beginPath();c.ellipse(13.2,10,2.6,2.1,0,0,Math.PI*2);c.fill();
 c.fillStyle='#233219';c.beginPath();c.ellipse(12.7,10,1,1.8,0,0,Math.PI*2);c.fill();
 c.fillStyle='#fff6c8';c.beginPath();c.arc(12.4,9.2,.55,0,Math.PI*2);c.fill();
 c.strokeStyle='#3a5821';c.lineWidth=.8;c.beginPath();c.moveTo(3,14.5);c.quadraticCurveTo(7,15.5,11,14.5);c.stroke();
 c.fillStyle='#3d5825';c.beginPath();c.arc(5.2,10.8,.65,0,Math.PI*2);c.fill();
 // Side-view iguana anatomy: small bent forelegs, broader folded hind thighs,
 // narrow ankles and long, forward-pointing digits. All four are below the belly.
 // Entire silhouettes fit inside the fixed lower-left or lower-right slice.
 function leg(x,far,hind){
  const green=far?'#71963b':'#91bd43',shade=far?'#58782b':'#729d37';
  c.save();c.translate(x,0);
  if(hind){
   shape(p=>{p.moveTo(1,33.5);p.bezierCurveTo(4.2,33,5.1,35.8,3.5,38.2);
    p.lineTo(.2,40.4);p.lineTo(1.6,42.4);p.lineTo(.7,44.1);
    p.lineTo(-2.1,44.2);p.lineTo(-2.7,42.3);p.lineTo(-2.1,39.7);
    p.quadraticCurveTo(-4,37.4,-2.1,35.4);p.quadraticCurveTo(-.7,34,1,33.5);},green,'#36521b',.6);
   c.strokeStyle=shade;c.lineWidth=.8;c.beginPath();c.moveTo(2.1,35.2);c.quadraticCurveTo(1.9,37.8,-.9,38.8);c.stroke();
  }else{
   shape(p=>{p.moveTo(-.1,34.2);p.quadraticCurveTo(2.5,33.8,2.6,36.4);
    p.lineTo(3.1,39);p.quadraticCurveTo(3.1,40,1.9,40.9);
    p.lineTo(-.3,42.9);p.lineTo(-.2,44.2);p.lineTo(-2.8,44.4);
    p.lineTo(-2.8,42.2);p.lineTo(.1,39.4);p.lineTo(-1.5,36.6);
    p.quadraticCurveTo(-2.1,35.1,-.1,34.2);},green,'#36521b',.6);
  }
  // Fine, tapered reptile toes and restrained ivory claw tips. All point left.
  const toes=[[-2,42.8,-5.2,42.2],[-2,43.5,-6.5,43.5],[-2,44.2,-5.8,44.9]];
  c.lineCap='round';c.lineJoin='round';
  for(const [sx,sy,ex,ey] of toes){
   c.strokeStyle='#36521b';c.lineWidth=1.35;c.beginPath();c.moveTo(sx,sy);c.quadraticCurveTo(ex+1.2,ey-.3,ex,ey);c.stroke();
   c.strokeStyle=green;c.lineWidth=.7;c.beginPath();c.moveTo(sx,sy);c.quadraticCurveTo(ex+1.2,ey-.3,ex,ey);c.stroke();
   c.fillStyle=far?'#d3d7a0':'#f4e9b9';c.beginPath();c.moveTo(ex+.35,ey-.36);c.lineTo(ex-1.1,ey+.1);c.lineTo(ex+.25,ey+.36);c.closePath();c.fill();
  }
  c.restore();
 }
 leg(23,true,false);leg(61,true,true);leg(14,false,false);leg(53,false,true);
 // Restrained fixed-size scale marks, never stretched along a rail.
 c.strokeStyle='#73983b';c.lineWidth=.65;
 for(const [x,y] of [[24,12],[23,16],[51,11],[55,14]]){
  c.beginPath();c.moveTo(x-1.4,y);c.quadraticCurveTo(x,y+2,x+1.4,y);c.stroke()
 }
}
function paint(el){
 if(!master||!el.isConnected)return;
 const w=el.clientWidth,h=el.clientHeight,d=Math.min(devicePixelRatio||1,3),W=Math.round(w*d),H=Math.round(h*d);
 if(w<MW||h<MH)return;
 let canvas=el.querySelector(':scope > .wired-green-iguana-canvas');if(!canvas){canvas=document.createElement('canvas');canvas.className='wired-green-iguana-canvas';canvas.setAttribute('aria-hidden','true');el.prepend(canvas)}
 if(canvas.width===W&&canvas.height===H&&el.hasAttribute('data-wired-green-iguana-ready'))return;
 canvas.width=W;canvas.height=H;const c=canvas.getContext('2d',{willReadFrequently:true});
 const sx=[0,L,MW-R,MW].map(v=>v*K),sy=[0,T,MH-B,MH].map(v=>v*K);
 const dx=[0,Math.round(L*d),W-Math.round(R*d),W],dy=[0,Math.round(T*d),H-Math.round(B*d),H];
 for(let j=0;j<3;j++)for(let i=0;i<3;i++){
  const sw=sx[i+1]-sx[i],sh=sy[j+1]-sy[j],dw=dx[i+1]-dx[i],dh=dy[j+1]-dy[j];
  // Corners are copied from cached immutable raster tiles below; do not draw them twice.
  if((i===1||j===1)&&dw>0&&dh>0)c.drawImage(master,sx[i],sy[j],sw,sh,dx[i],dy[j],dw,dh)
 }
 if(!cache.has(d)){
  const tiles=[];
  for(const [i,j] of [[0,0],[2,0],[0,2],[2,2]]){
   const sw=sx[i+1]-sx[i],sh=sy[j+1]-sy[j],tile=document.createElement('canvas');
   tile.width=Math.round(sw*d/K);tile.height=Math.round(sh*d/K);
   const tc=tile.getContext('2d',{willReadFrequently:true});tc.drawImage(master,sx[i],sy[j],sw,sh,0,0,tile.width,tile.height);
   tiles.push(tc.getImageData(0,0,tile.width,tile.height))
  }cache.set(d,tiles)
 }
 for(const [i,x,y] of [[0,0,0],[1,dx[2],0],[2,0,dy[2]],[3,dx[2],dy[2]]])c.putImageData(cache.get(d)[i],x,y);
 el.setAttribute('data-wired-green-iguana-ready','')
}
const ro=new ResizeObserver(es=>es.forEach(e=>paint(e.target)));
function add(el){if(tracked.has(el))return;tracked.add(el);ro.observe(el);paint(el)}
function remove(el){ro.unobserve(el);tracked.delete(el);el.removeAttribute('data-wired-green-iguana-ready');el.querySelector(':scope > .wired-green-iguana-canvas')?.remove()}
function scan(n){if(n.nodeType!==1)return;if(n.matches(selector))add(n);n.querySelectorAll(selector).forEach(add)}
function start(){build();scan(document.body);new MutationObserver(records=>{for(const r of records){if(r.type==='attributes'){if(r.target.matches(selector))add(r.target);else if(tracked.has(r.target))remove(r.target)}else for(const n of r.addedNodes)scan(n)}for(const el of tracked)if(!el.isConnected||!el.matches(selector))remove(el)}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});window.addEventListener('resize',()=>tracked.forEach(paint),{passive:true})}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
