/* Fluffy Dog: fixed original artwork corners; continuous fur rails and collar.
 * The original profile frame is never resized non-uniformly or repeated.
 * The bottom-center charm from the source is never drawn. */
(()=>{"use strict";
const selector=".profile-chat-text.fluffy-dog-chat-text",source=new Image(),tracked=new Set(),fixedPixels=new Map();
const S=.14,L=28,R=28,T=25.2,B=23.52;
const rnd=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453123;return x-Math.floor(x)};
const palette=["#9a6037","#b67b4b","#d69c65","#edbd87","#f8d9ab","#c68c52","#ffe7b9"];
function fur(c,x,y,len,angle,seed){
 if(len<=0)return;
 c.save();c.translate(x,y);c.rotate(angle);
 const g=c.createLinearGradient(0,-5,0,5);
 g.addColorStop(0,"#be8b59");g.addColorStop(.35,"#efc894");g.addColorStop(.7,"#d59c64");g.addColorStop(1,"#87532f");
 c.fillStyle=g;c.beginPath();c.moveTo(0,-2);
 for(let i=0;i<len;i+=1.2)c.lineTo(i,-3-rnd(i*13+seed)*2);
 c.lineTo(len,-3);c.lineTo(len,4);
 for(let i=len;i>0;i-=1.2)c.lineTo(i,3+rnd(i*17+seed)*1.5);
 c.closePath();c.fill();
 // Non-repeating strand geometry, generated at fixed size, not stretched artwork.
 for(let layer=0;layer<3;layer++)for(let i=-3;i<len+2;i+=.9){
  const n=i*31+seed+layer*1009,a=(rnd(n+2)-.5)*5,b=-4-rnd(n+3)*3,dir=3+rnd(n+1)*7;
  c.strokeStyle=palette[Math.floor(rnd(n+4)*palette.length)];c.lineWidth=.35+rnd(n+5)*.6;
  c.beginPath();c.moveTo(i,a);c.quadraticCurveTo(i+dir*.6,a-1,i+dir,b);c.stroke();
 }
 c.restore();
}
function corner(c,sx,sy,sw,sh,x,y){c.drawImage(source,sx,sy,sw,sh,x,y,sw*S,sh*S)}
function paint(el){
 if(!el.isConnected||source.naturalWidth!==512||source.naturalHeight!==512)return;
 const w=el.clientWidth,h=el.clientHeight,d=Math.min(devicePixelRatio||1,3);
 if(w<L+R+2||h<T+B+2)return;
 let can=el.querySelector(":scope > .wired-fluffy-dog-canvas");
 if(!can){can=document.createElement("canvas");can.className="wired-fluffy-dog-canvas";can.setAttribute("aria-hidden","true");el.prepend(can);}
 const W=Math.ceil(w*d),H=Math.ceil(h*d);
 if(can.width===W&&can.height===H&&el.hasAttribute("data-wired-fluffy-dog-ready"))return;
 can.width=W;can.height=H;
 const c=can.getContext("2d");c.scale(W/w,H/h);
 // Flexible center, four independently drawn rails, four fixed raster corners.
 const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,"#64432a");g.addColorStop(24/h,"#41291d");g.addColorStop(1-24/h,"#41291d");g.addColorStop(1,"#4a2c1c");
 c.fillStyle=g;c.beginPath();c.roundRect(6,6,w-12,h-11,Math.min(24,(h-11)/2,(w-12)/2));c.fill();
 fur(c,L-3,6,w-L-R+6,0,21);
 fur(c,6,h-B+3,h-T-B+6,-Math.PI/2,97);
 fur(c,w-6,T-3,h-T-B+6,Math.PI/2,173);
 // Fixed source corner artwork, with no original tag or center buckle pixels.
 corner(c,0,0,200,180,0,0);corner(c,312,0,200,180,w-R,0);
 // Preserve exact fixed outer-corner pixels across engines (including
 // antialiasing and transparent source pixels). Local background matches the
 // main fill and is sampled once per device scale, independent of message size.
 const pixelKey=W/w;
 if(!fixedPixels.has(pixelKey)){
  const tile=document.createElement("canvas");
  tile.width=Math.ceil(10*pixelKey);tile.height=Math.ceil(12*pixelKey);
  const tc=tile.getContext("2d");tc.scale(pixelKey,pixelKey);
  const tg=tc.createLinearGradient(0,0,0,24);
  tg.addColorStop(0,"#64432a");tg.addColorStop(1,"#41291d");
  tc.fillStyle=tg;tc.beginPath();tc.roundRect(6,6,64,64,24);tc.fill();
  corner(tc,0,0,200,180,0,0);
  fixedPixels.set(pixelKey,tc.getImageData(0,0,tile.width,tile.height));
 }
 c.putImageData(fixedPixels.get(pixelKey),0,0);
 corner(c,0,280,200,168,0,h-B);corner(c,312,280,200,168,w-R,h-B);
 // Draw one coherent bottom leather rail over the join. Collar holes and
 // stitching are fixed-size; a single fixed buckle is centered independently.
 const a=L-5,b=w-R+5,y=h-5.5;
 const leather=c.createLinearGradient(0,y-4.4,0,y+4.4);
 leather.addColorStop(0,"#e26147");leather.addColorStop(.25,"#b72522");leather.addColorStop(.68,"#9a191d");leather.addColorStop(1,"#510c0c");
 c.fillStyle=leather;c.fillRect(a,y-4.4,b-a,8.8);
 c.strokeStyle="#f0b18a";c.lineWidth=.45;c.setLineDash([1.8,1.7]);
 for(const yy of [y-3.5,y+3.5]){c.beginPath();c.moveTo(a,yy);c.lineTo(b,yy);c.stroke();}
 c.setLineDash([]);
 for(const sign of [-1,1])for(let x=w/2+sign*12;x>a+2&&x<b-2;x+=sign*7){
  c.fillStyle="#ce987c";c.beginPath();c.arc(x,y,1.35,0,Math.PI*2);c.fill();
  c.fillStyle="#471c18";c.beginPath();c.arc(x,y,.75,0,Math.PI*2);c.fill();
 }
 const bx=w/2-5.5,by=y-4.2;
 c.strokeStyle="#60351f";c.lineWidth=2.5;c.beginPath();c.roundRect(bx,by,11,8.4,1.7);c.stroke();
 const metal=c.createLinearGradient(0,by,0,by+8.4);metal.addColorStop(0,"#fff1ce");metal.addColorStop(.48,"#bd9475");metal.addColorStop(1,"#e3c09b");
 c.strokeStyle=metal;c.lineWidth=1.6;c.beginPath();c.roundRect(bx,by,11,8.4,1.7);c.stroke();
 c.lineWidth=1;c.beginPath();c.moveTo(w/2-4.5,y);c.lineTo(w/2+1.8,y);c.stroke();
 el.setAttribute("data-wired-fluffy-dog-ready","");
}
const resize=new ResizeObserver(es=>es.forEach(e=>paint(e.target)));
function add(el){if(tracked.has(el))return;tracked.add(el);el.setAttribute("data-wired-fluffy-dog","");resize.observe(el);paint(el)}
function remove(el){resize.unobserve(el);tracked.delete(el);el.removeAttribute("data-wired-fluffy-dog");el.removeAttribute("data-wired-fluffy-dog-ready");el.querySelector(":scope > .wired-fluffy-dog-canvas")?.remove()}
function scan(node){if(node.nodeType!==1)return;if(node.matches(selector))add(node);node.querySelectorAll(selector).forEach(add)}
function start(){scan(document.body);new MutationObserver(records=>{for(const r of records){if(r.type==="attributes"){if(r.target.matches(selector))add(r.target);else if(tracked.has(r.target))remove(r.target)}else for(const n of r.addedNodes)scan(n)}for(const el of tracked)if(!el.isConnected||!el.matches(selector))remove(el)}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["class"]});window.addEventListener("resize",()=>tracked.forEach(paint),{passive:true})}
source.onload=()=>{if(source.naturalWidth!==512||source.naturalHeight!==512)return;if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start()};
source.src=new URL("assets/profile/fluffy-dog/frame.webp",document.baseURI).href;
})();
