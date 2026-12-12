"""Generate reviewable static circular frame assets; never overwrite originals."""
from pathlib import Path
import math
from PIL import Image
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
N = 1024
INNER = 384
OUTER = 480

def convert(path):
    im = Image.open(path).convert("RGBA").resize((N,N), Image.Resampling.LANCZOS)
    src = np.asarray(im)
    y,x = np.indices((N,N), dtype=float)
    c = (N-1)/2
    angle = np.arctan2(y-c,x-c)
    radius = np.hypot(x-c,y-c)
    angles = np.arange(1440)*2*np.pi/1440
    radii = np.arange(1,N//2)
    xx = np.rint(c+np.cos(angles[:,None])*radii).astype(int)
    yy = np.rint(c+np.sin(angles[:,None])*radii).astype(int)
    hits = src[yy,xx,3]>128
    if not hits.any(axis=1).all():
        raise ValueError("open or off-center ring")
    first = hits.argmax(axis=1)+1
    last = len(radii)-hits[:,::-1].argmax(axis=1)
    idx = np.rint(angle*1440/(2*np.pi)).astype(int)%1440
    t = np.clip((radius-INNER)/(OUTER-INNER),0,1)
    rr = first[idx]+t*(last[idx]-first[idx])
    sx = np.clip(np.rint(c+rr*np.cos(angle)).astype(int),0,N-1)
    sy = np.clip(np.rint(c+rr*np.sin(angle)).astype(int),0,N-1)
    out = src[sy,sx].copy()
    mask = np.clip(np.minimum(radius-INNER+.5,OUTER-radius+.5),0,1)
    out[:,:,3] = np.rint(mask*255).astype(np.uint8)
    # Do not fabricate missing artwork; require manual repair instead.
    if np.any((mask==1)&(src[sy,sx,3]<128)):
        raise ValueError("transparent gaps require artwork repair")
    assert not out[radius<INNER-1,3].any()
    assert not out[radius>OUTER+1,3].any()
    target = path.with_name("frame-circular.png")
    Image.fromarray(out).save(target)
    return target

if __name__ == "__main__":
    failures=[]
    for path in sorted((ROOT/"assets/profile").rglob("frame.webp")):
        if "black-serpent" in str(path): continue
        try: print(convert(path))
        except ValueError as exc: failures.append((str(path),str(exc)))
    for item in failures: print("REVIEW REQUIRED:",*item)
    if failures: raise SystemExit(1)
