"""Fit character-specific hair, eyes and skin in a common eye-relative rig."""
import io
from collections import defaultdict
from functools import lru_cache
import zipfile

import numpy as np
from PIL import Image, ImageOps, ImageDraw

# Gender and ancestry here refer to named MakeHuman shape target files, not user data.
# Entries alternate so that an outfit can keep its silhouette across LODs.
# Hair, brow, eye, texture, age, shape, shape blend, target mix.
STYLES = [
    ('short02', 1, 'brown', 'young_caucasian_male2', .07, 'square', .32, (.06,.12,.82)),
    ('bob02', 3, 'grey', 'young_caucasian_female', .09, 'oval', .36, (.07,.10,.83)),
    ('short04', 5, 'brownlight', 'middleage_caucasian_male', .62, 'rectangular', .30, (.09,.16,.75)),
    ('ponytail01', 2, 'brown', 'young_asian_female', .08, 'round', .30, (.02,.76,.22)),
    ('afro01', 7, 'brown', 'young_african_male', .11, 'oval', .24, (.78,.02,.20)),
    ('bob01', 5, 'green', 'middleage_caucasian_female', .46, 'fat-incr', .21, (.10,.19,.71)),
    ('short01', 3, 'deepblue', 'young_asian_male', .31, 'fat-decr', .20, (.04,.62,.34)),
    ('braid01', 1, 'brownlight', 'young_african_female', .23, 'rectangular', .18, (.62,.09,.29)),
]

def obj(lines):
    vertices, uv, groups = [], [], defaultdict(list)
    group = 'surface'
    for line in lines:
        if line.startswith("v "):
            vertices.append([float(c) for c in line.split()[1:4]])
        if line.startswith("vt "):
            uv.append([float(c) for c in line.split()[1:3]])
        if line.startswith("g "):
            group = line.split()[1]
        if line.startswith("f "):
            quad = [[int(c)-1 for c in pair.split('/')[:2]] for pair in line.split()[1:]]
            for j in range(1,len(quad)-1):
                groups[group].append([quad[0],quad[j],quad[j+1]])
    return np.array(vertices),np.array(uv),{k:np.asarray(v) for k,v in groups.items()}


def unit(v):
    return v / np.maximum(1e-10,np.linalg.norm(v,axis=-1,keepdims=True))


def normals(p,faces):
    a,b,c = p[faces].transpose(1,0,2)
    face = np.cross(b-a,c-a)
    n = np.zeros_like(p)
    for indices in faces.T:
        np.add.at(n,indices,face)
    return unit(n)


class Assets:
    def __init__(self, path):
        self.path = path
        self.pack = zipfile.ZipFile(path / "system-cc0.zip")
        self.base, self.uv,self.groups = obj((path/'base.obj').read_text().splitlines())

    def picture(self,path):
        return Image.open(io.BytesIO(self.pack.read(path))).convert('RGBA')

    def match(self, folder):
        return next(key for key in self.pack.namelist() if key.startswith(folder+'/')
                    and key.endswith('.png') and 'normal' not in key)

    @lru_cache(maxsize=32)
    def delta(self,name):
        changes=np.loadtxt(self.path / (name+'.target'))
        delta=np.zeros_like(self.base)
        delta[changes[:,0].astype(int)]=changes[:,1:4]
        return delta

    def shape(self, index):
        _,_,_,_,age,target,strength,mix = STYLES[index]
        form = "female" if index%2 else "male"
        p=self.base.copy()
        for group,weight in zip(('african','asian','caucasian'),mix):
            for time,f in (('young',1-age),('old',age)):
                p+=self.delta(f'{group}-{form}-{time}')*(weight*f)
        p+=self.delta('head-'+target)*strength
        p+=self.delta('mouth-corner-puller')*(.16+.065*(index%3))
        # A little lower-lid tension keeps the eyes relaxed in daylight.
        rested=(.025,.115,.031,.015,.085,.065,.016,.112)[index]
        p+=(self.delta('eye-left-closure')+self.delta('eye-right-closure'))*rested
        return p

    def accessory(self,folder,pose):
        # The CC0 fitting data binds each strand / brow to a triangle on the base.
        stem = folder+'/'+folder.split('/')[-1]
        count,uv,groups=obj(self.pack.read(stem+'.obj').decode().splitlines())
        faces=np.concatenate(list(groups.values()))
        fitting=self.pack.read(stem+'.mhclo').decode().splitlines()
        scale=np.ones(3)
        for i,line in enumerate(fitting):
            if line[:7] in ('x_scale','y_scale','z_scale'):
                axis='xyz'.index(line[0])
                _,a,b,base=line.split()
                scale[axis]=abs(pose[int(a),axis]-pose[int(b),axis])/float(base)
            if line.startswith('verts'):
                break
        records=(l.split() for l in fitting[i+1:] if l.lstrip()[:1].isdigit())
        rows=[next(records) for _ in range(len(count))]
        assert all(len(r) in (1,6,9) for r in rows), (i, next(r for r in rows if len(r) not in (1,6,9)))
        # Some system assets mix direct and barycentric binding records.
        ids=np.asarray([r[:3] if len(r)>1 else r*3 for r in rows],dtype=int)
        weights=np.asarray([r[3:6] if len(r)>1 else [1,0,0] for r in rows],dtype=float)
        offset=np.asarray([r[6:9] if len(r)>6 else [0]*3 for r in rows],dtype=float)
        bind=lambda pts: np.sum(pts[ids]*weights[...,None],axis=1)
        return bind(pose)+offset*scale, uv, faces, bind


def cropped_hair(place):
    """Short coiled cut. Continuous scalp and irregular short curls, no intersecting cards."""
    rng=np.random.default_rng(815)
    page=Image.new('RGBA',(576,576),(118,118,118,255))
    c=ImageDraw.Draw(page)
    for x,y,a,s in rng.uniform([0,0,0,1.8],[576,576,360,7],size=(28400,4)):
        k=int(rng.uniform(66,201))
        c.arc((x-s,y-s,x+s,y+s),a,a+246,(k,k,k,255),width=2)
    mapper=place(page,(458,0,566,566))
    rows,cols=29,70
    j,i=np.meshgrid(np.linspace(0,1,cols+1),np.linspace(0,1,rows+1))
    phi=(j-.5)*(2*np.pi)
    cosine=np.cos(phi)
    low=.62+.078*np.clip((cosine+.62)/1.62,0,1)
    low+=.011*np.exp(-((np.abs(phi)-1.51)/.22)**2)
    low-=.024*np.exp(-((np.abs(phi)-1.16)/.145)**2)
    low+=.008*np.sin(phi*4)**2*np.clip(cosine,0,1)
    t=(.001+i*np.arccos((low-.651)/.128))
    fade=np.clip((1.-i)/.13,0,1)
    r=rng.uniform(-.0021,.0022,fade.shape)*(1.-np.exp(-i*43))
    r[:,0]=r[:,-1]
    px=(.075+fade*.013+r)*np.sin(phi)*np.sin(t)
    py=.651+(.119+.012*fade+r)*np.cos(t)
    pz=-.042-(.108+.012*fade+r)*np.cos(phi)*np.sin(t)
    p=np.stack([px,py,pz],axis=-1).reshape(-1,3)
    tex=mapper(np.stack((j,1-i),axis=-1).reshape(-1,2))
    m=np.arange(len(p)).reshape(j.shape)
    a,b,c,d=m[:-1,:-1],m[:-1,1:],m[1:,1:],m[1:,:-1]
    triangles=np.concatenate([np.stack(t,axis=-1).reshape(-1,3) for t in ((a,b,d),(b,c,d))])
    return dict(kind=3,xyz=p,normal=normals(p,triangles),uv=tex,
                blink=np.zeros_like(p),smile=np.zeros_like(p),triangles=triangles)

def eye_image(picture, pigment):
    """Keep texture detail, with a larger pupil and a soft limbal ring."""
    data=np.array(picture.convert('RGB'),dtype=np.float32)
    h,w,_=data.shape
    yy,xx=np.ogrid[:h,:w]
    d=np.minimum(np.hypot(xx/w-.294,yy/h-.702),np.hypot(xx/w-.703,yy/h-.295))
    dark=np.clip((.118-d)/.017,0,1)
    rim=np.exp(-((d-.105)/.010)**2)
    pupil=np.clip((.045-d)/.006,0,1)
    scale={'grey':.61,'brownlight':.72,'green':.73,'deepblue':.65}.get(pigment,.85)
    data*=((.92-(.92-scale)*dark)*(1-.32*rim))[:,:,None]
    data+=np.array([6,3,1])*(1-dark[:,:,None])
    data+=(np.array([9,7,7])-data)*pupil[:,:,None]
    # The outer layer of the supplied eye mesh samples a transparent corner.
    # Restore the original coverage or the solid shell would hide the iris.
    tinted=Image.fromarray(np.uint8(np.clip(data,0,255)))
    tinted.putalpha(picture.getchannel('A'))
    return tinted

def comb(local,hair):
    """Turn the sweep around the cranium instead of splitting it down the middle."""
    def smooth(k):
        x=np.clip(k,0,1)
        return x*x*(3-2*x)
    x,y,z=local.T
    radius=np.hypot(x,z+.043)
    angle=np.arctan2(x,-z-.043)
    # Keep the outline against the back of the head and the hairline fixed.
    amount=smooth((angle+.64)/.61)*smooth((1.67-angle)/1.16)
    fringe=smooth((.745-y)/.102)*amount
    turn,lift={'bob01':(.40,.025),'bob02':(.245,.023),'braid01':(.10,.008)}[hair]
    theta=angle+turn*fringe
    if hair.startswith('bob'):
        # A long salon fringe sits over the brow, not in front of the nose.
        # Taper the free ends back around the temple in profile. The soft
        # ceiling preserves the order of the overlapping ribbons.
        front=np.cos(theta)
        limit=.093+.009*front
        excess=np.maximum(0,radius-limit)
        radius-=.78*(excess**2/(excess+.003))*smooth((.770-y)/.082)*smooth((front+.08)/.69)
    x[:]=radius*np.sin(theta)
    z[:]=-radius*np.cos(theta)-.043
    y+=lift*fringe

def face_detail(page,face,index):
    """Rasterise local coordinates into the existing cheek island. Mips keep
    freckles and beard grain stationary and antialiased as a rider goes by."""
    w,h=454,1024
    coords=face['xyz']
    uv=face['uv']*1024
    surface=np.zeros((h,w,3),dtype=np.float32)
    for tri in face['triangles']:
        p=uv[tri]
        if p[:,0].max()>=w: continue
        x0,y0=np.maximum(0,np.int32(np.floor(p.min(0))))
        x1,y1=np.minimum([w,h],np.int32(np.ceil(p.max(0))))
        u,v=p[1:]-p[0]
        det=u[0]*v[1]-v[0]*u[1]
        if abs(det)<.001: continue
        b,a=np.ogrid[y0:y1,x0:x1]
        dx,dy=a+.5-p[0,0],b+.5-p[0,1]
        l=(v[1]*dx-v[0]*dy)/det
        m=(u[0]*dy-u[1]*dx)/det
        keep=(l>=0)&(m>=0)&(l+m<=1)
        t,s=l[keep,None],m[keep,None]
        q,r,j=coords[tri]
        surface[y0:y1,x0:x1][keep]=q+t*(r-q)+s*(j-q)
    x,y,z=surface.transpose((2,0,1))*1000
    a=np.abs(x)
    def fade(v):
        t=np.clip(v,0,1)
        return t*t*(3-2*t)
    rng=np.random.default_rng(216+index)
    field=rng.normal(size=(h,w))
    def noise(depth):
        grey=Image.fromarray(np.uint8(rng.random((h//depth,w//depth))*255))
        return np.asarray(grey.resize((w,h),Image.Resampling.BICUBIC))/255-.5
    photo=np.array(page,dtype=np.float32)
    base=photo[:,:w,:3]
    grain=noise(9)
    freckles=fade((field+grain*1.6-1.83)*2.1)*fade((y-601)/22)*fade((651-y)/11)*fade((-z-83)/30)
    warm=np.array([.78,.53,.42])
    tint=1-(1-warm)*freckles[...,None]*(.62 if index in (1,5,6) else .26)
    base*=tint*(1+.018*field+.046*grain)[...,None]
    strength={0:.20,2:.77,4:.61}.get(index,0.)
    if strength:
        # Follow the cheek up to the sideburn, leaving both lips, philtrum
        # and the neck clear. The central crease is broader on the older man.
        upper=589+30*fade((a-24)/46)+18*fade((a-58)/14)
        cheek=fade((upper-y)/16)*fade((a-14)/20)
        moustache=fade((605-y)/7)*fade((y-587)/6)*fade((34-a)/9)*(.66+.34*fade(a/5))
        moustache*=1-.72*fade((y-595)/5)*fade((21-a)/8)
        chin=fade((577-y)/11)
        lips=fade(((a/30)**2+((y-582)/(13 if index==4 else 10))**2-1)*1.6)
        contour=fade((-z-60)/41)*fade((y-513)/32)*lips
        beard=np.maximum(np.maximum(cheek,moustache),chin)*contour
        hairs=fade((field+.25*grain-.41)*2.4)
        haze=(.35+.35*hairs+.083*grain+.16*noise(17))
        base*=1-strength*(haze*beard)[...,None]*np.array([1.13,1.08,.97])
    page.paste(Image.fromarray(np.uint8(np.clip(photo,0,255))))

def make(index, assets):
    hair,brow,eyes,texture,*_=STYLES[index]
    p=assets.shape(index)
    blink=assets.delta('eye-left-closure')+assets.delta('eye-right-closure')
    smile=assets.delta('mouth-corner-puller')
    def joint(name):
        return p[np.unique(assets.groups['joint-'+name][:,:,0])].mean(0)
    anchor = (joint('l-eye')+joint('r-eye'))*.5
    scale = np.array([-.10,.10,-.10])
    start=np.array([0,.653,-.117])
    page=Image.new('RGBA',(1024,1024),(180,135,105,255))
    surfaces=[]
    def place(image,rect):
        x,y,w,h = rect
        page.paste(image.resize((w,h),Image.Resampling.LANCZOS),(x,y))
        def local(uv):
            t=np.clip(uv,0.,1.)
            return (np.c_[t[:,0],1-t[:,1]]*[w-2,h-2]+[x+1,y+1])/1024
        return local
    def add(kind,points,tex,faces,mapper,close=None,pull=None):
        f=faces.reshape(-1,2)
        pair,indices=np.unique(f,axis=0,return_inverse=True)
        a,b=pair.T
        local=(points-anchor)*scale+start
        y=local[:,1]
        if kind==0:
            # The neck slips under the collar of either fitted garment.
            # Keep the underside of the jaw rigid even on the longest chins.
            k=np.clip((.536-y)/.025,0,1)*np.clip((local[:,2]+.105)/.026,0,1)
            local[:,0]*=1-.16*k
            local[:,2]+=k*.011
            local[:,1]-=.052*k
        elif kind==3:
            # Fringe, braid and ponytail: keep the eyes and shirt free.
            k=np.clip((.613-y)/.17,0,1)
            if hair in ('ponytail01','braid01'):
                local[:,2]+=k*.086
                local[:,1]+=.31*np.minimum(.22,np.maximum(0,.438-y))
            if hair in ('bob01','bob02','braid01'):
                comb(local,hair)
        n=normals(local,faces[:,:,0])
        coords=local[a]
        zero=np.zeros_like(coords)
        surface = dict(kind=kind,xyz=coords,normal=n[a],uv=mapper(tex[b]),
            blink=zero if close is None else close[a]*scale,
            smile=zero if pull is None else pull[a]*scale,
            triangles=indices.reshape(-1,3))
        surfaces.append(surface)
    skin=assets.picture(assets.match('skins/'+texture)).convert('RGB')
    # Only the face island goes into the runtime texture. Ear, neck and lid
    # islands are small, auxiliary charts, packed beside the iris.
    sw,sh=skin.size
    def patch(x,y,w,h,rect):
        cut=skin.crop(tuple(map(round,(x*sw,(1-y-h)*sh,(x+w)*sw,(1-y)*sh))))
        project=place(cut,rect)
        return lambda uv: project((uv-[x,y])/[w,h])
    face=patch(.625,0,.375,.84,(0,0,454,1024))
    lid=patch(0,.54,.165,.11,(460,896,192,128))
    neck=patch(.264,.88,.24,.12,(656,896,256,128))
    def skin_uv(uv):
        return np.where((uv[:,0]>.6)[:,None],face(uv),
                        np.where((uv[:,0]<.2)[:,None],lid(uv),neck(uv)))
    head=assets.groups['body']
    # Stop in the neck. The lower edge is inside the existing animated collar.
    t=(p[head[:,:,0],1].mean(axis=1)-anchor[1])*.1+start[1]
    add(0,p,assets.uv,head[t>.516],skin_uv,blink,smile)
    face_detail(page,surfaces[0],index)
    def attach(kind,folder,image,rect,can_blink=False):
        a,b,faces,bind=assets.accessory(folder,p)
        add(kind,a,b,faces,place(image,rect),bind(blink) if can_blink else None)
    attach(1,'eyes/high-poly',eye_image(assets.picture('eyes/materials/'+eyes+'_eye.png'),eyes),(460,576,304,304))
    folder='eyebrows/eyebrow%03d'%brow
    attach(2,folder,assets.picture(assets.match(folder)),(768,576,256,192))
    folder='eyelashes/eyelashes01'
    attach(2,folder,assets.picture(assets.match(folder)),(768,772,256,112),True)
    if hair=='afro01':
        surfaces.append(cropped_hair(place))
        return surfaces,page
    folder='hair/'+hair
    locks=assets.picture(assets.match(folder))
    light=np.asarray(ImageOps.grayscale(locks),float)
    alpha=np.asarray(locks.getchannel('A'))
    median=max(6,np.median(light[alpha>80]))
    low=87 if hair=='bob01' else 52
    value=np.clip(176*((light+4)/(median+4))**.61,low,255).astype('uint8')
    locks=Image.fromarray(np.stack([value,value,value,alpha],axis=2))
    attach(3,folder,locks,(458,0,566,566))
    return surfaces,page
