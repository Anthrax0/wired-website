/* Original art candidate renderer: retain fixed-size source rectangles,
   remove unused wide interior spans, stretch only sampled clear seam pixels.
   Preview only until visual acceptance; does not replace equipped skins. */
(() => {
 const configs={
  'original-emo-kitty':{file:'emo-kitty',scale:.085,x:[[0,245],[350,351],[480,600],[700,701],[830,1086]],y:[[0,145],[145,146],[146,362]],min:64},
  'original-glitched':{file:'glitched',scale:.08,x:[[0,420],[480,481],[826,1086]],y:[[0,145],[145,146],[146,362]],min:64}
 };
 function axis(parts,length,scale){
  const fixed=parts.reduce((sum,[a,b])=>sum+(b-a===1?0:(b-a)*scale),0);
  const n=parts.filter(([a,b])=>b-a===1).length;
  if(length<fixed+n)return null;
  let at=0;return parts.map(([a,b])=>{const size=b-a===1?(length-fixed)/n:(b-a)*scale;const out=[a,b-a,at,size];at+=size;return out;});
 }
 for(const [cls,cfg] of Object.entries(configs)){
  const img=new Image();
  img.onload=()=>{
   if(img.naturalWidth!==1086||img.naturalHeight!==362){for(const el of document.querySelectorAll('.'+cls))el.dataset.originalStatus='dimension-mismatch';return;}
   for(const el of document.querySelectorAll('.'+cls)){
    const canvas=document.createElement('canvas');canvas.className='original-slice-canvas';canvas.setAttribute('aria-hidden','true');el.prepend(canvas);
    function paint(){
     const w=el.clientWidth,h=el.clientHeight,xx=axis(cfg.x,w,cfg.scale),yy=axis(cfg.y,h,cfg.scale);
     if(!xx||!yy){el.dataset.originalStatus='too-small';return;}
     const dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.ceil(w*dpr);canvas.height=Math.ceil(h*dpr);
     canvas.style.width=w+'px';canvas.style.height=h+'px';
     const ctx=canvas.getContext('2d');ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
     for(const [sx,sw,dx,dw] of xx)for(const [sy,sh,dy,dh] of yy)ctx.drawImage(img,sx,sy,sw,sh,dx,dy,dw,dh);
     el.dataset.originalStatus='ready';
    }
    new ResizeObserver(paint).observe(el);paint();
   }
  };
  img.onerror=()=>{for(const el of document.querySelectorAll('.'+cls))el.dataset.originalStatus='image-error';};
  img.src='assets/profile/'+cfg.file+'/chat-bubble.webp';
 }
})();