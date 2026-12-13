/* Original art candidate renderer: retain fixed-size source rectangles,
   remove unused wide interior spans, stretch only sampled clear seam pixels.
   Preview only until visual acceptance; does not replace equipped skins. */
(() => {
 const configs={
  'original-citrus':{file:'citrus',citrus:true},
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
 // Circular citrus, with a fixed curved rind and original fruit clusters.
 function citrus(ctx,img,w,h){
  const rounded=(inset,fill)=>{const x=inset,y=inset,W=w-2*inset,H=h-2*inset,r=24-inset;
   ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+W-r,y);ctx.arcTo(x+W,y,x+W,y+r,r);
   ctx.lineTo(x+W,y+H-r);ctx.arcTo(x+W,y+H,x+W-r,y+H,r);
   ctx.lineTo(x+r,y+H);ctx.arcTo(x,y+H,x,y+H-r,r);ctx.lineTo(x,y+r);ctx.arcTo(x,y,x+r,y,r);ctx.closePath();ctx.fillStyle=fill;ctx.fill();};
  const rind=ctx.createLinearGradient(0,0,0,48);rind.addColorStop(0,'#ffcc60');rind.addColorStop(.45,'#ec8c18');rind.addColorStop(1,'#c35a08');
  rounded(0,'#9c470c');rounded(1.2,rind);rounded(4.2,'#fff0b0');rounded(6,'#ffd48b');
  // Source regions from the original citrus profile frame (normalized to its 640×624 art).
  function fruit(sx,sy,sw,sh,dy,scale){
   ctx.drawImage(img,sx*img.naturalWidth/640,sy*img.naturalHeight/624,sw*img.naturalWidth/640,sh*img.naturalHeight/624,w/2-sw*scale/2,dy,sw*scale,sh*scale);
  }
  fruit(240,15,165,66,0,.15);
  fruit(275,552,82,65,h-9.75,.15);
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
   if(cfg.citrus?(!img.naturalWidth||!img.naturalHeight):cfg.frame?(img.naturalWidth!==512||img.naturalHeight!==512):(img.naturalWidth!==1086||img.naturalHeight!==362)){for(const el of document.querySelectorAll('.'+cls))el.dataset.originalStatus='dimension-mismatch';return;}
   for(const el of document.querySelectorAll('.'+cls)){
    const canvas=document.createElement('canvas');canvas.className='original-slice-canvas';canvas.setAttribute('aria-hidden','true');el.prepend(canvas);
    function paint(){
     const w=el.clientWidth,h=el.clientHeight,xx=(cfg.frame||cfg.citrus)?[]:axis(cfg.x,w,cfg.scale),yy=(cfg.frame||cfg.citrus)?[]:axis(cfg.y,h,cfg.scale);
     if(!xx||!yy){el.dataset.originalStatus='too-small';return;}
     const dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.ceil(w*dpr);canvas.height=Math.ceil(h*dpr);
     canvas.style.width=w+'px';canvas.style.height=h+'px';
     const ctx=canvas.getContext('2d');ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
     if(cfg.citrus)citrus(ctx,img,w,h);else if(cfg.frame)kitty(ctx,img,w,h);else for(const [sx,sw,dx,dw] of xx)for(const [sy,sh,dy,dh] of yy)ctx.drawImage(img,sx,sy,sw,sh,dx,dy,dw,dh);
     el.dataset.originalStatus='ready';
    }
    new ResizeObserver(paint).observe(el);paint();
   }
  };
  img.onerror=()=>{for(const el of document.querySelectorAll('.'+cls))el.dataset.originalStatus='image-error';};
  img.src='assets/profile/'+cfg.file+((cfg.frame||cfg.citrus)?'/frame.webp':'/chat-bubble.webp');
 }
})();