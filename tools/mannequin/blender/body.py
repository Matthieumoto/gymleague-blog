import os
import bpy,bmesh,re,math,sys,time
from mathutils import Vector as V, Matrix
from mathutils.kdtree import KDTree
S=os.environ['MANNEQUIN_TRAVAIL'].rstrip('/')+'/'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.environ['MANNEQUIN_SOURCE'])
sc=bpy.context.scene
R=[('pectoraux',r'pectoralis'),('epaules',r'deltoid'),('trapeze',r'trapezius|levator scapulae'),
('dos',r'latissimus|rhomboid|infraspinatus|supraspinatus|subscapularis|teres (major|minor)'),
('lombaires',r'iliocostalis|longissimus|spinalis thor|quadratus lumborum'),
('biceps',r'biceps brachii|brachialis muscle|coracobrachialis'),('triceps',r'triceps brachii|anconeus'),
('avant-bras',r'brachioradialis|carpi|pronator|supinator|palmaris|extensor (digitorum\.|digitorum$|digiti|indicis|pollicis)|flexor (digitorum (superf|prof)|pollicis)|digitorum superficialis|common flexor|extensor digitorum and'),
('abdos',r'abdominal oblique|rectus abdominis|pyramidalis|transversus abd|serratus anterior'),
('fessiers',r'gluteus|tensor fasciae'),
('quadriceps',r'vastus|rectus femoris|sartorius'),
('ischios',r'biceps femoris|semitend|semimembr'),
('adducteurs',r'adductor|gracilis|pectineus'),
('mollets',r'gastrocnemius|soleus|plantaris|popliteus')]
def grp(n):
    n=n.lower()
    if re.search(r'foot|hallucis|fibularis|tibialis',n): return 'neutre'
    for g,p in R:
        if re.search(p,n): return g
    return 'neutre'
names=[g for g,_ in R]+['neutre']
src=[]
objs=[o for o in bpy.data.objects if o.type=='MESH']
pts=[];lab=[]
bm=bmesh.new()
for o in objs:
    g=names.index(grp(o.name)); M=o.matrix_world
    if re.search(r'levator ani|pubo|iliococc|palatoph|styloph|geniogl|hyogl|intercostal|costarum|rectus muscle|oblique muscle|trochlea|longus c|scalenus|transversus tho',o.name,re.I) and 'abdominal' not in o.name: continue
    vs=[M@v.co for v in o.data.vertices]
    n0=[]
    hand=lambda p: abs(p.x)>.2 and p.z<.868
    for p in vs:
        n0.append(bm.verts.new(p))
        if not hand(p): pts.append(p);lab.append(g)
    for f in o.data.polygons:
        i=list(f.vertices)
        if any(hand(vs[k]) for k in i) or sum(vs[k].z for k in i)/len(i)>1.53-.35*max(0,sum(vs[k].y for k in i)/len(i)-.0): continue
        try: bm.faces.new([n0[k] for k in i])
        except ValueError: pass
bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS')
bmM=bm; bm=bmesh.new()
def caps(a,b,r1,r2):
    a,b=V(a),V(b); d=b-a; q=d.to_track_quat('Z','Y').to_matrix().to_4x4()
    bmesh.ops.create_cone(bm,cap_ends=True,segments=20,radius1=r1,radius2=r2,depth=d.length,matrix=Matrix.Translation((a+b)/2)@q)
    for p,r in((a,r1),(b,r2)): bmesh.ops.create_uvsphere(bm,u_segments=16,v_segments=10,radius=r,matrix=Matrix.Translation(p))
def ell(c,r): bmesh.ops.create_uvsphere(bm,u_segments=32,v_segments=20,radius=1,matrix=Matrix.Translation(c)@Matrix.Diagonal((*r,1)))
# noyau interne : comble les vides entre les muscles
ell((0,.012,1.602),(.074,.095,.088)); caps((0,.038,1.40),(0,.028,1.56),.05,.05)
ell((0,-.028,1.56),(.058,.058,.066)); ell((0,-.05,1.512),(.036,.034,.026)); caps((0,-.082,1.585),(0,-.093,1.557),.007,.011)
for q in(1,-1): ell((q*.074,.012,1.575),(.009,.017,.028)); caps((q*.03,-.02,1.5),(q*.05,.01,1.535),.026,.026)
ell((0,.0,1.25),(.128,.1,.17)); [ell((q*.062,-.047,1.2),(.056,.045,.07)) for q in(1,-1)]; caps((0,-.005,1.41),(0,-.012,1.5),.036,.036); ell((0,-.018,1.06),(.108,.088,.19)); ell((0,.02,.92),(.12,.08,.1))
W=V((.262,-.013,.872)); HD=V((.13,-.16,-1)).normalized(); LX=(V((1,0,0))-HD*HD.x).normalized()
import json
hand={}
for s in(1,-1):
    m=lambda p:(p[0]*s,p[1],p[2])
    caps(m((.185,.03,1.35)),m((.222,.032,1.105)),.025,.024); caps(m((.222,.032,1.105)),m(W),.024,.018)
    caps(m((.09,.01,.87)),m((.088,.012,.46)),.04,.036); caps(m((.088,.004,.485)),m((.088,.004,.44)),.036,.03)
    caps(m((.088,.02,.45)),m((.085,.03,.09)),.024,.022)
    caps(m((.085,.045,.04)),m((.085,.05,.035)),.028,.028)
    for i in range(5): 
        x=.072+i*.013; caps(m((.083+(i-2)*.004,.02,.05)),m((x+.006,-.075+i*.006,.017)),.018,.012)
        caps(m((x+.006,-.075+i*.006,.015)),m((x+.008,-.118+i*.009,.011)),.011 if i else .013,.009 if i else .011)
    # main
    P=lambda u,v,w=0: m(W+HD*v+LX*u+V((0,-1,0))*w)
    for i,u in enumerate((.031,.0105,-.0105,-.030)):
        caps(P(u*.55,.0),P(u,.088),.0145,.0125)
        L=(.078,.086,.08,.064)[i]
        caps(P(u,.088),P(u*1.03,.088+L*.5),.0108,.0095); caps(P(u*1.03,.088+L*.5),P(u*1.03,.088+L),.0095,.0078)
    caps(P(.018,.02,.004),P(.045,.055,.012),.015,.0125); caps(P(.045,.055,.012),P(.056,.108,.018),.0118,.0095)
tmp=bpy.data.meshes.new('tmp'); bm.to_mesh(tmp); bm.free(); bmM.from_mesh(tmp)
me=bpy.data.meshes.new('corps'); bmM.to_mesh(me); bmM.free()
b=bpy.data.objects.new('corps',me); sc.collection.objects.link(b)
for o in objs: bpy.data.objects.remove(o)
for o in [o for o in bpy.data.objects if o!=b]: bpy.data.objects.remove(o)
bpy.context.view_layer.objects.active=b; b.select_set(True)
t=time.time()
me.remesh_voxel_size=.0032; me.use_remesh_preserve_volume=False; bpy.ops.object.voxel_remesh(); print('remesh',len(me.polygons),time.time()-t)
me=b.data
bm=bmesh.new(); bm.from_mesh(me); seen=set(); best=[]
for v in bm.verts:
    if v.index in seen: continue
    st=[v];seen.add(v.index);c=[]
    while st:
        x=st.pop();c.append(x)
        for e in x.link_edges:
            y=e.other_vert(x)
            if y.index not in seen: seen.add(y.index);st.append(y)
    if len(c)>len(best): best=c
k=set(best); print('coques: garde',len(k),'sur',len(bm.verts))
bmesh.ops.delete(bm,geom=[v for v in bm.verts if v not in k],context='VERTS')
for _ in range(2): bmesh.ops.smooth_vert(bm,verts=bm.verts,factor=.4,use_axis_x=True,use_axis_y=True,use_axis_z=True)
bm.to_mesh(me); bm.free()
d=b.modifiers.new('d','DECIMATE'); d.ratio=min(1,64000/(2*len(me.polygons))); d.use_symmetry=True; d.symmetry_axis='X'
bpy.ops.object.modifier_apply(modifier='d'); me=b.data; print('final',len(me.polygons),len(me.vertices))
kd=KDTree(len(pts))
for i,p in enumerate(pts): kd.insert(p,i)
kd.balance()
from collections import Counter
fl=[]
for f in me.polygons:
    c=f.center
    if abs(c.x)>.2 and c.z<.875: fl.append(14);continue
    if c.z>1.5-.4*max(0,c.y) or c.z<.1: fl.append(14);continue
    n=Counter(lab[i] for _,i,_ in kd.find_n(c+f.normal*.002,7)).most_common(1)[0][0]
    if n==3 and abs(c.x)<.062 and c.z<1.13 and c.y>0: n=4
    fl.append(n)
# lissage des frontières
nb={}
for f in me.polygons:
    for e in f.edge_keys: nb.setdefault(e,[]).append(f.index)
adj=[[] for _ in fl]
for e,fs in nb.items():
    for i in fs: adj[i]+= [j for j in fs if j!=i]
for _ in range(6):
    nf=fl[:]
    for i,a in enumerate(adj):
        c=Counter(fl[j] for j in a).most_common(1)
        if c and c[0][1]>=2: nf[i]=c[0][0]
    fl=nf
for n in names: me.materials.append(bpy.data.materials.new(n))
for f,l in zip(me.polygons,fl): f.material_index=l; f.use_smooth=True
print(Counter(names[l] for l in fl))
bpy.ops.wm.save_as_mainfile(filepath=S+'corps.blend')
