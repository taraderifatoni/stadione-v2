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
HEM=0.905; WAIST=0.92
kneeY=keyj['lowerleg01.L'][1]
SHORT_HEM=kneeY+0.13
SLV=0.175
SLV_L=float(np.linalg.norm(keyj['wrist.L']-keyj['upperarm01.L']))-0.035
def topY(px,pz,front=True):
    f=smooth(-0.005,0.05,pz)*(1-smooth(0.035,0.1,abs(px)))  # frontness near the centre line
    return neckY+0.018-0.036*f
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
sleeveV=isarm&(tarm<=SLV_L+0.06)&(y>0.8)
tp=np.array([topY(x[i],z[i]) for i in range(nb)])
torsoV=(~isarm)&(y>=HEM-0.06)&(y<=tp+0.05)
shirtV=sleeveV|torsoV
shortsV=(~isarm)&(y>=SHORT_HEM-0.06)&(y<=WAIST+0.04)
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
    yy=H[idx,1]; d=0.022+0.022*smooth(1.32,1.05,yy)+0.004*smooth(1.0,0.9,yy)
    arm=isarm[idx]
    d=np.where(arm,0.018+0.012*smooth(SLV_L-0.12,SLV_L,tarm[idx]),d)
    return d
def wj(idx):
    yy=H[idx,1]; w=0.1+0.5*smooth(1.42,1.2,yy)
    return np.where(isarm[idx],0.18,w)
def ds(idx):
    yy=H[idx,1]; return 0.024+0.05*smooth(SHORT_HEM+0.30,SHORT_HEM-0.04,yy)+0.004*smooth(0.9,WAIST,yy)
def ws(idx): return np.full(len(idx),0.45)

print('fit shorts...')
sidx,sP,sF=fit(shortsV,ds,ws,0.005,[])
# add shorts to BVH for jersey clearance
bmS=make_bm(sP,sF); shortsBVH=BVHTree.FromBMesh(bmS)
JOG_HEM=0.15
jogV=(~isarm)&(y>=JOG_HEM-0.06)&(y<=WAIST+0.04)
def dg(idx):
    yy=H[idx,1]; return 0.014+0.05*smooth(0.22,0.62,yy)+0.01*smooth(0.85,WAIST,yy)
gidx,gP,gF=fit(jogV,dg,ws,0.009,[],iters=24)
bmG=make_bm(gP,gF); joggerBVH=BVHTree.FromBMesh(bmG)
print('fit jersey...')
jidx,jP,jF=fit(shirtV,dj,wj,0.007,[shortsBVH,joggerBVH])


# straight "ring" body: below the chest the jersey keeps the chest silhouette (no pinch at the waist)
selc=(~isarm)&(y>1.22)&(y<1.32)
zc=float(np.mean(z[(~isarm)&(y>1.0)&(y<1.4)]))
ax_=float(np.abs(x[selc]).max())+0.02
zf=float(z[selc].max()-zc)+0.03; zb=float(zc-z[selc].min())+0.03
print('RING',ax_,zf,zb)
for k in range(len(jidx)):
    gi=jidx[k]
    if isarm[gi]: continue
    s_=float(smooth(1.34,1.16,jP[k,1]))
    if s_<=0: continue
    dx=jP[k,0]; dz=jP[k,2]-zc; r=math.hypot(dx,dz)
    if r<1e-6: continue
    ux,uz=dx/r,dz/r; b=zf if uz>0 else zb
    R=1.0/math.sqrt((ux/ax_)**2+(uz/b)**2)
    R*=1-0.12*float(smooth(1.25,1.0,jP[k,1]))+0.07*float(smooth(1.0,0.9,jP[k,1]))
    if uz>0: R*=1-0.11*float(smooth(1.22,1.0,jP[k,1]))*uz
    if R>r:
        r2=r+(R-r)*s_
        jP[k,0]=ux*r2; jP[k,2]=zc+uz*r2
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
jamp=0.004*smooth(1.25,1.0,jP[:,1])+0.0015
jamp=np.where(isarm[jidx],0.0018,jamp)
jP=add_folds(jP,jF,jamp,0.3)
samp=0.005*smooth(SHORT_HEM+0.25,SHORT_HEM,sP[:,1])+0.001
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
jP=final_clear(jP,[shortsBVH,joggerBVH],0.012)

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
def sub(P,F_,sel):
    used=sorted({i for f in sel for i in f}); m={v:k for k,v in enumerate(used)}
    return P[used],[[m[i] for i in f] for f in sel]
isleeve=isarm[jidx]
band=0.03
sleeveF=[f for f in jF if sum(isleeve[i] for i in f)*2>=len(f)]
jerF=[f for f in jF if sum(isleeve[i] for i in f)*2<len(f)]
def geom_of(bm): return bm.verts[:]+bm.edges[:]+bm.faces[:]
def cut(bm,co,no,outer=False,inner=False,geom=None):
    bmesh.ops.bisect_plane(bm,geom=geom if geom is not None else geom_of(bm),plane_co=co,plane_no=no,clear_outer=outer,clear_inner=inner)
def warp(bm,sgn):
    for v in bm.verts: v.co.y+=sgn*(topY(v.co.x,v.co.z)-neckY)
def bm_parts(bm,pred):
    """-> (points, faces_main, faces_trim) from bmesh after cuts; pred(face_center)->bool for trim."""
    bm.verts.ensure_lookup_table(); bm.faces.ensure_lookup_table()
    P=np.array([tuple(v.co) for v in bm.verts]); main=[];trim=[]
    for f in bm.faces:
        idx=[v.index for v in f.verts]
        (trim if pred(np.array(f.calc_center_median())) else main).append(idx)
    return P,main,trim
# torso
Pt,Ft=sub(jP,jF,jerF); bmT=make_bm(Pt,Ft); bmesh.ops.remove_doubles(bmT,verts=bmT.verts[:],dist=0.004)
warp(bmT,-1); cut(bmT,(0,neckY,0),(0,1,0),outer=True); cut(bmT,(0,neckY-band,0),(0,1,0)); warp(bmT,+1)
cut(bmT,(0,HEM,0),(0,1,0),inner=True)
PT,TmainF,TtrimF=bm_parts(bmT,lambda c: c[1]>topY(c[0],c[2])-band+1e-4)
zipF=[f for f in TmainF if abs(np.mean(PT[f][:,0]))<0.02 and np.mean(PT[f][:,2])>0.0]
# sleeves (short and long come from the same fitted long-sleeve cloth)
Ps,Fs=sub(jP,jF,sleeveF)
def make_sleeve(L):
    bm=make_bm(Ps,Fs)
    for sgn,(Sj,Wj) in ((1,(S_L,W_L)),(-1,(S_R,W_R))):
        ax=(Wj-Sj)/np.linalg.norm(Wj-Sj)
        fs=[f for f in bm.faces if sgn*f.calc_center_median().x>0]
        g_=list(fs)+list({e for f in fs for e in f.edges})+list({v for f in fs for v in f.verts})
        cut(bm,tuple(Sj+ax*L),tuple(ax),outer=True,geom=g_)
        fs=[f for f in bm.faces if sgn*f.calc_center_median().x>0]
        g_=list(fs)+list({e for f in fs for e in f.edges})+list({v for f in fs for v in f.verts})
        cut(bm,tuple(Sj+ax*(L-band)),tuple(ax),geom=g_)
    def pred(c):
        Sj,Wj=(S_L,W_L) if c[0]>=0 else (S_R,W_R); ax=(Wj-Sj)/np.linalg.norm(Wj-Sj)
        return np.dot(c-Sj,ax)>L-band+1e-4
    return bm_parts(bm,pred)
PS,SmainF,SCtrimF=make_sleeve(SLV)
PSL,SLmainF,SLtrimF=make_sleeve(SLV_L)
# shorts
Pq,Fq2=sub(sP,sF,sF); bmQ=make_bm(Pq,Fq2); bmesh.ops.remove_doubles(bmQ,verts=bmQ.verts[:],dist=0.004)
cut(bmQ,(0,WAIST,0),(0,1,0),outer=True); cut(bmQ,(0,WAIST-band,0),(0,1,0)); cut(bmQ,(0,SHORT_HEM,0),(0,1,0),inner=True)
PQ,QmainF,QtrimF=bm_parts(bmQ,lambda c: c[1]>WAIST-band+1e-4)
Pg,Fg=sub(gP,gF,gF); bmJ=make_bm(Pg,Fg); bmesh.ops.remove_doubles(bmJ,verts=bmJ.verts[:],dist=0.004)
cut(bmJ,(0,WAIST,0),(0,1,0),outer=True); cut(bmJ,(0,WAIST-band,0),(0,1,0)); cut(bmJ,(0,JOG_HEM,0),(0,1,0),inner=True); cut(bmJ,(0,JOG_HEM+0.05,0),(0,1,0))
PJ,JmainF,JtrimF=bm_parts(bmJ,lambda c: c[1]>WAIST-band+1e-4 or c[1]<JOG_HEM+0.05-1e-4)
# body: cut head
bpy.ops.object.select_all(action='DESELECT')
bmH=make_bm(H[:nb],Fq)
ycut=neckY+0.026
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
    r=float(np.clip(p[0]/0.205,-1,1))
    u=0.25+0.25*r if p[2]>=0 else 0.75-0.25*r
    return (u,(p[1]-HEM)/(TOPREF-HEM))
def uv_sleeve(p):
    xs=200+KU*p[0]; ys=40+(TOPREF-p[1])/(TOPREF-HEM)*332
    return (xs/400.0,1-ys/410.0)
def uv_short(p):
    cx=0.0 if abs(p[0])<0.02 else math.copysign(0.09,p[0])
    xo=(p[0]-cx)*(1 if p[0]>=0 else -1)
    th=math.atan2(xo,p[2])
    return ((th-math.pi/2)/(2*math.pi)+0.5,(p[1]-SHORT_HEM)/(WAIST-SHORT_HEM))
def part(name,P,faces,mat,uvfn,thick):
    if not faces: return None
    used=sorted({i for f in faces for i in f}); m={v:k for k,v in enumerate(used)}
    ob=mk_obj(name,P[used],[[m[i] for i in f] for f in faces],mat,thick=thick)
    if uvfn: set_uv(ob,uvfn)
    return ob
part('jersey',PT,TmainF,'jersey',uv_torso,0.0035)
part('sleeve',PS,SmainF,'sleeve',uv_sleeve,0.0035)
part('trim_a',PT,TtrimF,'trim',None,0.0045)
if zipF:
    zu=sorted({i for f in zipF for i in f}); zm={v:k for k,v in enumerate(zu)}
    ZP=PT[zu].copy()
    for k in range(len(ZP)):
        d_=np.array([ZP[k,0],0,ZP[k,2]-zc]); n_=np.linalg.norm(d_)
        if n_>1e-6: ZP[k]+=d_/n_*0.004
        ZP[k,0]=float(np.clip(ZP[k,0],-0.005,0.005))
    part('zip',ZP,[[zm[i] for i in f] for f in zipF],'trim',None,0.003)
part('trim_c',PS,SCtrimF,'trim',None,0.0045)
part('sleeve_long',PSL,SLmainF,'sleeve',uv_sleeve,0.0035)
part('trim_e',PSL,SLtrimF,'trim',None,0.0045)
part('shorts',PQ,QmainF,'shorts',uv_short,0.0035)
part('trim_b',PQ,QtrimF,'trim',None,0.0045)
def uv_jog(p):
    u,_=uv_short(p); return (u,(p[1]-JOG_HEM)/(WAIST-JOG_HEM))
part('jogger',PJ,JmainF,'shorts',uv_jog,0.0035)
part('trim_d',PJ,JtrimF,'trim',None,0.0045)
bpy.ops.export_scene.gltf(filepath=OUT,export_format='GLB',export_apply=False,export_yup=False,export_image_format='NONE',use_selection=False)
print('exported',OUT)
