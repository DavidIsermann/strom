"""Build the optional STRM head library. The source pack stays outside the repo."""
import argparse
import gzip
import io
from pathlib import Path
import struct
import time
import numpy as np
from PIL import Image
from mesh import Assets, STYLES, make
from light import Studio


FORMAT=np.dtype([
    ('p','<i2',3),('n','i1',3),('surface','u1'),('uv','<u2',2),
    ('blink','i1',3),('smile','i1',3),('light','u1'),('pad','u1')])
assert FORMAT.itemsize == 22

def pack(surfaces,atlas,studio,steps):
    def join(name):
        return np.concatenate([s[name] for s in surfaces])
    p=join('xyz')
    n=join('normal')
    uv=join('uv')
    kinds = np.concatenate([np.repeat(s['kind'],len(s['xyz'])) for s in surfaces])
    first=np.cumsum([0]+[len(s['xyz']) for s in surfaces[:-1]])
    f=np.concatenate([s['triangles']+i for s,i in zip(surfaces,first)])
    assert len(p)<65536 and np.max(np.abs(p))<1
    assert (f>=0).all() and (f<len(p)).all()
    assert np.isfinite(n).all() and (uv>=0).all() and (uv<=1).all()
    assert n[p[:,2].argmin(),2]<0 or kinds[p[:,2].argmin()]==3
    ao,proof=studio.visit(p,uv,n,f,kinds,atlas,steps)
    assert np.isfinite(ao).all() and ao.min()<.65 and ao.max()>.72
    # Diffuse cheek sample for a seamless transition to our garments/arms.
    cheek=(kinds==0)&(np.abs(p[:,0])>.026)&(np.abs(p[:,0])<.055)&(p[:,1]>.613)&(p[:,1]<.636)&(n[:,2]<-.39)
    assert cheek.any()
    texel=(uv[cheek]*atlas.width).astype(int)
    rgb=np.median(np.asarray(atlas)[texel[:,1],texel[:,0],:3],axis=0).astype('u1')
    data=np.zeros(len(p),FORMAT)
    data['p']=np.rint(p*32767)
    data['n']=np.rint(n*127)
    data['surface']=kinds
    data['uv']=np.rint(uv*65535)
    for name in ('blink','smile'):
        delta=join(name)
        assert np.max(np.abs(delta))<.025
        data[name]=np.rint(delta*(127/.025))
    data['light']=np.rint(ao*255)
    image=io.BytesIO()
    atlas.resize((768,768),Image.Resampling.LANCZOS).save(image,format='WEBP',quality=90,method=5)
    body=image.getvalue()
    print(f'{len(p)} vertices, {len(f)} faces, AO {ao.mean():.3f}, cheek {rgb.tolist()}, {len(body)} bytes',flush=True)
    tag=struct.pack('<III3Bx',len(p),f.size,len(body),*rgb)
    return tag+data.tobytes()+f.astype('<u2').tobytes()+body,proof


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('vendor',type=Path)
    parser.add_argument('output',type=Path)
    parser.add_argument('--views',type=int,default=192)
    parser.add_argument('--proof',type=Path)
    args=parser.parse_args()
    start=time.monotonic()
    assets=Assets(args.vendor)
    studio=Studio()
    bank=io.BytesIO()
    bank.write(struct.pack('<4sI',b'RHP1',len(STYLES)))
    if args.proof: args.proof.mkdir(parents=True,exist_ok=True)
    try:
        for index in range(len(STYLES)):
            surfaces,atlas=make(index,assets)
            data,proof=pack(surfaces,atlas,studio,args.views)
            bank.write(data)
            if args.proof:
                proof.save(args.proof/f'head{index}.jpg',quality=94)
        data=gzip.compress(bank.getvalue(),compresslevel=7,mtime=0)
        args.output.parent.mkdir(exist_ok=True,parents=True)
        args.output.write_bytes(data)
        print(f'{len(data):,} bytes in {time.monotonic()-start:.1f} s', flush=True)
    finally:
        studio.close()


if __name__=='__main__':
    main()
