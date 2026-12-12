from pathlib import Path
from PIL import Image, ImageDraw
import numpy as np
root=Path(__file__).resolve().parents[1]
paths=sorted((root/'assets/profile').rglob('frame.webp'))
paths=[p for p in paths if 'black-serpent' not in str(p)]
out=root/'frame-preview'
out.mkdir(exist_ok=True)
sheet=Image.new('RGB',(1000,250*((len(paths)+3)//4)), '#252525')
d=ImageDraw.Draw(sheet)
for i,p in enumerate(paths):
    im=Image.open(p).convert('RGBA')
    im.thumbnail((512,512))
    a=np.asarray(im)[:,:,3]
    h,w=a.shape
    # Estimate the underlying ring using median opposite radial intersections.
    ang=np.arange(360)*np.pi/180
    r=np.arange(1,min(w,h)//2)
    x=np.clip(np.rint((w-1)/2+np.cos(ang[:,None])*r).astype(int),0,w-1)
    y=np.clip(np.rint((h-1)/2+np.sin(ang[:,None])*r).astype(int),0,h-1)
    hit=a[y,x]>128
    valid=hit.any(axis=1)
    radii=r[hit.argmax(axis=1)][valid]
    if len(radii)<180: print('Review alignment:',p)
    radius=max(1,float(np.quantile(radii,.90)) if len(radii) else min(w,h)*.35)
    scale=65/radius
    # Uniform scale only: no clipping, no masks on the frame.
    art=im.resize((round(w*scale),round(h*scale)),Image.Resampling.LANCZOS)
    side=320
    if max(art.size)>side-8: raise ValueError('Preview canvas too small: '+str(p))
    tile=Image.new('RGBA',(side,side),'#252525')
    c=side//2
    draw=ImageDraw.Draw(tile)
    draw.ellipse((c-65,c-65,c+65,c+65),fill='#75899c')
    draw.ellipse((c-20,c-40,c+20,c),fill='#c5d0da')
    draw.ellipse((c-42,c+5,c+42,c+63),fill='#c5d0da')
    tile.alpha_composite(art,((side-art.width)//2,(side-art.height)//2))
    name=p.parent.name
    tile.save(out/(name+'.png'))
    tile=tile.resize((220,220),Image.Resampling.LANCZOS)
    x0=(i%4)*250;y0=(i//4)*250
    sheet.paste(tile.convert('RGB'),(x0+(250-tile.width)//2,y0))
    d.text((x0+8,y0+225),name,fill='white')
sheet.save(out/'all-frames.jpg',quality=94)
