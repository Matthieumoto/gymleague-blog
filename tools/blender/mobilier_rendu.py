"""Rendus de contrôle du mobilier : relit les .glb exportés, avec les textures et les finitions du jeu (Cycles, 1280 × 720).

Usage : Blender --background --factory-startup --python mobilier_rendu.py -- <dossier> <env.hdr ou -> <modele[:vue]> [modele…]
Sans vue, les vues avant, arriere et detail (et ouvert si elle existe) sont rendues. Une vue = direction et cadrage
automatique sur la boîte du modèle, ou un point visé. `bouge` tourne ou déplace les pièces mobiles (repère de Three.js).
"""
import re
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402
import mobilier_commun as m  # noqa: E402

c = m.c
B = lambda p: Vector((p[0], -p[2], p[1]))
AVANT, ARRIERE = (0.62, 0.42, -1.0), (-0.7, 0.45, 1.0)
# pose : « sol », « table » (plateau en bois) ou « mur » (mur en z = 0). detail : point visé, direction, distance.
VUES = {
    'lockers': dict(pose='sol', detail=((0.17, 1.02, -0.25), (0.35, 0.2, -1), 0.62), ouvert=dict(porte_01=('y', -1.75), porte_03=('y', -1.2))),
    'wc': dict(pose='sol', detail=((0.42, 1.05, 0.5), (0.1, 0.35, -1), 1.75), ouvert=dict(porte=('y', -1.35)), vue_ouvert=((-0.42, 0.75, 0.1), (0.06, 0.42, -1), 2.6)),
    'counter': dict(pose='sol', detail=((0.75, 0.85, -0.25), (0.6, 0.35, -1), 0.95)),
    'till': dict(pose='table', detail=((0.0, 0.14, -0.1), (0.25, 0.75, -1), 0.42), ouvert=dict(tiroir=('tz', -0.27))),
    'terminal': dict(pose='table', detail=((0, 0.03, 0.02), (0.2, 1.2, -1), 0.2)),
    'bell': dict(pose='table', detail=((0, 0.045, 0), (0.4, 0.6, -1), 0.13)),
    'desk': dict(pose='sol', detail=((0.45, 0.55, -0.25), (0.5, 0.3, -1), 0.9)),
    'office_chair': dict(pose='sol', detail=((0, 0.12, 0), (0.6, 0.35, -1), 0.95), ouvert=dict(assise=('y', 0.9))),
    'computer': dict(pose='table', detail=((0.12, 0.01, -0.16), (0.3, 0.7, -1), 0.45)),
    'phone': dict(pose='table', detail=((-0.02, 0.05, 0.0), (0.15, 1.1, -1), 0.24), ouvert=dict(combine=('ty', 0.09))),
    'shelf': dict(pose='sol', detail=((0.6, 1.2, -0.2), (0.7, 0.35, -1), 0.85)),
    'carton': dict(pose='sol', detail=((0.05, 0.27, -0.12), (0.4, 0.5, -1), 0.45),
                   ouvert=dict(rabat_avant=('x', 2.3), rabat_arriere=('x', -2.2), rabat_g=('z', -2.1), rabat_d=('z', 2.2), scotch=('cache', 0))),
    'kiosk': dict(pose='sol', detail=((0, 1.12, -0.05), (0.35, 0.45, -1), 0.62)),
    'breaker': dict(pose='mur', detail=((0.0, 0.02, -0.08), (0.3, 0.15, -1), 0.55), ouvert=dict(porte=('y', -1.95), manette=('x', -1.0)), vue_ouvert=((0.03, -0.02, -0.08), (-0.35, 0.18, -1), 1.05)),
    'valve': dict(pose='mur', detail=((0, 0.6, -0.08), (0.7, 0.35, -1), 0.45), ouvert=dict(volant=('z', 0.6))),
    'extinguisher': dict(pose='sol', detail=((0, 0.46, 0), (0.5, 0.35, -1), 0.42)),
    'plant': dict(pose='sol', detail=((0, 0.95, 0), (0.4, 0.45, -1), 0.75)),
    'clock': dict(pose='mur', detail=((0.03, 0.03, -0.03), (0.45, 0.2, -1), 0.3), ouvert=dict(aiguille_heures=('z', 5.3), aiguille_minutes=('z', 1.05), aiguille_secondes=('z', 3.4))),
    'water_fountain': dict(pose='sol', detail=((0, 0.95, -0.02), (0.45, 0.65, -1), 0.6)),
}
FOCALE = 45


def finitions():
    """Réglages des variantes lus dans le code du jeu : { nom: (rugosité, relief, métal ou None) }."""
    ui = c.RACINE / 'static/jeux/gym-tycoon/js/ui'
    source = ''.join((ui / f).read_text(encoding='utf-8') for f in ('pbr-mobilier.js', 'pbr-data.js'))
    trouve = {}
    for nom, corps in re.findall(r"'([\w.-]+)':\s*Object\.freeze\(\{([^}]*)\}\)", source):
        lit = lambda cle: float((re.search(rf'\b{cle}:\s*([\d.]+)', corps) or [0, 1])[1])
        trouve[nom] = (lit('rough'), lit('relief'), lit('metal') if 'metal:' in corps else None)
    return trouve


def image(dossier, carte):
    img = bpy.data.images.load(str(c.ASSETS / 'textures' / dossier / f'{carte}.webp'), check_existing=True)
    img.colorspace_settings.name = 'sRGB' if carte == 'color' else 'Non-Color'
    return img


def habille(mat, nom=None, uv=1.0, teinte=None):
    """color, normal et orm branchés comme dans pbr.js, avec la rugosité et le relief de la variante."""
    nom = nom or re.sub(r'\.\d{3}$', '', mat.name)
    dossier, nt = c.base(nom), mat.node_tree
    rug, relief, metal = finitions().get(nom, (1.0, 1.0, None))
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    teinte = teinte or tuple(bsdf.inputs['Base Color'].default_value)
    nouveau, lien = nt.nodes.new, nt.links.new
    coord, ech = nouveau('ShaderNodeUVMap'), nouveau('ShaderNodeMapping')
    ech.inputs['Scale'].default_value = (uv, uv, uv)
    lien(coord.outputs['UV'], ech.inputs['Vector'])
    tex = {}
    for carte in ('color', 'normal', 'orm'):
        tex[carte] = nouveau('ShaderNodeTexImage')
        tex[carte].image = image(dossier, carte)
        lien(ech.outputs['Vector'], tex[carte].inputs['Vector'])
    mix, sep, nor, mul = nouveau('ShaderNodeMix'), nouveau('ShaderNodeSeparateColor'), nouveau('ShaderNodeNormalMap'), nouveau('ShaderNodeMath')
    mix.data_type, mix.blend_type = 'RGBA', 'MULTIPLY'
    mix.inputs['Factor'].default_value = 1
    mix.inputs[7].default_value = teinte
    lien(tex['color'].outputs['Color'], mix.inputs[6])
    lien(mix.outputs[2], bsdf.inputs['Base Color'])
    lien(tex['orm'].outputs['Color'], sep.inputs['Color'])
    mul.operation, mul.use_clamp = 'MULTIPLY', True
    mul.inputs[1].default_value = rug
    lien(sep.outputs['Green'], mul.inputs[0])
    lien(mul.outputs[0], bsdf.inputs['Roughness'])
    if metal is None:
        lien(sep.outputs['Blue'], bsdf.inputs['Metallic'])
    else:
        bsdf.inputs['Metallic'].default_value = metal
    nor.inputs['Strength'].default_value = relief
    lien(tex['normal'].outputs['Color'], nor.inputs['Color'])
    lien(nor.outputs['Normal'], bsdf.inputs['Normal'])


def ecran(mat):
    """L'écran du modèle reçoit une image de contrôle : le haut et la gauche se vérifient d'un coup d'œil."""
    img = bpy.data.images.new('mire', 320, 200)
    px = np.zeros((200, 320, 4), dtype=np.float32)
    px[..., :] = (0.02, 0.05, 0.12, 1)
    px[178:, :] = (0.05, 0.16, 0.35, 1)                                 # bandeau : en haut
    px[120:165, 15:140] = px[120:165, 165:305] = (0.05, 0.10, 0.22, 1)
    px[130:140, 25:90] = (1.0, 0.25, 0.03, 1)                           # trait orange : en haut à gauche
    for k, h in enumerate((20, 34, 28, 48, 60, 52, 74, 88)):
        px[15:15 + h, 25 + 34 * k:47 + 34 * k] = (0.10, 0.35, 0.8, 1)
    img.pixels.foreach_set(px.ravel())
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    t = nt.nodes.new('ShaderNodeTexImage')
    t.image = img
    nt.links.new(t.outputs['Color'], bsdf.inputs['Emission Color'])
    bsdf.inputs['Emission Strength'].default_value = 1.4
    bsdf.inputs['Roughness'].default_value = 0.15


def decor(pose, env, fond_z):
    sc = bpy.context.scene
    plans = [('caoutchouc' if pose != 'table' else 'bois-comptoir', 8, 8 if pose != 'table' else 8 / 1.83, (0, 0, 0 if pose != 'mur' else -1.2), (0, 0, 0)),
             ('mur-peint', 10, 7, (0, -fond_z, 3.9), (m.PI / 2, 0, 0))]
    for dossier, taille, uv, pos, rot in plans:
        bpy.ops.mesh.primitive_plane_add(size=taille, location=pos, rotation=rot)
        mat = bpy.data.materials.new(f'decor-{dossier}')
        bpy.context.object.data.materials.append(mat)
        habille(mat, dossier, uv, (1, 1, 1, 1))
    monde = bpy.data.worlds.new('monde')
    sc.world = monde
    fond = next(n for n in monde.node_tree.nodes if n.type == 'BACKGROUND')
    if env != '-':
        t = monde.node_tree.nodes.new('ShaderNodeTexEnvironment')
        t.image = bpy.data.images.load(env)
        monde.node_tree.links.new(t.outputs['Color'], fond.inputs['Color'])
    fond.inputs['Strength'].default_value = 0.9


def lampes(cible, taille, devant):
    for pos, puissance, large in (((1.1, 1.6, 1.0), 26, 0.7), ((-1.3, 1.4, 0.4), 13, 0.9)):
        lampe = bpy.data.lights.new('neon', 'AREA')
        lampe.energy, lampe.size = puissance * taille ** 2, large * taille
        o = bpy.data.objects.new('neon', lampe)
        o.location = B((cible[0] + pos[0] * taille, cible[1] + pos[1] * taille, cible[2] + pos[2] * taille * devant))
        o.rotation_euler = (B(cible) - o.location).to_track_quat('-Z', 'Y').to_euler()
        bpy.context.scene.collection.objects.link(o)


def bouge(objets, moves):
    base = Matrix(c.VERS_BLENDER.tolist()).to_4x4()
    for nom, (axe, val) in moves.items():
        o = next(a for a in objets if a.name == nom)
        if axe == 'cache':
            for e in [o, *o.children_recursive]:
                e.hide_render = True
            continue
        if axe.startswith('t'):
            geste = Matrix.Translation([val if a == axe[1] else 0 for a in 'xyz'])
        else:
            geste = Matrix.Rotation(val, 4, axe.upper())
        o.matrix_basis = o.matrix_basis @ (base @ geste @ base.inverted())


def cadre(objets, vue, fiche):
    """Renvoie caméra, cible et taille : vue d'ensemble cadrée sur la boîte, ou point visé."""
    coins = np.array([o.matrix_world @ Vector(k) for o in objets if o.type == 'MESH' for k in o.bound_box])
    mini, maxi = coins.min(0), coins.max(0)
    centre, taille = (mini + maxi) / 2, np.linalg.norm(maxi - mini)
    cible = np.array([centre[0], centre[2], -centre[1]])
    if vue == 'detail' or (vue == 'ouvert' and 'vue_ouvert' in fiche):
        cible, sens, dist = fiche['detail'] if vue == 'detail' else fiche['vue_ouvert']
        cible = np.array(cible, dtype=float)
    else:
        sens = ARRIERE if vue == 'arriere' and fiche['pose'] != 'mur' else (-0.9, 0.25, -0.7) if vue == 'arriere' else AVANT
        dist = taille * FOCALE / 36 * 1.85
    sens = np.array(sens, dtype=float) / np.linalg.norm(sens)
    return cible + sens * dist, cible, taille


def rend(modele, vue, dossier, env, passes):
    c.scene_vide()
    fiche = VUES[modele]
    bpy.ops.import_scene.gltf(filepath=str(c.MODELES / f'{modele}.glb'))
    objets = list(bpy.data.objects)
    for mat in list(bpy.data.materials):
        habille(mat)
        if mat.name.startswith(m.ECRAN):
            ecran(mat)
    if vue == 'ouvert':
        bouge(objets, fiche['ouvert'])
    bpy.context.view_layer.update()
    cam, cible, taille = cadre(objets, vue, fiche)
    derriere = vue == 'arriere' and fiche['pose'] != 'mur'
    recul = max(0.35, taille * 0.6)
    decor(fiche['pose'], env, 0 if fiche['pose'] == 'mur' else -recul * 1.6 if derriere else recul)
    lampes(cible, taille, 1 if derriere else -1)
    sc = bpy.context.scene
    camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
    camera.data.lens, camera.data.clip_start = FOCALE, 0.005
    camera.location = B(cam)
    camera.rotation_euler = (B(cible) - camera.location).to_track_quat('-Z', 'Y').to_euler()
    sc.collection.objects.link(camera)
    sc.camera = camera
    sc.cycles.samples, sc.cycles.use_denoising = passes, True
    sc.render.resolution_x, sc.render.resolution_y = 1280, 720
    sc.view_settings.view_transform, sc.view_settings.exposure = 'AgX', 0.3
    sc.render.filepath = str(Path(dossier) / f'{modele}-{vue}.png')
    bpy.ops.render.render(write_still=True)


def moteur():
    bpy.ops.preferences.addon_enable(module='cycles')
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = True


def main():
    dossier, env, *demandes = sys.argv[sys.argv.index('--') + 1:]
    passes = next((int(d[7:]) for d in demandes if d.startswith('passes=')), 64)
    scene_neuve = c.scene_vide

    def scene_cycles():
        scene_neuve()
        moteur()
        bpy.context.scene.render.engine = 'CYCLES'
        bpy.context.scene.cycles.device = 'GPU'

    c.scene_vide = scene_cycles
    for demande in (d for d in demandes if not d.startswith('passes=')):
        modele, _, vue = demande.partition(':')
        for v in [vue] if vue else ['avant', 'arriere', 'detail'] + ['ouvert'] * ('ouvert' in VUES[modele]):
            rend(modele, v, dossier, env, passes)


main()
