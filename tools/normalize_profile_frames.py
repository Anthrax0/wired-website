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
    valid = hits.any(axis=1)
    if valid.sum()<720: raise ValueError("insufficient ring artwork")
    # Borrow the closest valid angular texture for missing segments.
    good=np.flatnonzero(valid)
    nearest=good[np.argmin(np.minimum(abs(np.arange(1440)[:,None]-good),1440-abs(np.arange(1440)[:,None]-good)),axis=1)]
    hits=hits[nearest]
    xx=xx[nearest]; yy=yy[nearest]
    first = hits.argmax(axis=1)+1
    last = len(radii)-hits[:,::-1].argmax(axis=1)
    idx = np.rint(angle*1440/(2*np.pi)).astype(int)%1440
    t = np.clip((radius-INNER)/(OUTER-INNER),0,1)
    # Sample only opaque source pixels, preserving texture rather than gaps.
    lookup=np.empty((1440,97),dtype=int)
    for i in range(1440):
        opaque=np.flatnonzero(hits[i])
        lookup[i]=opaque[np.rint(np.linspace(0,len(opaque)-1,97)).astype(int)]
    rr=lookup[idx,np.rint(t*96).astype(int)]
    sx=xx[idx,rr]; sy=yy[idx,rr]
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
