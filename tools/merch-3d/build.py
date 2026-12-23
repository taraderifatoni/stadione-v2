# Build a headless male mannequin + jersey + shorts from MakeHuman (CC0) base mesh with bpy.
import sys, json, math, re, numpy as np, bpy, bmesh
bpy.ops.wm.read_factory_settings(use_empty=True)
from mathutils import Vector
from mathutils.bvhtree import BVHTree
DATA='/tmp/mh/mhrepo/makehuman-master/makehuman/data'
OUT=sys.argv[sys.argv.index('--')+1]
# ---- parse base.obj
V=[];F=[];grp=None
for ln in open(DATA+'/3dobjs/base.obj'):
    if ln.startswith('v '): V.append([float(x) for x in ln.split()[1:4]])
    elif ln.startswith('g '): grp=ln.split()[1]
    elif ln.startswith('f ') and grp=='body': F.append([int(t.split('/')[0])-1 for t in ln.split()[1:]])
V=np.array(V)
def target(path,w):
    global V
    for ln in open(DATA+'/targets/'+path):
        if ln[0]=='#' or not ln.strip(): continue
        a=ln.split(); V[int(a[0])]+=w*np.array([float(a[1]),float(a[2]),float(a[3])])
M='macrodetails/'
target(M+'universal-male-young-averagemuscle-averageweight.target',1.0)
target(M+'universal-male-young-maxmuscle-averageweight.target',0.9)
target(M+'height/male-young-averagemuscle-averageweight-maxheight.target',0.35)

for t,w in [('torso/torso-vshape-incr.target',1.0),('torso/torso-muscle-dorsi-incr.target',1.0),('torso/torso-muscle-pectoral-incr.target',0.9),('torso/torso-scale-horiz-incr.target',0.35),('stomach/stomach-pregnant-decr.target',1.0),('stomach/stomach-tone-incr.target',1.0),('torso/torso-scale-depth-decr.target',0.3)]:
    target(t,w)
for sd in ('l','r'):
    for t,w in [('upperarm-muscle-incr',1.0),('upperarm-shoulder-muscle-incr',1.0),('lowerarm-muscle-incr',0.6),('upperleg-muscle-incr',0.6),('lowerleg-muscle-incr',0.6)]:
        target('armslegs/%s-%s.target'%(sd,t),w)
nb=max(max(f) for f in F)+1
# ---- skeleton + weights
sk=json.load(open(DATA+'/rigs/default.mhskel')); wt=json.load(open(DATA+'/rigs/default_weights.mhw'))['weights']
J={k:V[v].mean(axis=0) for k,v in sk['joints'].items()}
bones=sk['bones']
def head(b): return J[bones[b]['head']]
def tail(b): return J[bones[b]['tail']]
def rot(axis,a):
    c,s=math.cos(a),math.sin(a); x,y,z=axis
    return np.array([[c+x*x*(1-c),x*y*(1-c)-z*s,x*z*(1-c)+y*s],[y*x*(1-c)+z*s,c+y*y*(1-c),y*z*(1-c)-x*s],[z*x*(1-c)-y*s,z*y*(1-c)+x*s,c+z*z*(1-c)]])
side=lambda b: 1 if head('upperarm01.L')[0]>0 else -1
sgn=1 if head('upperarm01.L')[0]>0 else -1  # +x side for .L
POSE={}
for sd,sx in (('L',sgn),('R',-sgn)):
    POSE['upperarm01.'+sd]=((0,0,1),-sx*math.radians(24))
    POSE['lowerarm01.'+sd]=((1,0,0),math.radians(44))
    POSE['upperleg01.'+sd]=((0,0,1),-sx*math.radians(6))
Mats={}
def mat_of(b):
    if b in Mats: return Mats[b]
    h=head(b); A=np.eye(4)
    if b in POSE:
        R=np.eye(4); R[:3,:3]=rot(*POSE[b]); T1=np.eye(4); T1[:3,3]=h; T2=np.eye(4); T2[:3,3]=-h; A=T1@R@T2
    p=bones[b]['parent']
    Mats[b]=(mat_of(p) if p else np.eye(4))@A
    return Mats[b]
acc=np.zeros((nb,3)); tw=np.zeros(nb); P0=V[:nb]
for b,lst in wt.items():
    m=mat_of(b)
    for v,w in lst:
        if v<nb: acc[v]+=w*(m[:3,:3]@P0[v]+m[:3,3]); tw[v]+=w
tw[tw==0]=1
Pp=acc/tw[:,None]
armscore=np.zeros(nb)
for b,lst in wt.items():
    if re.match(r'(upperarm|lowerarm|wrist|metacarpal|finger|shoulder01)',b):
        for v,w in lst:
            if v<nb: armscore[v]+=w
armscore=np.clip(armscore/np.maximum(tw,1e-6),0,1)
# posed key joints
def posed(name): 
    h=J[bones[name]['head']]; m=mat_of(name); return m[:3,:3]@h+m[:3,3]
S=0.1  # decimetre -> metre
H=Pp*S
ymin=H[:,1].min(); H[:,1]-=ymin
sc=1.0
print('height',H[:,1].max(), 'zrange',H[:,2].min(),H[:,2].max(),'xrange',H[:,0].min(),H[:,0].max())
def pj(name): 
    p=posed(name)*S; p[1]-=ymin; return p
keyj={k:pj(k) for k in ['spine01','spine02','spine03','spine05','neck01','head','upperarm01.L','lowerarm01.L','wrist.L','upperleg01.L','lowerleg01.L','upperarm01.R','wrist.R']}
for k,v in keyj.items(): print(k,np.round(v,3))

sc=1.79/H[:,1].max()
H*=sc
keyj={k:v*sc for k,v in keyj.items()}
print('scaled height',H[:,1].max())
for k in ['upperleg01.L','lowerleg01.L','lowerarm01.L']: print(k,np.round(pj(k)*sc,3))
exec(open('/tmp/mhb/garments.py').read())
