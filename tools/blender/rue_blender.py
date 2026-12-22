"""Passage du maillage de la rue vers Blender : objets, matières de contrôle, réglage de Cycles."""
import math

import bpy
import numpy as np
from mathutils import Matrix

from rue_commun import CARROSSERIE, COUCHES, FENETRE, GLACE, LAMPE, PHARE, VITRINE

# (u, v, w) -> Blender : u à droite, w vers la caméra (-y de Blender), v en haut.
VERS_BLENDER = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)


def b(p):
    return VERS_BLENDER @ np.asarray(p, float)


def vide():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def objet(nom, t, faces, uv1=None, matieres=None, rangs=None):
    """Objet Blender à partir des tableaux du maillage, limité aux faces données."""
    ids = np.array([i for f in faces for i in f])
    pos = t['p'][ids] @ VERS_BLENDER.T
    tailles = np.array([len(f) for f in faces])
    departs = np.concatenate(([0], np.cumsum(tailles)[:-1]))
    me = bpy.data.meshes.new(nom)
    me.vertices.add(len(ids))
    me.vertices.foreach_set('co', pos.ravel())
    me.loops.add(len(ids))
    me.loops.foreach_set('vertex_index', np.arange(len(ids)))
    me.polygons.add(len(faces))
    me.polygons.foreach_set('loop_start', departs)
    me.uv_layers.new(name='UV0').data.foreach_set('uv', t['uv'][ids].ravel())
    if uv1 is not None:
        c1 = me.uv_layers.new(name='UV1')
        c1.data.foreach_set('uv', uv1.ravel())
        me.uv_layers.active, c1.active_render = c1, True      # la cuisson écrit dans le jeu d'UV actif
    c = me.color_attributes.new('teinte', 'FLOAT_COLOR', 'CORNER')
    c.data.foreach_set('color', np.concatenate((t['teinte'][ids], np.ones((len(ids), 1))), 1).ravel())
    for m in matieres or []:
        me.materials.append(m)
    if rangs is not None:
        me.polygons.foreach_set('material_index', rangs)
    me.update()
    me.validate(clean_customdata=False)
    me.polygons.foreach_set('use_smooth', np.ones(len(faces), bool))
    me.normals_split_custom_set((t['n'][ids] @ VERS_BLENDER.T).tolist())
    o = bpy.data.objects.new(nom, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def cycles(echantillons=128):
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    try:
        p = bpy.context.preferences.addons['cycles'].preferences
        p.compute_device_type = 'METAL'
        p.get_devices()
        for d in p.devices:
            d.use = d.type != 'CPU'
        s.cycles.device = 'GPU'
    except (TypeError, KeyError, AttributeError) as e:
        print('Calcul sur le processeur :', e)
    s.cycles.samples = echantillons
    return s


def matiere(nom, bande=None):
    """Matière de contrôle : teinte par sommet, multipliée par la couche de texture si `bande` est donnée (images chargées)."""
    m = bpy.data.materials.new(nom)
    nt = m.node_tree
    p = nt.nodes['Principled BSDF']
    a = nt.nodes.new('ShaderNodeVertexColor')
    a.layer_name = 'teinte'
    sortie = a.outputs['Color']
    if bande:
        i, x = nt.nodes.new('ShaderNodeTexImage'), nt.nodes.new('ShaderNodeMix')
        i.image = bande
        x.data_type, x.blend_type = 'RGBA', 'MULTIPLY'
        x.inputs['Factor'].default_value = 1
        nt.links.new(i.outputs['Color'], x.inputs[6])
        nt.links.new(sortie, x.inputs[7])
        g = nt.nodes.new('ShaderNodeMix')
        g.data_type, g.blend_type = 'RGBA', 'MULTIPLY'
        g.inputs['Factor'].default_value = 1
        g.inputs[7].default_value = (1 / .45,) * 3 + (1,)
        nt.links.new(x.outputs[2], g.inputs[6])
        sortie = g.outputs[2]
    nt.links.new(sortie, p.inputs['Base Color'])
    p.inputs['Roughness'].default_value = .8
    return m


def apercu(t, faces, couches, nom='apercu', decoupes=None):
    """Objet de contrôle avec une matière par couche et par genre. couches : dossier des images de couche, c00.png à c09.png."""
    cles, rangs, mats = {}, [], []
    for f in faces:
        c, g = int(t['mat'][f[0]][0]), int(t['mat'][f[0]][1])
        if (c, g) not in cles:
            cles[(c, g)] = len(mats)
            img = decoupes or bpy.data.images.load(f'{couches}/c{c:02d}.png', check_existing=True)
            m = matiere(f'{COUCHES[c]}-{g}', None if g in (FENETRE, VITRINE, GLACE, CARROSSERIE, LAMPE) else img)
            p = m.node_tree.nodes['Principled BSDF']
            if g in (FENETRE, VITRINE, GLACE):
                p.inputs['Roughness'].default_value = .04
                for l in list(p.inputs['Base Color'].links):
                    m.node_tree.links.remove(l)
                p.inputs['Base Color'].default_value = (.02, .022, .025, 1)
            if g in (CARROSSERIE, PHARE):
                p.inputs['Roughness'].default_value, p.inputs['Coat Weight'].default_value = .4, 1
            if decoupes:
                i = next(n for n in m.node_tree.nodes if n.type == 'TEX_IMAGE')
                m.node_tree.links.new(i.outputs['Alpha'], p.inputs['Alpha'])
            mats.append(m)
        rangs.append(cles[(c, g)])
    return objet(nom, t, faces, None, mats, np.array(rangs))


def ciel(hdr=None, force=1.0, couleur=(1, 1, 1)):
    w = bpy.data.worlds.new('ciel')
    bpy.context.scene.world = w
    f = w.node_tree.nodes['Background']
    f.inputs['Strength'].default_value = force
    f.inputs['Color'].default_value = (*couleur, 1)
    if hdr:
        e = w.node_tree.nodes.new('ShaderNodeTexEnvironment')
        e.image = bpy.data.images.load(str(hdr))
        w.node_tree.links.new(e.outputs['Color'], f.inputs['Color'])
    return w


def lampe(genre, nom, energie, couleur=(1, 1, 1), **o):
    l = bpy.data.lights.new(nom, genre)
    l.energy, l.color = energie, couleur
    for k, v in o.items():
        setattr(l, k, v)
    q = bpy.data.objects.new(nom, l)
    bpy.context.scene.collection.objects.link(q)
    return q


def vise(o, depuis, vers):
    """Place une caméra ou une lampe : axe -z local vers la cible."""
    p, c = b(depuis), b(vers)
    z = (p - c) / np.linalg.norm(p - c)
    x = np.cross((0, 0, 1), z)
    x /= np.linalg.norm(x)
    y = np.cross(z, x)
    o.matrix_world = Matrix(((x[0], y[0], z[0], p[0]), (x[1], y[1], z[1], p[1]), (x[2], y[2], z[2], p[2]), (0, 0, 0, 1)))


def photo(sortie, depuis, vers, champ=70, taille=(1280, 720)):
    s = bpy.context.scene
    c = bpy.data.objects.new('vue', bpy.data.cameras.new('vue'))
    s.collection.objects.link(c)
    c.data.sensor_fit = 'VERTICAL'
    c.data.angle = math.radians(champ)
    c.data.clip_start = .02
    vise(c, depuis, vers)
    s.camera = c
    s.render.resolution_x, s.render.resolution_y = taille
    s.cycles.use_denoising = True
    s.render.filepath = str(sortie)
    bpy.ops.render.render(write_still=True)
