"""Outils des planches de détails : matières et pièces simples, en pixels de planche (x vers la droite, y vers le haut, z vers l'objectif)."""
import math

import bpy

from rue_cases import CASES, PLANCHE

U = 1 / 100                              # 1 pixel de planche = 1 cm de scène : la planche mesure 5,12 m


def matiere(nom, rvb=(.8, .8, .8), rugosite=.6, metal=0, emission=None):
    m = bpy.data.materials.new(nom)
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*rvb, 1)
    p.inputs['Roughness'].default_value = rugosite
    p.inputs['Metallic'].default_value = metal
    if emission:
        p.inputs['Emission Color'].default_value = (*emission, 1)
        p.inputs['Emission Strength'].default_value = 1
    return m


def lie(o, m):
    o.data.materials.append(m)
    return o


def boite(m, x0, x1, y0, y1, z0, z1, biseau=0.0, tourne=(0, 0, 0)):
    """Boîte en pixels de planche (x vers la droite, y vers le haut), z = saillie vers l'objectif."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2 * U, (y0 + y1) / 2 * U, (z0 + z1) / 2 * U), rotation=tourne)
    o = bpy.context.object
    o.scale = ((x1 - x0) * U, (y1 - y0) * U, (z1 - z0) * U)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if biseau:
        b = o.modifiers.new('b', 'BEVEL')
        b.width, b.segments = biseau * U, 2
    return lie(o, m)


def rond(m, x, y, z, r, h, cotes=48, axe='Z'):
    bpy.ops.mesh.primitive_cylinder_add(radius=r * U, depth=h * U, vertices=cotes, location=(x * U, y * U, z * U),
                                        rotation=(0, 0, 0) if axe == 'Z' else (math.pi / 2, 0, 0))
    bpy.ops.object.shade_smooth_by_angle(angle=.6)
    return lie(bpy.context.object, m)


def anneau(m, x, y, z, r, epais, plat=1.0):
    bpy.ops.mesh.primitive_torus_add(major_radius=r * U, minor_radius=epais * U, major_segments=48, minor_segments=8, location=(x * U, y * U, z * U))
    bpy.context.object.scale.z = plat
    bpy.ops.object.shade_smooth()
    return lie(bpy.context.object, m)


def trait(m, points, epais, ferme=False):
    """Fer rond suivant une courbe lissée, points en pixels."""
    c = bpy.data.curves.new('fer', 'CURVE')
    c.dimensions, c.bevel_depth, c.bevel_resolution, c.resolution_u = '3D', epais * U, 2, 10
    s = c.splines.new('NURBS')
    s.points.add(len(points) - 1)
    for p, q in zip(s.points, points):
        p.co = (q[0] * U, q[1] * U, 0, 1)
    s.use_endpoint_u, s.use_cyclic_u, s.order_u = not ferme, ferme, 3
    o = bpy.data.objects.new('fer', c)
    bpy.context.scene.collection.objects.link(o)
    return lie(o, m)


def case(nom, table=CASES):
    """Bords d'une case en pixels, y compté du bas."""
    x, y, w, h = table[nom]
    return x, PLANCHE - y - h, x + w, PLANCHE - y
