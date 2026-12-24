"""Rendu de contrôle d'un .glb exporté, avec les vraies textures du jeu (Cycles, 1280 × 720).

Usage : Blender --background --factory-startup --python rendu.py -- <sortie.png> <vue> <env.hdr ou -> [clé=valeur…]
Le script relit le fichier .glb : il contrôle donc ce que le jeu chargera, pas la scène d'origine.
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import commun as c  # noqa: E402

# vue : modèles posés [(nom, x, z, rotation y)], caméra (x, y, z), cible, focale en mm. Repère de Three.js.
VUES = {
    'cable_station': ([('cable_station', 0, 0, 0)], (1.75, 1.75, 2.45), (0.0, 1.02, -0.15), 34),
    'cable_station-haut': ([('cable_station', 0, 0, 0)], (0.55, 1.95, 0.45), (0.0, 1.80, -0.40), 45),
    'cable_station-pile': ([('cable_station', 0, 0, 0)], (0.75, 0.95, 0.55), (0.0, 0.42, -0.50), 45),
    'rower': ([('rower', 0, 0, 0)], (1.75, 1.45, 1.35), (0.0, 0.42, -0.10), 34),
    'rower-avant': ([('rower', 0, 0, 0)], (0.85, 0.95, 0.10), (0.0, 0.52, -0.62), 40),
    'pullup_bar': ([('pullup_bar', 0, 0, 0)], (2.05, 1.75, 2.75), (0.0, 1.12, -0.15), 32),
    'pullup_bar-haut': ([('pullup_bar', 0, 0, 0)], (0.15, 1.75, 0.95), (0.35, 2.10, -0.20), 38),
    'incline_bench': ([('incline_bench', 0, 0, 0)], (1.55, 1.55, 1.95), (0.0, 0.62, -0.10), 36),
    'incline_bench-cote': ([('incline_bench', 0, 0, 0)], (2.30, 0.85, -0.10), (0.0, 0.65, 0.0), 40),
    'dumbbell': ([('dumbbell', 0, 0, 0.5)], (0.02, 0.26, -0.62), (0, 0.05, 0), 60),
    'dumbbell-proche': ([('dumbbell', 0, 0, 0.6)], (0.16, 0.17, -0.33), (0.01, 0.055, 0), 55),
    'kettlebell': ([('kettlebell', 0, 0, 0.45)], (0.05, 0.42, -0.95), (0, 0.14, 0), 58),
    'kettlebell-proche': ([('kettlebell', 0, 0, 0.7)], (0.14, 0.42, -0.48), (0, 0.19, 0), 50),
    'bench': ([('bench', 0, 0, 0)], (1.75, 1.45, -2.35), (0.0, 0.50, -0.02), 40),
    'bench-arriere': ([('bench', 0, 0, 0)], (-1.7, 1.25, 2.2), (0, 0.48, 0), 40),
    'bench-cote': ([('bench', 0, 0, 0)], (3.1, 0.75, 0.0), (0, 0.52, 0), 45),
    'bench-cuir': ([('bench', 0, 0, 0)], (0.55, 0.98, 0.72), (0, 0.44, 0.12), 45),
    'bench-disque': ([('bench', 0, 0, 0)], (1.45, 1.22, -0.95), (0.72, 0.93, -0.38), 50),
    'bench-crochet': ([('bench', 0, 0, 0)], (0.25, 1.22, 0.35), (0.6, 0.93, -0.42), 50),
    'bench-joueur': ([('bench', 0, 0, 0)], (0.9, 1.65, -2.0), (0, 0.55, 0), 24),
    'dumbbell_rack': ([('dumbbell_rack', 0, 0, 0)], (0.95, 1.25, -1.75), (0, 0.42, 0), 42),
    'dumbbell_rack-vide': ([('dumbbell_rack', 0, 0, 0)], (0.95, 1.25, -1.75), (0, 0.42, 0), 42),
    'dumbbell_rack-arriere': ([('dumbbell_rack', 0, 0, 0)], (-1.0, 1.0, 1.7), (0, 0.42, 0), 42),
    'dumbbell_rack-cote': ([('dumbbell_rack', 0, 0, 0)], (2.2, 0.75, 0.0), (0, 0.42, 0), 45),
    'dumbbell_rack-proche': ([('dumbbell_rack', 0, 0, 0)], (0.05, 1.05, -0.75), (-0.22, 0.70, 0.05), 45),
    'dumbbell_rack-joueur': ([('dumbbell_rack', 0, 0, 0)], (0.3, 1.65, -1.3), (0, 0.5, 0), 24),
}
B = lambda p: Vector((p[0], -p[2], p[1]))


def image(dossier, carte, couleur=False):
    img = bpy.data.images.load(str(c.ASSETS / 'textures' / dossier / f'{carte}.webp'), check_existing=True)
    img.colorspace_settings.name = 'sRGB' if couleur else 'Non-Color'
    return img


def texture(m, uv=1.0, teinte=None):
    """Branche color, normal et orm sur un matériau, comme le fera le jeu."""
    dossier, nt = c.base(m.name.split('.00')[0]), m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    teinte = teinte or tuple(bsdf.inputs['Base Color'].default_value)
    coord, ech = nt.nodes.new('ShaderNodeUVMap'), nt.nodes.new('ShaderNodeMapping')
    ech.inputs['Scale'].default_value = (uv, uv, uv)
    nt.links.new(coord.outputs['UV'], ech.inputs['Vector'])
    noeuds = {}
    for carte in ('color', 'normal', 'orm'):
        n = noeuds[carte] = nt.nodes.new('ShaderNodeTexImage')
        n.image = image(dossier, carte, carte == 'color')
        nt.links.new(ech.outputs['Vector'], n.inputs['Vector'])
    mix, sep, nor = nt.nodes.new('ShaderNodeMix'), nt.nodes.new('ShaderNodeSeparateColor'), nt.nodes.new('ShaderNodeNormalMap')
    mix.data_type, mix.blend_type = 'RGBA', 'MULTIPLY'
    mix.inputs['Factor'].default_value = 1
    mix.inputs[7].default_value = teinte
    nt.links.new(noeuds['color'].outputs['Color'], mix.inputs[6])
    nt.links.new(mix.outputs[2], bsdf.inputs['Base Color'])
    nt.links.new(noeuds['orm'].outputs['Color'], sep.inputs['Color'])
    nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
    nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])
    nt.links.new(noeuds['normal'].outputs['Color'], nor.inputs['Color'])
    nt.links.new(nor.outputs['Normal'], bsdf.inputs['Normal'])


def importe(nom, x=0, z=0, rot=0, y=0):
    avant = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(c.MODELES / f'{nom}.glb'))
    neufs = [o for o in bpy.data.objects if o not in avant]
    pivot = bpy.data.objects.new(f'pose-{nom}', None)
    bpy.context.scene.collection.objects.link(pivot)
    for o in neufs:
        if o.parent is None:
            o.parent = pivot
    pivot.location, pivot.rotation_euler = B((x, y, z)), (0, 0, rot)
    return neufs, pivot


def garnit(neufs):
    """Pose un haltère dans chaque emplacement slot_XX, à l'échelle conseillée (extras du .glb)."""
    bpy.context.view_layer.update()
    for vide in [o for o in neufs if o.name.startswith('slot_')]:
        d, e = vide.get('diametre', 1), vide.get('epaisseur', 1)
        pieces, pivot = importe('dumbbell')
        for o in pieces:
            o.location.z = 0.055 * d
            if o.name.startswith('tete'):
                o.scale = (e, d, d)
        pivot.matrix_world = vide.matrix_world


def decor(env, vue):
    """Sol en caoutchouc, mur peint placé derrière le modèle, environnement HDRI et deux tubes lumineux."""
    sc = bpy.context.scene
    for nom, dossier, taille, uv, pos, rot in (
            ('sol', 'caoutchouc', 8, 8, (0, 0, 0), (0, 0, 0)), ('mur', 'mur-peint', 8, 4, (0, -2.2, 3.9), (math.pi / 2, 0, 0))):
        if not (c.ASSETS / 'textures' / dossier).exists():
            continue
        bpy.ops.mesh.primitive_plane_add(size=taille, location=pos, rotation=rot)
        o = bpy.context.object
        m = bpy.data.materials.new(dossier)
        o.data.materials.append(m)
        texture(m, uv, (1, 1, 1, 1))
        if nom == 'mur' and 'arriere' in vue:
            o.location.y = 2.6
    monde = bpy.data.worlds.new('monde')
    sc.world = monde
    fond = next(n for n in monde.node_tree.nodes if n.type == 'BACKGROUND')
    if env != '-':
        t = monde.node_tree.nodes.new('ShaderNodeTexEnvironment')
        t.image = bpy.data.images.load(env)
        monde.node_tree.links.new(t.outputs['Color'], fond.inputs['Color'])
    fond.inputs['Strength'].default_value = 0.9
    for pos, puiss, taille in (((1.6, 3.0, -1.8), 90, 1.2), ((-2.0, 2.8, 0.8), 45, 1.6)):
        lampe = bpy.data.lights.new('neon', 'AREA')
        lampe.energy, lampe.size = puiss, taille
        o = bpy.data.objects.new('neon', lampe)
        o.location = B(pos)
        o.rotation_euler = (B((0, 0.4, 0)) - o.location).to_track_quat('-Z', 'Y').to_euler()
        sc.collection.objects.link(o)


def main():
    sortie, vue, env, *options = sys.argv[sys.argv.index('--') + 1:]
    options = dict(o.split('=') for o in options)
    c.scene_vide()
    modeles, cam, cible, focale = VUES[vue]
    for m in modeles:
        neufs, _ = importe(*m)
        if m[0] == 'dumbbell_rack' and 'vide' not in vue:
            garnit(neufs)
    for m in bpy.data.materials:
        texture(m)
    decor(env, vue)
    sc = bpy.context.scene
    camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
    camera.data.lens, camera.data.clip_start = focale, 0.01
    camera.location = B(cam)
    camera.rotation_euler = (B(cible) - camera.location).to_track_quat('-Z', 'Y').to_euler()
    sc.collection.objects.link(camera)
    sc.camera = camera
    bpy.ops.preferences.addon_enable(module='cycles')
    sc.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = True
    sc.cycles.device, sc.cycles.samples, sc.cycles.use_denoising = 'GPU', int(options.get('passes', 96)), True
    sc.render.resolution_x, sc.render.resolution_y = 1280, 720
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.exposure = float(options.get('expo', 0.3))
    sc.render.filepath = sortie
    bpy.ops.render.render(write_still=True)


main()
