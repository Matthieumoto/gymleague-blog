import os
import bpy,math,sys,json
from mathutils import Vector as V, Quaternion as Q
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
S=os.environ['MANNEQUIN_TRAVAIL'].rstrip('/')+'/'
b=bpy.data.objects['corps']; sc=bpy.context.scene
W=V((.262,-.013,.872)); HD=V((.13,-.16,-1)).normalized(); LX=(V((1,0,0))-HD*HD.x).normalized()
P=lambda u,v,w=0: W+HD*v+LX*u+V((0,-1,0))*w
SH=V((.185,.03,1.362)); EL=V((.222,.032,1.105)); lerp=lambda a,b,t:a+(b-a)*t
B=[('bassin',None,(0,.03,.93),(0,.045,1.0)),('lombes','bassin',(0,.045,1.0),(0,.04,1.16)),('thorax','lombes',(0,.04,1.16),(0,.035,1.43)),('cou','thorax',(0,.035,1.43),(0,.02,1.53)),('tete','cou',(0,.02,1.53),(0,.0,1.67))]
A=[('clav','thorax',(.025,.0,1.395),SH),('bras0','clav',SH,lerp(SH,EL,.45)),('bras1','bras0',lerp(SH,EL,.45),EL),
('av0','bras1',EL,lerp(EL,W,.28)),('av1','av0',lerp(EL,W,.28),lerp(EL,W,.55)),('av2','av1',lerp(EL,W,.55),lerp(EL,W,.8)),('av3','av2',lerp(EL,W,.8),W),
('main','av3',W,P(0,.088)),('doigt1','main',P(0,.088),P(0,.128)),('doigt2','doigt1',P(0,.128),P(0,.168)),
('pouce1','main',P(.018,.02,.004),P(.045,.055,.012)),('pouce2','pouce1',P(.045,.055,.012),P(.056,.108,.018)),
('cuisse','bassin',(.09,.01,.875),(.088,.01,.455)),('jambe','cuisse',(.088,.01,.455),(.085,.03,.075)),('pied','jambe',(.085,.03,.075),(.085,-.075,.018)),('orteils','pied',(.085,-.075,.018),(.09,-.12,.012))]
for s,x in(('G',1),('D',-1)):
    m=lambda p:(p[0]*x,p[1],p[2])
    for n,p,h,t in A: B.append((n+s,p if p in('thorax','bassin') else p+s,m(h),m(t)))
ar=bpy.data.armatures.new('squelette'); a=bpy.data.objects.new('squelette',ar); sc.collection.objects.link(a)
bpy.context.view_layer.objects.active=a; bpy.ops.object.mode_set(mode='EDIT')
for n,p,h,t in B:
    e=ar.edit_bones.new(n); e.head=h; e.tail=t; e.roll=0
    if p: e.parent=ar.edit_bones[p]
bpy.ops.object.mode_set(mode='OBJECT')
json.dump({n:{'parent':p,'tete':[round(h[0],5),round(h[2],5),round(-h[1],5)]} for n,p,h,t in B},open(S+'os.json','w'))
bpy.ops.object.select_all(action='DESELECT'); b.select_set(True); a.select_set(True); bpy.context.view_layer.objects.active=a
r=bpy.ops.object.parent_set(type='ARMATURE_AUTO'); print('poids',r)
nw=sum(1 for v in b.data.vertices if sum(g.weight for g in v.groups)<.5); print('sommets sans poids',nw,'/',len(b.data.vertices))
# interdits anatomiques + lissage
idx={g.index:g.name for g in b.vertex_groups}; me=b.data
import collections
adj=[[] for _ in me.vertices]
for e in me.edges: i,j=e.vertices; adj[i].append(j); adj[j].append(i)
w=[{idx[g.group]:g.weight for g in v.groups if g.weight>.004} for v in me.vertices]
for i,v in enumerate(me.vertices):
    x=v.co.x; bad='D' if x>.012 else 'G' if x<-.012 else None
    d=w[i]
    for n in list(d):
        if bad and n[-1]==bad: del d[n]
        elif v.co.z<1.0 and abs(x)<.17 and n.startswith(('bras','av','main','doigt','pouce','clav')): del d[n]
for it in range(7):
    nx=[]
    for i,d in enumerate(w):
        z=me.vertices[i].co; hand=abs(z.x)>.225 and z.z<.88
        if hand and it>1: nx.append(d); continue
        s=collections.defaultdict(float)
        for n,k in d.items(): s[n]+=k
        for j in adj[i]:
            for n,k in w[j].items(): s[n]+=k/len(adj[i])
        nx.append({n:k/2 for n,k in s.items()})
    w=nx
for g in b.vertex_groups: g.remove(range(len(me.vertices)))
for i,d in enumerate(w):
    t=sorted(d.items(),key=lambda q:-q[1])[:4]; s=sum(k for _,k in t) or 1
    if not t: t=[('bassin',1)]
    for n,k in t: b.vertex_groups[n].add([i],k/s,'REPLACE')
bpy.ops.wm.save_as_mainfile(filepath=S+'rig.blend')
bpy.ops.export_scene.gltf(filepath=S+'corps_brut.glb',export_format='GLB',export_skins=True,export_animations=False,export_texcoords=False,export_materials='EXPORT',export_def_bones=False,export_apply=False)
