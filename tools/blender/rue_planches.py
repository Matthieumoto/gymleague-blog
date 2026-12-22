"""Planches de détails de la rue, modelées en relief puis photographiées à plat par Cycles : menuiseries (volets, portes, rideaux,
regards, jante, phares) et découpes à fond transparent (ferronneries, rameaux de tilleul, antenne, panneau).
Usage : Blender --background --factory-startup --python rue_planches.py -- <feuilles Color.jpg> <feuilles Opacity.jpg> <dossier de sortie>
Sorties : menuiseries.png et decoupes.png (1024 x 1024, réduites ensuite de moitié). Cases : CASES et DECOUPES, relues par rue_commun.py."""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from rue_cases import PLANCHE  # noqa: E402
from rue_decoupes import antenne, balcon_ancien, balcon_simple, feuillage, panneau_routier, rameau  # noqa: E402
from rue_planches_outils import U, anneau, boite, case, matiere, rond  # noqa: E402

FEUILLES, OPACITE, SORTIE = sys.argv[sys.argv.index('--') + 1:][:3]


# --- Menuiseries ------------------------------------------------------------------------------------------------

def fond(m, nom):
    x0, y0, x1, y1 = case(nom)
    boite(m, x0, x1, y0, y1, -6, 0)
    return x0, y0, x1, y1


def persienne(m, nom):
    x0, y0, x1, y1 = fond(m, nom)
    for a, b, c, d in ((x0, x0 + 11, y0, y1), (x1 - 11, x1, y0, y1), (x0, x1, y0, y0 + 16), (x0, x1, y1 - 13, y1), (x0, x1, y0 + 118, y0 + 130)):
        boite(m, a, b, c, d, 0, 5 if b - a < 20 else 4.7, .8)      # montants devant les traverses
    y = y0 + 19
    while y < y1 - 16:
        if not y0 + 113 < y < y0 + 131:
            boite(m, x0 + 11, x1 - 11, y - 2.6, y + 2.6, 1.2, 2.6, .3, (math.radians(-38), 0, 0))
        y += 5.6


def volet_plein(m, nom):
    x0, y0, x1, y1 = fond(m, nom)
    n = 6
    for i in range(n):
        boite(m, x0 + (x1 - x0) * i / n + .5, x0 + (x1 - x0) * (i + 1) / n - .5, y0, y1, 0, 3, .7)
    for y in (y0 + 32, y1 - 46):
        boite(m, x0 + 3, x1 - 3, y, y + 14, 3, 6, .8)
    a = math.atan2(y1 - y0 - 92, x1 - x0 - 16)
    boite(m, (x0 + x1) / 2 - 90, (x0 + x1) / 2 + 90, (y0 + y1) / 2 - 7, (y0 + y1) / 2 + 7, 3, 5.4, .8, (0, 0, a))


def panneau(m, x0, x1, y0, y1, creux=4, table=True):
    """Panneau mouluré : cadre en creux et table saillante."""
    for a, b, c, d in ((x0, x0 + 2.4, y0, y1), (x1 - 2.4, x1, y0, y1), (x0, x1, y0, y0 + 2.4), (x0, x1, y1 - 2.4, y1)):
        boite(m, a, b, c, d, 0, creux + 1.5, .9)
    if table:
        boite(m, x0 + 7, x1 - 7, y0 + 7, y1 - 7, 0, creux - .6, 1.6)


def cadre(m, x0, x1, y0, y1, trous, z=4):
    """Bâti plein d'épaisseur z, percé de rectangles."""
    xs, ys = sorted({x0, x1, *(t[0] for t in trous), *(t[1] for t in trous)}), sorted({y0, y1, *(t[2] for t in trous), *(t[3] for t in trous)})
    for a, b in zip(xs, xs[1:]):
        for c, d in zip(ys, ys[1:]):
            if not any(t[0] <= (a + b) / 2 <= t[1] and t[2] <= (c + d) / 2 <= t[3] for t in trous):
                boite(m, a, b, c, d, 0, z)


def porte(m, laiton, nom):
    x0, y0, x1, y1 = fond(m, nom)
    trous = [(x0 + 14, (x0 + x1) / 2 - 5, y0 + 104, y1 - 16), ((x0 + x1) / 2 + 5, x1 - 14, y0 + 104, y1 - 16), (x0 + 14, x1 - 14, y0 + 20, y0 + 88)]
    cadre(m, x0, x1, y0, y1, trous)
    for t in trous:
        panneau(m, *t)
    rond(laiton, x0 + 9, y0 + 100, 7, 3.4, 6, 20)
    boite(laiton, x0 + 40, x0 + 88, y0 + 93, y0 + 99, 4, 5, .4)        # fente à courrier


def cochere(m, laiton, nom):
    x0, y0, x1, y1 = fond(m, nom)
    trous = [(x0 + 13, x1 - 13, y0 + 98, y0 + 176), (x0 + 13, x1 - 13, y0 + 188, y1 - 12), (x0 + 13, x1 - 13, y0 + 22, y0 + 88)]
    cadre(m, x0, x1, y0, y1, trous, 5)
    for t in trous:
        panneau(m, *t, 5)
    rond(m, (x0 + x1) / 2, y0 + 137, 4, 17, 4)
    anneau(m, (x0 + x1) / 2, y0 + 137, 6, 19, 1.8)
    anneau(laiton, x0 + 24, y0 + 137, 7, 5, 1)


def lames(m, nom, pas, bombe):
    """Rideau de lames horizontales, raccordable en haut et en bas."""
    x0, y0, x1, y1 = fond(m, nom)
    n = round((y1 - y0) / pas)
    for i in range(n):
        y = y0 + (i + .5) * (y1 - y0) / n
        o = rond(m, (x0 + x1) / 2, y, -pas * .5 + bombe, pas * .56, x1 - x0, 32, 'Y')
        o.rotation_euler = (0, math.pi / 2, 0)
        boite(m, x0, x1, y - pas * .5 - .35, y - pas * .5 + .35, 0, .5)


def lambris(m, nom):
    x0, y0, x1, y1 = fond(m, nom)
    t = (x0 + 12, x1 - 12, y0 + 12, y1 - 12)
    cadre(m, x0, x1, y0, y1, [t], 4)
    panneau(m, *t, 4)


def garage(m, nom):
    x0, y0, x1, y1 = fond(m, nom)
    for i in range(4):
        a, b = y0 + (y1 - y0) * i / 4 + .5, y0 + (y1 - y0) * (i + 1) / 4 - .5
        boite(m, x0, x1, a, b, 0, 2.5, .6)
        for k in range(4):
            u = x0 + 6 + k * (x1 - x0 - 6) / 4
            boite(m, u, u + (x1 - x0 - 6) / 4 - 6, a + 6, b - 6, 2.5, 3.8, 1)


def regard(m, nom):
    x0, y0, x1, y1 = fond(m, nom)
    x, y, r = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2
    anneau(m, x, y, .5, r - 4, 2.6, .8)
    rond(m, x, y, 0, r - 9, 2.4, 64)
    for i in range(-5, 6):
        for j in range(-5, 6):
            if math.hypot(i, j) * 6.6 < r - 15:
                boite(m, x + i * 6.6 - 2.2, x + i * 6.6 + 2.2, y + j * 6.6 - 1.2, y + j * 6.6 + 1.2, 1, 2.6, .5, (0, 0, math.pi / 2 * ((i + j) % 2)))


def avaloir(m, noir, nom):
    x0, y0, x1, y1 = fond(noir, nom)
    cadre(m, x0, x1, y0, y1, [(x0 + 6, x1 - 6, y0 + 6, y1 - 6)], 3)
    x = x0 + 10
    while x < x1 - 8:
        boite(m, x - 1.8, x + 1.8, y0 + 6, y1 - 6, 0, 3, .4)
        x += 7.5


def jante(alu, pneu, noir, nom):
    x0, y0, x1, y1 = case(nom)
    x, y, r = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2
    boite(pneu, x0, x1, y0, y1, -20, -14)
    anneau(pneu, x, y, -5, r * .84, r * .17, .8)
    rond(noir, x, y, -12, r * .7, 4)
    anneau(alu, x, y, -1, r * .665, r * .035, 1)
    for i in range(5):
        a = i * math.tau / 5 + .3
        for s in (-.13, .13):
            d = Vector((math.cos(a + s), math.sin(a + s)))
            o = boite(alu, -r * .28, r * .28, -r * .052, r * .052, -3, 1.5, 1.2)
            o.location = ((x + d.x * r * .38) * U, (y + d.y * r * .38) * U, -1 * U)
            o.rotation_euler = (0, 0, a + s * .35)
    rond(alu, x, y, 0, r * .15, 5)
    for i in range(5):
        a = i * math.tau / 5
        rond(noir, x + math.cos(a) * r * .095, y + math.sin(a) * r * .095, 2.6, r * .018, 1, 10)


def optiques(verre, noir, chrome, rouge, orange, blanc):
    x0, y0, x1, y1 = case('phare')
    boite(noir, x0, x1, y0, y1, -8, -4)
    for x, r in ((x0 + 20, 13), (x0 + 47, 11)):
        rond(chrome, x, (y0 + y1) / 2, -4, r, 5)
        rond(verre, x, (y0 + y1) / 2, 0, r * .62, 4)
        anneau(chrome, x, (y0 + y1) / 2, -1, r, 1.4)
    boite(blanc, x0 + 3, x1 - 3, y0 + 4, y0 + 8, -4, 0, 1)
    x0, y0, x1, y1 = case('feu')
    boite(rouge, x0, x1, y0, y1, -8, 0)
    boite(orange, x0 + 4, x1 - 4, y0 + 24, y0 + 38, 0, 2, 1)
    boite(blanc, x0 + 4, x1 - 4, y0 + 6, y0 + 18, 0, 2, 1)
    for i in range(6):
        boite(rouge, x0 + 4, x1 - 4, y0 + 42 + i * 3.4, y0 + 44 + i * 3.4, 0, 1.6, .4)
    # Feu arrière d'aujourd'hui : verre rouge profond, guide de lumière en C, recul et clignotant discrets.
    x0, y0, x1, y1 = case('optique')
    fume, vif, ambre, clair = matiere('fume', (.115, .003, .005), .12), matiere('vif', (.62, .012, .014), .18), matiere('ambre', (.42, .13, .012), .2), matiere('recul', (.46, .46, .48), .15)
    boite(noir, x0, x1, y0, y1, -9, -5)
    boite(fume, x0 + 2, x1 - 2, y0 + 2, y1 - 2, -6, 0, 2)
    boite(vif, x0 + 10, x1 - 6, y1 - 16, y1 - 9, 0, 1.6, 1), boite(vif, x0 + 26, x1 - 6, y0 + 9, y0 + 15, 0, 1.6, 1), boite(vif, x1 - 13, x1 - 6, y0 + 9, y1 - 9, 0, 1.7, 1)
    for i in range(9):
        boite(fume, x0 + 34 + i * 8.2, x0 + 36 + i * 8.2, y0 + 19, y1 - 20, 0, 1.2, .5)
    boite(clair, x1 - 52, x1 - 18, y0 + 21, y0 + 29, 0, 1.4, .8), boite(ambre, x1 - 52, x1 - 18, y0 + 32, y0 + 39, 0, 1.4, .8)
    # Plaque : fond blanc, bandes bleues, traits flous qui ne forment aucun caractère.
    x0, y0, x1, y1 = case('plaque')
    boite(matiere('email', (.72, .72, .70), .3), x0, x1, y0, y1, -8, 0)
    for a in (x0, x1 - 9):
        boite(matiere('bande', (.02, .06, .32), .3), a, a + 9, y0, y1, 0, .6)
    for i, (l, h) in enumerate(((7, 12), (4, 14), (8, 13), (5, 11), (7, 14), (6, 12), (8, 13))):
        boite(matiere('trait', (.09, .09, .10), .5), x0 + 17 + i * 14, x0 + 17 + i * 14 + l, (y0 + y1 - h) / 2, (y0 + y1 + h) / 2, 0, .5, .4)
    x0, y0, x1, y1 = case('calandre')
    boite(noir, x0, x1, y0, y1, -8, -4)
    for i in range(7):
        boite(noir, x0 + 3, x1 - 3, y0 + 4 + i * 8.6, y0 + 7 + i * 8.6, -4, 1, 1)
    for i in range(12):
        boite(noir, x0 + 6 + i * 10.4, x0 + 7.5 + i * 10.4, y0 + 3, y1 - 3, -4, -1, .4)


# --- Prise de vue -----------------------------------------------------------------------------------------------

def photographie(sortie, transparent, soleil, ciel):
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'METAL'
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        s.cycles.device = 'GPU'
    except (TypeError, KeyError, AttributeError) as e:
        print('Rendu sur le processeur :', e)
    s.cycles.samples, s.cycles.use_denoising = 192, True
    s.render.resolution_x = s.render.resolution_y = 1024
    s.render.film_transparent = transparent
    s.view_settings.view_transform = 'Standard'
    s.render.image_settings.color_mode = 'RGBA' if transparent else 'RGB'
    s.world = bpy.data.worlds.new('ciel')
    s.world.node_tree.nodes['Background'].inputs['Color'].default_value = (1, 1, 1, 1)
    s.world.node_tree.nodes['Background'].inputs['Strength'].default_value = ciel
    lampe = bpy.data.lights.new('soleil', 'SUN')
    lampe.energy, lampe.angle = soleil, math.radians(6)
    o = bpy.data.objects.new('soleil', lampe)
    o.rotation_euler = Vector((-.55, .5, .67)).to_track_quat('Z', 'Y').to_euler()
    s.collection.objects.link(o)
    cam = bpy.data.cameras.new('plan')
    cam.type, cam.ortho_scale = 'ORTHO', PLANCHE * U
    c = bpy.data.objects.new('plan', cam)
    c.location = (PLANCHE * U / 2, PLANCHE * U / 2, 5)
    s.collection.objects.link(c)
    s.camera = c
    s.render.filepath = str(sortie)
    bpy.ops.render.render(write_still=True)


def vide():
    bpy.ops.wm.read_factory_settings(use_empty=True)


vide()
# Aplat de référence : avec ce soleil et ce ciel, une surface à plat d'albédo 0,8 rend 0,45 en linéaire.
blanc, laiton, noir = matiere('blanc'), matiere('laiton', (.55, .42, .2), .3, .8), matiere('noir', (.03, .03, .035), .35)
boite(blanc, 0, PLANCHE, 0, PLANCHE, -30, -20)
persienne(blanc, 'persienne'), volet_plein(blanc, 'volet'), porte(blanc, laiton, 'porte'), cochere(blanc, laiton, 'cochere')
lames(blanc, 'rideau', 10.67, .4), lames(blanc, 'roulant', 5.33, .5), lambris(blanc, 'lambris'), garage(blanc, 'garage')
regard(blanc, 'regard'), avaloir(blanc, noir, 'avaloir')
alu, pneu = matiere('alu', (.72, .73, .75), .32, .6), matiere('pneu', (.035, .035, .037), .8)
jante(alu, pneu, noir, 'jante')
optiques(matiere('verre', (.8, .85, .9), .05), noir, matiere('chrome', (.8, .8, .82), .15, 1), matiere('rouge', (.42, .01, .012), .2),
         matiere('orange', (.75, .22, .02), .25), matiere('clair', (.8, .8, .8), .25))
boite(blanc, *[v for v in (case('uni')[0], case('uni')[2], case('uni')[1], case('uni')[3])], -6, 0)
photographie(Path(SORTIE) / 'menuiseries.png', False, 1.05, .235)

vide()
fer = matiere('fer', (.42, .42, .43), .45)
balcon_ancien(fer), balcon_simple(fer), antenne(matiere('zinc', (.3, .3, .32), .5))
panneau_routier(matiere('rouge', (.42, .012, .016), .4), matiere('bleu', (.02, .07, .3), .4), matiere('gris', (.4, .4, .4), .5))
vert, bois = feuillage(FEUILLES, OPACITE), matiere('brindille', (.13, .10, .055), .8)
rameau(vert, bois, 'rameau-a', 4), rameau(vert, bois, 'rameau-b', 11)
photographie(Path(SORTIE) / 'decoupes.png', True, 1.6, .55)
