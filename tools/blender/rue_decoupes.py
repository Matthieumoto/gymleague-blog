"""Découpes à fond transparent : ferronneries, antenne, panneau sans texte, rameaux de tilleul. Photographiées par rue_planches.py."""
import math
import random

import bpy
from mathutils import Euler

from rue_cases import DECOUPES
from rue_planches_outils import U, anneau, boite, case, lie, rond, trait


def volute(m, x, y, r, sens=1, miroir=1, tours=1.35, epais=1.1):
    pts = []
    for i in range(26):
        t = i / 25
        a, q = tours * math.tau * t, r * (1 - .82 * t)
        pts.append((x + miroir * (math.cos(a) * q), y + sens * math.sin(a) * q))
    trait(m, pts, epais)


def balcon_ancien(m):
    """2 m x 1 m : lisses, balustres, cercles et volutes, raccordable à gauche et à droite."""
    x0, y0, x1, y1 = case('balcon-ancien', DECOUPES)
    for y, e in ((y0 + 5, 2), (y1 - 4, 2.6), (y1 - 27, 1.4), (y0 + 23, 1.4)):
        boite(m, x0 - 2, x1 + 2, y - e, y + e, -1.5, 1.5)
    n = 4
    pas = (x1 - x0) / n
    for i in range(n):
        x = x0 + pas * (i + .5)
        for d in (-.5, .5):
            boite(m, x + d * pas - 1.4, x + d * pas + 1.4, y0, y1, -1.5, 1.5)
        for d in (-1, 1):
            volute(m, x + d * 13, (y0 + y1) / 2 + 12, 13, 1, d, 1.3)
            volute(m, x + d * 13, (y0 + y1) / 2 - 16, 13, -1, d, 1.3)
        boite(m, x - 1.1, x + 1.1, y0 + 23, y1 - 27, -1.2, 1.2)
        anneau(m, x, (y0 + y1) / 2 - 2, 0, 7, 1.2)
        for d in (-.25, .25):
            anneau(m, x + d * pas, y1 - 15.5, 0, 9, 1.2)
            anneau(m, x + d * pas, y0 + 14, 0, 7, 1.1)


def balcon_simple(m):
    x0, y0, x1, y1 = case('balcon-simple', DECOUPES)
    for y, e in ((y0 + 6, 1.8), (y1 - 3, 2.4), (y1 - 18, 1.3)):
        boite(m, x0 - 2, x1 + 2, y - e, y + e, -1.5, 1.5)
    n = 20
    for i in range(n):
        x = x0 + (i + .5) * (x1 - x0) / n
        boite(m, x - 1.05, x + 1.05, y0 + 4, y1 - 3, -1, 1)
        if i % 2:
            anneau(m, x - (x1 - x0) / n / 2, y1 - 10.5, 0, 5, .9)


def antenne(m):
    x0, y0, x1, y1 = case('antenne', DECOUPES)
    x = (x0 + x1) / 2
    boite(m, x - 1, x + 1, y0, y1 - 4, -1, 1)
    boite(m, x0 + 6, x1 - 6, y1 - 20, y1 - 18.4, -1, 1)
    for i in range(9):
        a, h = x0 + 9 + i * 8.6, 13 - i * .7
        boite(m, a - .6, a + .6, y1 - 19 - h, y1 - 19 + h, -1, 1)


def panneau_routier(rouge, bleu, gris):
    x0, y0, x1, y1 = case('panneau', DECOUPES)
    x, y, r = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2 - 1
    rond(gris, x, y, -2, r, 1, 64)
    rond(rouge, x, y, -1, r - 1, 1, 64)
    rond(bleu, x, y, 0, r - 7, 1, 64)
    boite(rouge, x - r + 6, x + r - 6, y - 2.6, y + 2.6, 0, 1.5, 0, (0, 0, math.radians(-45)))


def feuillage(couleur, opacite):
    """Une matière par feuille de la photo : image et opacité découpées, face claire et face foncée."""
    m = bpy.data.materials.new('feuille')
    nt = m.node_tree
    p = nt.nodes['Principled BSDF']
    coul, opa = nt.nodes.new('ShaderNodeTexImage'), nt.nodes.new('ShaderNodeTexImage')
    coul.image, opa.image = bpy.data.images.load(couleur), bpy.data.images.load(opacite)
    opa.image.colorspace_settings.name = 'Non-Color'
    ton, alea = nt.nodes.new('ShaderNodeHueSaturation'), nt.nodes.new('ShaderNodeAttribute')
    alea.attribute_type, alea.attribute_name = 'OBJECT', 'ton'
    nt.links.new(coul.outputs['Color'], ton.inputs['Color'])
    nt.links.new(alea.outputs['Fac'], ton.inputs['Value'])
    ton.inputs['Saturation'].default_value = .82
    nt.links.new(ton.outputs['Color'], p.inputs['Base Color'])
    nt.links.new(opa.outputs['Color'], p.inputs['Alpha'])
    p.inputs['Roughness'].default_value = .5
    p.inputs['Transmission Weight'].default_value = 0
    return m


# Boîtes des six feuilles dans la photo de 1024 : gauche, haut, droite, bas, et le pied (le pétiole) en bas.
SIX = [(105, 35, 355, 500), (375, 35, 640, 510), (655, 55, 935, 490), (120, 535, 370, 985), (415, 540, 650, 985), (685, 545, 930, 985)]


def feuille(m, qui, x, y, z, taille, angle, bascule):
    g, h, d, b = SIX[qui]
    w, t = (d - g) / (b - h) * taille, taille
    me = bpy.data.meshes.new('feuille')
    plie = .10 * taille
    me.from_pydata([(-w / 2, 0, plie), (0, 0, 0), (w / 2, 0, plie), (-w / 2, t, plie * .3), (0, t, -plie * .5), (w / 2, t, plie * .3)], [], [(0, 1, 4, 3), (1, 2, 5, 4)])
    uv = me.uv_layers.new()
    X = [g / 1024, (g + d) / 2048, d / 1024]
    for i, (a, c) in enumerate(((0, 1), (1, 1), (1, 0), (0, 0), (1, 1), (2, 1), (2, 0), (1, 0))):
        uv.data[i].uv = (X[a], 1 - (b if c else h) / 1024)
    o = bpy.data.objects.new('feuille', me)
    bpy.context.scene.collection.objects.link(o)
    o.location, o.rotation_euler = (x * U, y * U, z * U), Euler((bascule[0], bascule[1], angle), 'ZYX')
    o.scale = (U, U, U)
    o['ton'] = random.uniform(.62, 1.35)
    lie(o, m)


def rameau(m, bois, nom, graine):
    """Bout de branche : un brin principal, quatre brins, une vingtaine de feuilles qui retombent un peu."""
    random.seed(graine)
    x0, y0, x1, y1 = case(nom, DECOUPES)
    cx, larg, haut = (x0 + x1) / 2, x1 - x0, y1 - y0
    axe = ((cx, y0 + 2), (cx + random.uniform(-10, 10), y0 + haut * .45), (cx + random.uniform(-16, 16), y0 + haut * .80))
    sur = lambda t: tuple((1 - t) ** 2 * axe[0][j] + 2 * t * (1 - t) * axe[1][j] + t * t * axe[2][j] for j in (0, 1))
    brins = [axe]
    for i in range(9):
        a, s, t = sur(.12 + .085 * i), -1 if i % 2 else 1, i / 8
        long = larg * (.40 - .17 * abs(t - .35)) * random.uniform(.85, 1.05)
        pente = .15 + .75 * t + random.uniform(-.12, .12)
        brins.append((a, (a[0] + s * long * .55, a[1] + long * .45 * pente), (a[0] + s * long, a[1] + long * pente)))
    k = 0
    for b in brins:
        trait(bois, b, 1.1)
        for t in (.3, .52, .74, .9, 1.0):
            for s in (-1, 1):
                q = [(1 - t) ** 2 * b[0][j] + 2 * t * (1 - t) * b[1][j] + t * t * b[2][j] for j in (0, 1)]
                angle = math.atan2(q[1] - y0 - haut * .3, q[0] - cx) - math.pi / 2 + s * random.uniform(.25, 1.15)
                taille = random.uniform(34, 50)
                bout = (q[0] - math.sin(angle) * taille, q[1] + math.cos(angle) * taille)
                if not (x0 + 5 < bout[0] < x1 - 5 and y0 + 5 < bout[1] < y1 - 5):
                    continue
                feuille(m, random.randrange(6), q[0], q[1], 3 + k * .9, taille, angle, (random.uniform(-.6, .5), random.uniform(-.6, .6)))
                k += 1
