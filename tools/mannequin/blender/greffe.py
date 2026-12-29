import os
# Garde les muscles d'origine et leur transfère les poids du corps lisse (rig.blend).
import bpy,re,math,sys,time,random
import numpy as np
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
S=os.environ['MANNEQUIN_TRAVAIL'].rstrip('/')+'/'
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'body.py')).read().split("src=[]")[0].split("sc=bpy.context.scene\n",1)[1].replace("sc=bpy","#sc=bpy"))
CIBLE=int(sys.argv[-1]) if sys.argv[-1].isdigit() else 150000
t0=time.time()
corps=bpy.data.objects['corps']; arm=bpy.data.objects['squelette']
avant=set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=os.environ['MANNEQUIN_SOURCE'])
neufs=[o for o in bpy.data.objects if o not in avant]
objs=[o for o in neufs if o.type=='MESH']
JETE=r'levator ani|pubo|iliococc|palatoph|styloph|geniogl|hyogl|intercostal|costarum|trochlea|longus c|transversus tho|superior rectus|inferior rectus|medial rectus|lateral rectus|superior oblique muscle|inferior oblique muscle|pterygoid|tendinous arch|psoas|iliacus|iliopsoas fascia|vastus intermedius'
dg=None
groupes={n:[[],[]] for n in names}
tot=0
VS=[];FS=[];LF=[];off=0
for o in objs:
    if re.search(JETE,o.name,re.I): continue
    d=o.modifiers.new('d','DECIMATE'); d.ratio=.24
dg=bpy.context.evaluated_depsgraph_get()
for o in objs:
    if not o.modifiers: continue
    e=o.evaluated_get(dg); me=e.to_mesh(); me.calc_loop_triangles()
    n=len(me.vertices); co=np.empty(n*3,'f'); me.vertices.foreach_get('co',co); co=co.reshape(-1,3)
    M=np.array(o.matrix_world); co=co@M[:3,:3].T+M[:3,3]
    tr=np.empty(len(me.loop_triangles)*3,'i'); me.loop_triangles.foreach_get('vertices',tr); tr=tr.reshape(-1,3)
    if np.linalg.det(M[:3,:3])<0: tr=tr[:,::-1]
    VS.append(co);FS.append(tr+off);LF+= [names.index(grp(o.name))]*len(tr); off+=n; e.to_mesh_clear()
co=np.concatenate(VS).astype(float); tr=np.concatenate(FS); lf=np.array(LF); print('allege',len(tr),round(time.time()-t0))
for o in neufs: bpy.data.objects.remove(o)
# faces visibles de l'extérieur
bvh=BVHTree.FromPolygons([tuple(p) for p in co],[tuple(int(i) for i in f) for f in tr])
dirs=[]
N=30
for i in range(N):
    z=1-2*(i+.5)/N; r=math.sqrt(1-z*z); a=i*2.399963; dirs.append(V((r*math.cos(a),r*math.sin(a),z)))
A,B_,C_=co[tr[:,0]],co[tr[:,1]],co[tr[:,2]]
nn=np.cross(B_-A,C_-A); nn/=np.linalg.norm(nn,axis=1)[:,None]+1e-12; ce=(A+B_+C_)/3
D=np.array(dirs); dots=nn@D.T; vis=np.zeros(len(tr),bool); rc=bvh.ray_cast
for i in range(len(tr)):
    c=V(ce[i]); n=V(nn[i])
    for j in np.argsort(-np.abs(dots[i]))[:18]:
        d=dirs[j]; s=1 if dots[i,j]>0 else -1
        if rc(c+n*(s*.0006)+d*.0004,d,3)[0] is None: vis[i]=True;break
for _ in range(3):
    v=np.zeros(len(co),bool); v[tr[vis].ravel()]=True; vis|=v[tr].any(axis=1)
print('visibles',vis.sum(),round(time.time()-t0))
tr=tr[vis]; lf=lf[vis]; m_=co[tr].mean(axis=1); lf[(lf==3)&(np.abs(m_[:,0])<.066-.03*np.clip((m_[:,2]-1.05)/.12,0,1))&(m_[:,2]<1.17)&(m_[:,1]>0)]=4
def objet(nom,co,tr,mats):
    u,inv=np.unique(tr,return_inverse=True); me=bpy.data.meshes.new(nom); me.from_pydata([tuple(p) for p in co[u]],[],[tuple(int(i) for i in f) for f in inv.reshape(-1,3)])
    o=bpy.data.objects.new(nom,me); bpy.context.scene.collection.objects.link(o)
    for n in names: me.materials.append(bpy.data.materials[n])
    me.polygons.foreach_set('material_index',mats); return o
o=objet('muscles',co,tr,lf.astype('i'))
bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active=o; o.select_set(True)
d=o.modifiers.new('d','DECIMATE'); d.ratio=min(1,CIBLE/len(tr)); bpy.ops.object.modifier_apply(modifier='d')
# calotte et noyau des mains et genoux : le corps lisse, légèrement rentré, seulement là où l'original est creux
cm=corps.data; co2=np.array([v.co-v.normal*.0035 for v in cm.vertices]); f2=np.array([p.vertices[:] for p in cm.polygons if len(p.vertices)==3])
ct=co2[f2].mean(axis=1); garde=((ct[:,2]>1.47)|((np.abs(ct[:,0])>.2)&(ct[:,2]<.89))|(ct[:,2]<.12)|((ct[:,2]>.36)&(ct[:,2]<.52)))
n=objet('noyau',co2,f2[garde],np.full(garde.sum(),14,'i'))
# visage : le noyau reste derrière les muscles du visage
for v in n.data.vertices:
    if v.co.z>1.47: k=min(1,max(0,(v.co.z-1.585)/.03)); f=.93+.07*k; v.co=V((v.co.x*f,(v.co.y-.012)*f+.014-.004*(1-k),(v.co.z-1.6)*(.95+.05*k)+1.6))
bpy.ops.object.select_all(action='DESELECT'); n.select_set(True); bpy.context.view_layer.objects.active=n
d=n.modifiers.new('d','DECIMATE'); d.ratio=.45; bpy.ops.object.modifier_apply(modifier='d')
# poids
kd=KDTree(len(cm.vertices)); gi={g.index:g.name for g in corps.vertex_groups}; w=[]
for i,v in enumerate(cm.vertices): kd.insert(v.co,i); w.append([(gi[g.group],g.weight) for g in v.groups])
kd.balance()
for q in(o,n):
    vg={g.name:q.vertex_groups.new(name=g.name) for g in corps.vertex_groups}
    for v in q.data.vertices:
        s={}
        for p,i,dist in kd.find_n(v.co,6):
            if v.co.x*p.x<0 and abs(v.co.x)>.004: continue
            k=1/(dist*dist+4e-6)
            for m,x in w[i]: s[m]=s.get(m,0)+k*x
        t=sorted(s.items(),key=lambda x:-x[1])[:4] or [('bassin',1)]; z=sum(x for _,x in t)
        for m,x in t: vg[m].add([v.index],x/z,'REPLACE')
    q.data.polygons.foreach_set('use_smooth',[True]*len(q.data.polygons))
    q.parent=arm; q.modifiers.new('a','ARMATURE').object=arm
bpy.data.objects.remove(corps)
m=bpy.data.materials.new('noyau'); n.data.materials.clear(); n.data.materials.append(m); n.data.polygons.foreach_set('material_index',[0]*len(n.data.polygons))
print('final',len(o.data.polygons),len(n.data.polygons),round(time.time()-t0))
bpy.ops.wm.save_as_mainfile(filepath=S+'greffe.blend')
bpy.ops.export_scene.gltf(filepath=S+'corps_brut.glb',export_format='GLB',export_skins=True,export_animations=False,export_texcoords=False,export_materials='EXPORT',export_apply=False)
