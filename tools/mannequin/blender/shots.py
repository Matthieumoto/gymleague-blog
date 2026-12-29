import bpy,math
C={'pectoraux':(.8,.2,.2),'epaules':(.9,.5,.1),'trapeze':(.5,.3,.8),'dos':(.2,.4,.8),'lombaires':(.8,.7,.1),'biceps':(.2,.7,.3),'triceps':(.8,.3,.6),'avant-bras':(.3,.7,.8),'abdos':(.7,.7,.4),'fessiers':(.8,.4,.3),'quadriceps':(.3,.5,.3),'ischios':(.5,.2,.4),'adducteurs':(.4,.4,.8),'mollets':(.1,.6,.6),'neutre':(.5,.5,.5)}
def shot(path,views,ctr,scale,res=(600,1000)):
    sc=bpy.context.scene; sc.render.engine='BLENDER_WORKBENCH'; sh=sc.display.shading; sh.light='STUDIO'; sh.color_type='MATERIAL'; sh.show_cavity=True
    for m in bpy.data.materials:
        if m.name in C: m.diffuse_color=(*C[m.name],1)
    sc.render.resolution_x,sc.render.resolution_y=res
    cam=bpy.data.objects.get('cam') or bpy.data.objects.new('cam',bpy.data.cameras.new('cam'))
    if cam.name not in sc.collection.objects: sc.collection.objects.link(cam)
    sc.camera=cam; cam.data.type='ORTHO'; cam.data.ortho_scale=scale
    from mathutils import Vector as V
    for n,(az,el) in views.items():
        a,e=math.radians(az),math.radians(el); d=V((math.sin(a)*math.cos(e),-math.cos(a)*math.cos(e),math.sin(e)))
        cam.location=V(ctr)+d*6; cam.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler()
        sc.render.filepath=f'{path}_{n}.png'; bpy.ops.render.render(write_still=True)
