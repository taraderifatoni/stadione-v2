# Runs inside build.py namespace (H, F, armscore, keyj, sc, bpy ...)
from collections import defaultdict
def smooth(a,b,x):
    t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
Fq=[f for f in F]

# flatten the chest (mannequin look): smooth z in the pectoral band
adj=[set() for _ in range(nb)]
for f in F:
    for a in range(len(f)):
        adj[f[a]].add(f[(a+1)%len(f)]); adj[f[a]].add(f[a-1])
adj=[list(a) for a in adj]
wmask=smooth(1.16,1.24,H[:nb,1])*(1-smooth(1.37,1.43,H[:nb,1]))*(H[:nb,2]>0.02)*(np.abs(H[:nb,0])<0.2)*(armscore<0.4)
sel=np.nonzero(wmask>0.01)[0]
X=H[sel,0]; Y=H[sel,1]
A=np.stack([np.ones_like(X),X,Y,X*X,Y*Y,X*Y,X*X*Y,Y*Y*X],1)
for it in range(3):
    coef,_,_,_=np.linalg.lstsq(A,H[sel,2],rcond=None)
    fit_z=A@coef; res=H[sel,2]-fit_z
    H[sel,2]=H[sel,2]-0.95*wmask[sel]*np.clip(res,0,None)
def make_bm(P,faces):
    bm=bmesh.new()
    vs=[bm.verts.new(tuple(p)) for p in P]
    bm.verts.ensure_lookup_table()
    for f in faces:
        try: bm.faces.new([vs[i] for i in f])
        except ValueError: pass
    bm.normal_update(); return bm
bmB=make_bm(H[:nb],Fq)
NB=np.array([v.normal for v in bmB.verts])
bodyBVH=BVHTree.FromBMesh(bmB)
y=H[:nb,1]; x=H[:nb,0]; z=H[:nb,2]
neckY=keyj['neck01'][1]
spineY=keyj['spine05'][1]
HEM=0.905; WAIST=0.985
kneeY=keyj['lowerleg01.L'][1]
SHORT_HEM=kneeY+0.13
SLV=0.175
def topY(px,pz,front=True):
    f=smooth(-0.005,0.06,pz)  # frontness (z>0 forward)
    return neckY+0.035-0.034*f
# arm axes
axis={}
for sd in ('L','R'):
    S_=keyj['upperarm01.'+sd] if 'upperarm01.'+sd in keyj else None
S_L=keyj['upperarm01.L']; W_L=keyj['wrist.L']; S_R=keyj['upperarm01.R']; W_R=keyj['wrist.R']
def tparam(i):
    p=H[i]
    if p[0]>=0: S_,W_=S_L,W_L
    else: S_,W_=S_R,W_R
    a=(W_-S_)/np.linalg.norm(W_-S_); return float(np.dot(p-S_,a))
isarm=armscore>=0.5
tarm=np.array([tparam(i) for i in range(nb)])
sleeveV=isarm&(tarm<=SLV+0.02)&(y>0.9)
tp=np.array([topY(x[i],z[i]) for i in range(nb)])
torsoV=(~isarm)&(y>=HEM-0.02)&(y<=tp+0.015)
shirtV=sleeveV|torsoV
shortsV=(~isarm)&(y>=SHORT_HEM-0.02)&(y<=WAIST)
def region(mask):
    faces=[f for f in Fq if all(mask[i] for i in f)]
    used=sorted({i for f in faces for i in f}); m={v:k for k,v in enumerate(used)}
    return used,[[m[i] for i in f] for f in faces]

def fit(mask,dfun,wfun,clear,others,iters=16):
    used,lf=region(mask)
    idx=np.array(used)
    P=H[idx]+NB[idx]*dfun(idx)[:,None]
    nbrs=[set() for _ in used]
    for f in lf:
        for a in range(len(f)):
            nbrs[f[a]].add(f[(a+1)%len(f)]); nbrs[f[a]].add(f[a-1])
    nbrs=[list(s) for s in nbrs]
    w=wfun(idx)
    bvhs=[bodyBVH]+others
    def clearance(P):
        for k in range(len(P)):
            for b in bvhs:
                r=b.find_nearest(Vector(P[k]))
                if r[0] is None or r[3]>0.05: continue
                loc=np.array(r[0]); n=np.array(r[1]); d=P[k]-loc
                if np.dot(d,n)<clear[k] if hasattr(clear,'__len__') else np.dot(d,n)<clear:
                    c=clear[k] if hasattr(clear,'__len__') else clear
                    P[k]=loc+n*c
        return P
    P=clearance(P)
    for it in range(iters):
        Q=P.copy()
        for k,nl in enumerate(nbrs):
            if nl: Q[k]=P[k]+w[k]*(P[nl].mean(axis=0)-P[k])*np.array([1,0.08,1])
        P=clearance(Q)
    return idx,P,lf

def dj(idx):
    yy=H[idx,1]; d=0.016+0.014*smooth(1.25,1.0,yy)+0.006*smooth(1.0,0.9,yy)
    arm=isarm[idx]
    d=np.where(arm,0.014+0.016*smooth(SLV-0.09,SLV,tarm[idx]),d)
    return d
def wj(idx):
    yy=H[idx,1]; w=0.08+0.55*smooth(1.42,1.2,yy)
    return np.where(isarm[idx],0.18,w)
def ds(idx):
    yy=H[idx,1]; return 0.011+0.03*smooth(SHORT_HEM+0.18,SHORT_HEM,yy)*0.5+0.004*smooth(0.9,WAIST,yy)
def ws(idx): return np.full(len(idx),0.35)

print('fit shorts...')
sidx,sP,sF=fit(shortsV,ds,ws,0.005,[])
# add shorts to BVH for jersey clearance
bmS=make_bm(sP,sF); shortsBVH=BVHTree.FromBMesh(bmS)
print('fit jersey...')
jidx,jP,jF=fit(shirtV,dj,wj,0.007,[shortsBVH])

def boundary(F_,n):
    cnt=defaultdict(int)
    for f in F_:
        for a in range(len(f)):
            e=tuple(sorted((f[a],f[(a+1)%len(f)]))); cnt[e]+=1
    bv=set()
    for e,c in cnt.items():
        if c==1: bv.update(e)
    return bv
jb=boundary(jF,len(jidx)); sb=boundary(sF,len(sidx))
for k in jb:
    gi=jidx[k]
    if isarm[gi]:
        t=tarm[gi]
        if t>SLV-0.04:
            ar=(W_L-S_L) if H[gi,0]>=0 else (W_R-S_R); ar=ar/np.linalg.norm(ar)
            sh=S_L if H[gi,0]>=0 else S_R
            cur=np.dot(jP[k]-sh,ar); jP[k]=jP[k]-ar*(cur-SLV)
    else:
        if jP[k,1]<HEM+0.03: jP[k,1]=HEM
        elif jP[k,1]>tp[gi]-0.04: jP[k,1]=tp[gi]

# smooth collar boundary
cb=[k for k in jb if (not isarm[jidx[k]]) and jP[k,1]>tp[jidx[k]]-0.05]
bn={k:[] for k in cb}
for f in jF:
    for a in range(len(f)):
        p,q=f[a],f[(a+1)%len(f)]
        if p in bn and q in bn: bn[p].append(q); bn[q].append(p)
for it in range(25):
    new={}
    for k in cb:
        nl=bn[k]
        if nl: new[k]=0.5*jP[k]+0.5*np.mean([jP[m] for m in nl],axis=0)
    for k,v in new.items(): jP[k]=v
for k in sb:
    if sP[k,1]<SHORT_HEM+0.04: sP[k,1]=SHORT_HEM
    elif sP[k,1]>WAIST-0.04: sP[k,1]=WAIST
# folds
def folds(P,idx,amp_fn,seed):
    th=np.arctan2(P[:,0],P[:,2]); yy=P[:,1]
    bm=make_bm(P,[]); 
    return th,yy
def garment_normals(P,F_):
    bm=make_bm(P,F_); return np.array([v.normal for v in bm.verts])
def add_folds(P,F_,amp,ph):
    n=garment_normals(P,F_)
    th=np.arctan2(P[:,0],P[:,2]); yy=P[:,1]
    f=np.sin(7*th+11*yy+ph)*0.55+np.sin(13*th-17*yy+2*ph)*0.3+np.sin(4*th+23*yy)*0.15
    return P+n*(amp*f)[:,None]
jamp=0.0042*smooth(1.25,0.92,jP[:,1])+0.0012
jamp=np.where(isarm[jidx],0.0018,jamp)
jP=add_folds(jP,jF,jamp,0.3)
samp=0.003*smooth(SHORT_HEM+0.25,SHORT_HEM,sP[:,1])+0.001
sP=add_folds(sP,sF,samp,1.1)
# final clearance
def final_clear(P,others,c):
    for k in range(len(P)):
        for b in [bodyBVH]+others:
            r=b.find_nearest(Vector(P[k]))
            if r[0] is None or r[3]>0.05: continue
            loc=np.array(r[0]); n=np.array(r[1])
            if np.dot(P[k]-loc,n)<c: P[k]=loc+n*c
    return P
sP=final_clear(sP,[],0.004)
bmS=make_bm(sP,sF); shortsBVH=BVHTree.FromBMesh(bmS)
jP=final_clear(jP,[shortsBVH],0.006)

# ---------- objects
def mk_obj(name,P,faces,mat,uv=None,thick=0.0035,smooth_shade=True):
    me=bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in P],[],faces); me.update()
    ob=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(ob)
    m=bpy.data.materials.get(mat) or bpy.data.materials.new(mat)
    m.use_nodes=True; me.materials.append(m)
    for p in me.polygons: p.use_smooth=smooth_shade
    if thick>0:
        bpy.context.view_layer.objects.active=ob
        md=ob.modifiers.new('s','SOLIDIFY'); md.thickness=thick; md.offset=-1; md.use_rim=True
        bpy.ops.object.modifier_apply(modifier='s')
    return ob
def set_uv(ob,fn):
    me=ob.data; uvl=me.uv_layers.new(name='UVMap')
    for poly in me.polygons:
        us=[]
        for li in poly.loop_indices:
            p=me.vertices[me.loops[li].vertex_index].co
            us.append(fn(np.array(p)))
        us=np.array(us)
        for axis_ in [0]:
            if us[:,0].max()-us[:,0].min()>0.5: us[us[:,0]<0.5,0]+=1
        for k,li in enumerate(poly.loop_indices): uvl.data[li].uv=(us[k,0],us[k,1])
# split shirt
Fj=np.array(jF,dtype=object)
jy=jP[:,1]
isleeve=isarm[jidx]
band=0.03
collar=np.array([ (not isleeve[k]) and jP[k,1]>tp[jidx[k]]-band for k in range(len(jidx))])
cuff=np.array([ isleeve[k] and tarm[jidx[k]]>SLV-band for k in range(len(jidx))])
trimV=collar|cuff
def faces_where(F_,fn): return [f for f in F_ if fn(f)]
def sub(P,F_,sel):
    used=sorted({i for f in sel for i in f}); m={v:k for k,v in enumerate(used)}
    return P[used],[[m[i] for i in f] for f in sel]
fc=lambda f,ax: np.mean([jP[i,ax] for i in f])
trimF=faces_where(jF,lambda f: (not any(isleeve[i] for i in f) and fc(f,1)>np.mean([tp[jidx[i]] for i in f])-band) or (all(isleeve[i] for i in f) and np.mean([tarm[jidx[i]] for i in f])>SLV-band))
sleeveF=[f for f in faces_where(jF,lambda f: sum(isleeve[i] for i in f)*2>=len(f)) if f not in trimF]
jerF=[f for f in faces_where(jF,lambda f: sum(isleeve[i] for i in f)*2<len(f)) if f not in trimF]
# shorts trim
sy=sP[:,1]
strim=np.array([ (sy[k]<SHORT_HEM+0.028) or (sy[k]>WAIST-0.03) for k in range(len(sP))])
sTrimF=faces_where(sF,lambda f: np.mean([sP[i,1] for i in f])>WAIST-0.03)
sMainF=[f for f in sF if f not in sTrimF]
# body: cut head
bpy.ops.object.select_all(action='DESELECT')
bmH=make_bm(H[:nb],Fq)
ycut=(keyj['neck01'][1]+keyj['head'][1])/2-0.0
geom=bmH.verts[:]+bmH.edges[:]+bmH.faces[:]
bmesh.ops.bisect_plane(bmH,geom=geom,plane_co=(0,ycut,0),plane_no=(0,1,0),clear_outer=True)
bd=[e for e in bmH.edges if e.is_boundary]
bmesh.ops.edgeloop_fill(bmH,edges=bd)
bmesh.ops.recalc_face_normals(bmH,faces=bmH.faces[:])
bodyme=bpy.data.meshes.new('body'); bmH.to_mesh(bodyme)
bodyob=bpy.data.objects.new('body',bodyme); bpy.context.collection.objects.link(bodyob)
bm_=bpy.data.materials.new('mannequin'); bm_.use_nodes=True; bodyme.materials.append(bm_)
for p in bodyme.polygons: p.use_smooth=True

TOPREF=neckY+0.02
KU=509.0
def uv_torso(p):
    th=math.atan2(p[0],p[2])
    if th<-math.pi/2: th+=2*math.pi
    return ((th+math.pi/2)/(2*math.pi),(p[1]-HEM)/(TOPREF-HEM))
def uv_sleeve(p):
    xs=200+KU*p[0]; ys=40+(TOPREF-p[1])/(TOPREF-HEM)*332
    return (xs/400.0,1-ys/410.0)
def uv_short(p):
    cx=0.0 if abs(p[0])<0.02 else math.copysign(0.09,p[0])
    xo=(p[0]-cx)*(1 if p[0]>=0 else -1)
    th=math.atan2(xo,p[2])
    return ((th-math.pi/2)/(2*math.pi)+0.5,(p[1]-SHORT_HEM)/(WAIST-SHORT_HEM))
def part(name,P,F_,sel,mat,uvfn,thick):
    if not sel: return None
    Pp_,Ff_=sub(P,F_,sel); ob=mk_obj(name,Pp_,Ff_,mat,thick=thick)
    if uvfn: set_uv(ob,uvfn)
    return ob
part('jersey',jP,jF,jerF,'jersey',uv_torso,0.0035)
part('sleeve',jP,jF,sleeveF,'sleeve',uv_sleeve,0.0035)
tj=part('trim_a',jP,jF,trimF,'trim',None,0.0045)
part('shorts',sP,sF,sMainF,'shorts',uv_short,0.0035)
part('trim_b',sP,sF,sTrimF,'trim',None,0.0045)
bpy.ops.export_scene.gltf(filepath=OUT,export_format='GLB',export_apply=False,export_yup=False,export_image_format='NONE',use_selection=False)
print('exported',OUT)
