/* Original art candidate renderer: retain fixed-size source rectangles,
   remove unused wide interior spans, stretch only sampled clear seam pixels.
   Preview only until visual acceptance; does not replace equipped skins. */
(() => {
 const configs={
  'original-boneyard':{file:'boneyard',bone:true},
  'original-emo-kitty':{file:'emo-kitty',frame:true},
  'original-glitched':{file:'glitched',scale:.065,x:[[0,420],[420,421],[825,826],[826,1086]],y:[[0,145],[145,146],[146,362]],min:48}
 };
 // Match the actual profile frame: fixed faceted ring, clipped original ears,
 // red tape, piercings and bottom-center skull bow. No chat tail.
 function kitty(ctx,img,w,h){
  function decal(sx,sy,sw,sh,dx,dy,scale,poly){
   ctx.save();ctx.translate(dx,dy);ctx.scale(scale,scale);
   if(poly){ctx.beginPath();poly.forEach(([x,y],i)=>i?ctx.lineTo(x-sx,y-sy):ctx.moveTo(x-sx,y-sy));ctx.closePath();ctx.clip();}
   ctx.drawImage(img,sx,sy,sw,sh,0,0,sw,sh);ctx.restore();
  }
  const top=6,bottom=h-6,left=2,right=w-2,r=15;
  function ring(inset){const x=left+inset,y=top+inset,X=right-inset,Y=bottom-inset,R=r-inset;
   ctx.beginPath();ctx.moveTo(x+R,y);ctx.lineTo(X-R,y);ctx.lineTo(X-R*.36,y+R*.36);ctx.lineTo(X,y+R);
   ctx.lineTo(X,Y-R);ctx.lineTo(X-R*.36,Y-R*.36);ctx.lineTo(X-R,Y);ctx.lineTo(x+R,Y);ctx.lineTo(x+R*.36,Y-R*.36);ctx.lineTo(x,Y-R);ctx.lineTo(x,y+R);ctx.lineTo(x+R*.36,y+R*.36);ctx.closePath();}
  // Ears are cropped from the real profile frame and never stretched.
  decal(35,12,110,122,4,0,.091,[[35,12],[145,99],[92,134],[56,89]]);
  decal(367,12,110,122,w-14,0,.091,[[367,99],[477,12],[456,90],[420,134]]);
  ring(0);ctx.fillStyle='#111112';ctx.fill();
  ring(1.4);ctx.fillStyle='#303033';ctx.fill();
  ring(4.1);ctx.fillStyle='#0d0d0f';ctx.fill();
  // Fixed faceted highlights and red forehead markings.
  ctx.fillStyle='#444447';ctx.beginPath();ctx.moveTo(left+10,top+4);ctx.lineTo(left+15,top+1.4);ctx.lineTo(left+19,top+4);ctx.closePath();ctx.fill();
  ctx.fillStyle='#e51d28';for(const x of [w/2-4,w/2+1]){ctx.beginPath();ctx.moveTo(x,top+1.4);ctx.lineTo(x+3.6,top+1.4);ctx.lineTo(x+2.5,top+5);ctx.closePath();ctx.fill();}
  // Frame's original red/white bandages and upper-right piercings.
  decal(37,203,76,117,2,top+9,.068,[[37,203],[94,215],[81,241],[113,273],[93,318],[52,291],[37,269]]);
  decal(356,101,104,103,w-10,top+4,.075,[[356,126],[383,119],[400,105],[418,101],[425,135],[460,162],[450,189],[416,181],[408,204],[389,201],[391,166],[356,149]]);
  decal(426,65,50,60,w-7,1,.065,[[426,65],[476,65],[476,125],[426,125]]);
  // Exact original bow, fixed scale, anchored to bottom center independently.
  decal(113,372,280,132,w/2-12.6,h-12,.09,[[113,410],[126,381],[152,373],[200,394],[224,393],[256,391],[283,398],[328,380],[366,373],[388,388],[393,440],[377,478],[308,484],[279,499],[230,504],[205,485],[140,484],[116,459]]);
 }
 // Original Boneyard skulls remain fixed; tile a clean parchment sample and use a bone-colored rail.
 function boneyard(ctx,img,w,h){
  const inset=5,scale=.10;
  ctx.save();
  ctx.beginPath();ctx.moveTo(12,inset);ctx.lineTo(w-12,inset);ctx.quadraticCurveTo(w-inset,inset,w-inset,12);
  ctx.lineTo(w-inset,h-12);ctx.quadraticCurveTo(w-inset,h-inset,w-12,h-inset);ctx.lineTo(12,h-inset);
  ctx.quadraticCurveTo(inset,h-inset,inset,h-12);ctx.lineTo(inset,12);ctx.quadraticCurveTo(inset,inset,12,inset);ctx.closePath();
  ctx.fillStyle='#d7b681';ctx.fill();ctx.clip();
  // Tile the actual parchment at a fixed scale, alternating direction to soften joins.
  const tw=56,th=28;
  for(let y=0;y<h;y+=th)for(let x=0;x<w;x+=tw){
   ctx.save();ctx.translate(x+(x/tw%2?tw:0),y+(y/th%2?th:0));ctx.scale(x/tw%2?-1:1,y/th%2?-1:1);
   ctx.drawImage(img,375,102,280,140,0,0,tw,th);ctx.restore();
  }
  ctx.restore();
  ctx.strokeStyle='#3e2816';ctx.lineWidth=5;ctx.stroke();
  ctx.strokeStyle='#b28a52';ctx.lineWidth=3;ctx.stroke();
  ctx.strokeStyle='#eed6a4';ctx.lineWidth=1.1;ctx.stroke();
  function decal(sx,sy,sw,sh,dx,dy,poly){
   ctx.save();ctx.translate(dx,dy);ctx.scale(scale,scale);
   ctx.beginPath();poly.forEach(([x,y],i)=>i?ctx.lineTo(x-sx,y-sy):ctx.moveTo(x-sx,y-sy));ctx.closePath();ctx.clip();
   ctx.drawImage(img,sx,sy,sw,sh,0,0,sw,sh);ctx.restore();
  }
  // Real horned skull and smaller skull on the left; fixed right skull cluster.
  decal(10,0,270,240,0,0,[[10,0],[280,0],[280,70],[230,110],[208,150],[190,226],[150,240],[110,204],[65,217],[10,190]]);
  decal(930,68,156,240,w-15.6,h-24,[[980,68],[1086,68],[1086,308],[930,308],[930,238],[952,195],[947,150]]);
  // Preserve the original little bone speech point, independently anchored.
  decal(45,263,128,99,2,h-9.9,[[45,263],[173,263],[115,314],[68,362],[45,345]]);
 }
 function axis(parts,length,scale){
  const fixed=parts.reduce((sum,[a,b])=>sum+(b-a===1?0:(b-a)*scale),0);
  const n=parts.filter(([a,b])=>b-a===1).length;
  if(length<fixed+n)return null;
  let at=0;return parts.map(([a,b])=>{const size=b-a===1?(length-fixed)/n:(b-a)*scale;const out=[a,b-a,at,size];at+=size;return out;});
 }
 for(const [cls,cfg] of Object.entries(configs)){
  const img=new Image();
  img.onload=()=>{
   if(cfg.frame?(img.naturalWidth!==512||img.naturalHeight!==512):(img.naturalWidth!==1086||img.naturalHeight!==362)){for(const el of document.querySelectorAll('.'+cls))el.dataset.originalStatus='dimension-mismatch';return;}
   for(const el of document.querySelectorAll('.'+cls)){
    const canvas=document.createElement('canvas');canvas.className='original-slice-canvas';canvas.setAttribute('aria-hidden','true');el.prepend(canvas);
    function paint(){
     const w=el.clientWidth,h=el.clientHeight,xx=(cfg.frame||cfg.bone)?[]:axis(cfg.x,w,cfg.scale),yy=(cfg.frame||cfg.bone)?[]:axis(cfg.y,h,cfg.scale);
     if(!xx||!yy){el.dataset.originalStatus='too-small';return;}
     const dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.ceil(w*dpr);canvas.height=Math.ceil(h*dpr);
     canvas.style.width=w+'px';canvas.style.height=h+'px';
     const ctx=canvas.getContext('2d');ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
     if(cfg.bone)boneyard(ctx,img,w,h);else if(cfg.frame)kitty(ctx,img,w,h);else for(const [sx,sw,dx,dw] of xx)for(const [sy,sh,dy,dh] of yy)ctx.drawImage(img,sx,sy,sw,sh,dx,dy,dw,dh);
     el.dataset.originalStatus='ready';
    }
    new ResizeObserver(paint).observe(el);paint();
   }
  };
  img.onerror=()=>{for(const el of document.querySelectorAll('.'+cls))el.dataset.originalStatus='image-error';};
  img.src='assets/profile/'+cfg.file+(cfg.frame?'/frame.webp':'/chat-bubble.webp');
 }
})();