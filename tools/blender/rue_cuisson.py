"""Lumière précalculée de la rue. Quatre éclairages séparés, chacun en niveaux de gris : ciel, soleil de 17 h, lampadaires, vitrines.
Le jeu les additionne avec la couleur et la force de l'heure : une seule cuisson sert de 17 h à la nuit.

Grandes surfaces : une image (UV1). Détails : quatre valeurs par sommet, lues sur une planche où chaque face a son petit carré de 4 texels."""
import math

import bpy
import numpy as np

import rue_blender as R
from rue_commun import FENETRE, GLACE, SOL, VITRINE
from rue_decor import ecrans, ecrans_virage
from rue_mobilier import verres

COTE, MARGE = 1024, 2                    # image de lumière finale, marge autour de chaque panneau (texels)
FIN = 2                                  # cuisson deux fois plus fine, puis réduite
BLOC, PLANCHE_V = 4, 1024
ECLAIRAGES = ('ciel', 'soleil', 'lampes', 'vitrines')
HAUT_SOLEIL, AZIMUT = 20.0, 35.0         # degrés : soleil bas, à gauche, derrière la salle


def vers_soleil():
    e, a = math.radians(HAUT_SOLEIL), math.radians(AZIMUT)
    return np.array((-math.cos(e) * math.cos(a), math.sin(e), math.cos(e) * math.sin(a)))


# --- Rangement des panneaux --------------------------------------------------------------------------------------

def range_panneaux(panneaux):
    """Rangement par étagères ; l'échelle est la plus grande qui tienne. Ajoute x, y, tw, th (texels) à chaque panneau."""
    def essai(k, ecrit=False):
        tailles = [(max(4, math.ceil(p['l'] * p['finesse'] * k)) + 2 * MARGE, max(4, math.ceil(p['h'] * p['finesse'] * k)) + 2 * MARGE) for p in panneaux]
        couches = [(0, 0, COTE)]                              # ligne d'horizon : (x, y, largeur)
        for i in sorted(range(len(tailles)), key=lambda j: (-tailles[j][1], -tailles[j][0])):
            w, h = tailles[i]
            if w > COTE:
                return False
            mieux = None
            for s in range(len(couches)):
                x, y, reste = couches[s][0], 0, w
                if x + w > COTE:
                    break
                for a, b, c in couches[s:]:
                    y = max(y, b)
                    reste -= c
                    if reste <= 0:
                        break
                if mieux is None or (y, x) < mieux:
                    mieux = (y, x)
            if mieux is None or mieux[0] + h > COTE:
                return False
            y, x = mieux
            neuf = []
            for a, b, c in couches:
                if a + c <= x or a >= x + w:
                    neuf.append((a, b, c))
                    continue
                if a < x:
                    neuf.append((a, b, x - a))
                if a + c > x + w:
                    neuf.append((x + w, b, a + c - x - w))
            couches = sorted([*neuf, (x, y + h, w)])
            if ecrit:
                panneaux[i].update(x=x + MARGE, y=y + MARGE, tw=w - 2 * MARGE, th=h - 2 * MARGE)
        return True

    bas, haut = .2, 3.0
    for _ in range(24):
        mi = (bas + haut) / 2
        bas, haut = (mi, haut) if essai(mi) else (bas, mi)
    essai(bas, True)
    return bas


def uv1_panneaux(t, panneaux):
    """Coordonnées dans l'image de lumière, pour les sommets des grandes surfaces ; -1 ailleurs."""
    uv = np.full((len(t['p']), 2), -1.0)
    for i, p in enumerate(panneaux):
        q = t['panneau'] == i
        d = t['p'][q] - p['r'].o
        a, b = np.clip(d @ p['r'].m[0] / p['l'], 0, 1), np.clip(d @ p['r'].m[1] / p['h'], 0, 1)
        uv[q] = np.stack(((p['x'] + a * p['tw']) / COTE, (p['y'] + b * p['th']) / COTE), 1)
    return uv


def uv_blocs(faces):
    """Un carré de BLOC texels par face ; triangle : la moitié du carré."""
    n = PLANCHE_V // BLOC
    if len(faces) > n * n:
        raise ValueError(f'{len(faces)} faces de détail : planche trop petite')
    out = []
    for i, f in enumerate(faces):
        x, y = (i % n) * BLOC, (i // n) * BLOC
        c = ((0, 0), (BLOC, 0), (BLOC, BLOC), (0, BLOC)) if len(f) == 4 else ((0, 0), (BLOC, 0), (0, BLOC))
        out += [((x + a) / PLANCHE_V, (y + b) / PLANCHE_V) for a, b in c]
    return np.array(out)


# --- Matières de cuisson -----------------------------------------------------------------------------------------

def mat_cuisson(nom, image, teinte=True, gris=None):
    m = bpy.data.materials.new(nom)
    nt = m.node_tree
    nt.nodes.clear()
    s, d = nt.nodes.new('ShaderNodeOutputMaterial'), nt.nodes.new('ShaderNodeBsdfDiffuse')
    nt.links.new(d.outputs[0], s.inputs['Surface'])
    if teinte:
        a = nt.nodes.new('ShaderNodeVertexColor')
        a.layer_name = 'teinte'
        nt.links.new(a.outputs['Color'], d.inputs['Color'])
    else:
        d.inputs['Color'].default_value = (*(gris,) * 3, 1)
    if image:
        i = nt.nodes.new('ShaderNodeTexImage')
        i.image = image
        nt.nodes.active = i
        u = nt.nodes.new('ShaderNodeUVMap')
        u.uv_map = 'UV1'
        nt.links.new(u.outputs['UV'], i.inputs['Vector'])
    return m


def mat_feuilles(decoupes):
    m = mat_cuisson('feuilles', None, True)
    nt = m.node_tree
    d = next(n for n in nt.nodes if n.type == 'BSDF_DIFFUSE')
    s = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
    i, v, x = nt.nodes.new('ShaderNodeTexImage'), nt.nodes.new('ShaderNodeBsdfTransparent'), nt.nodes.new('ShaderNodeMixShader')
    i.image = bpy.data.images.load(str(decoupes), check_existing=True)
    nt.links.new(i.outputs['Alpha'], x.inputs['Fac'])
    nt.links.new(v.outputs[0], x.inputs[1])
    nt.links.new(d.outputs[0], x.inputs[2])
    nt.links.new(x.outputs[0], s.inputs['Surface'])
    return m


def mat_lumineuse(nom, force):
    m = bpy.data.materials.new(nom)
    nt = m.node_tree
    nt.nodes.clear()
    s, e = nt.nodes.new('ShaderNodeOutputMaterial'), nt.nodes.new('ShaderNodeEmission')
    e.inputs['Strength'].default_value = force
    nt.links.new(e.outputs[0], s.inputs['Surface'])
    return m


def ecran(u0, u1, h, prof):
    """Immeuble du côté de la salle, invisible dans le jeu."""
    recul = .06 if prof <= 9 else .5                          # au droit de la vitrine, le mur est un peu en retrait
    bpy.ops.mesh.primitive_cube_add(size=1, location=R.b(((u0 + u1) / 2, h / 2, recul + prof / 2)))
    o = bpy.context.object
    o.scale = (u1 - u0 - .02, prof, h)
    o.data.materials.append(mat_cuisson('ecran', None, False, .42))
    # Souches de cheminée : elles dentellent le bas du soleil sur les façades d'en face.
    for k in range(int((u1 - u0) // 6)):
        bpy.ops.mesh.primitive_cube_add(size=1, location=R.b((u0 + 2 + 6 * k, h + .7, recul + 1.2)))
        bpy.context.object.scale = (1.1, .6, 1.5)


def ecran_virage(a, b, h):
    """Immeuble du côté de la salle, le long du virage."""
    a, b = np.array(a), np.array(b)
    dire = (b - a) / np.linalg.norm(b - a)
    dos = np.array((dire[1], -dire[0]))
    dos = dos if dos[1] < 0 else -dos
    me = bpy.data.meshes.new('ecran')
    coins = [a + dos * .06, b + dos * .06, b + dos * 9, a + dos * 9]
    me.from_pydata([tuple(R.b((c[0], v, -c[1]))) for v in (-.2, h) for c in coins], [], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)])
    me.materials.append(mat_cuisson('ecran', None, False, .42))
    bpy.context.scene.collection.objects.link(bpy.data.objects.new('ecran', me))


def plaque_lumineuse(points, mat):
    me = bpy.data.meshes.new('lueur')
    me.from_pydata([tuple(R.b(p)) for p in points], [], [(0, 1, 2, 3)])
    me.materials.append(mat)
    o = bpy.data.objects.new('lueur', me)
    bpy.context.scene.collection.objects.link(o)
    return o


def allume(t, faces):
    """Prépare les sources de chaque éclairage : { nom : [objets] }."""
    s = {n: [] for n in ECLAIRAGES}
    soleil = R.lampe('SUN', 'soleil', math.pi, angle=math.radians(1.2))
    R.vise(soleil, vers_soleil() * 100, (0, 0, 0))
    s['soleil'].append(soleil)
    for p, force in verres():
        l = R.lampe('POINT', 'lampe', 640 * force, shadow_soft_size=.09)
        l.location = R.b(p)
        s['lampes'].append(l)
    lueur = mat_lumineuse('lueur', 1.0)
    for f in faces:
        c, g = t['mat'][f[0]][:2]
        if g == VITRINE and t['teinte'][f[0]].max() > .01:
            p = t['p'][list(f)] + t['n'][f[0]] * .03
            s['vitrines'].append(plaque_lumineuse(p, lueur))
    s['vitrines'].append(plaque_lumineuse([SOL.p(4.6, .1, -.03), SOL.p(-4.6, .1, -.03), SOL.p(-4.6, 3.0, -.03), SOL.p(4.6, 3.0, -.03)], mat_lumineuse('salle', 1.25)))
    return s


# --- Cuisson -----------------------------------------------------------------------------------------------------

def cuit(objet, image, marge):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    objet.select_set(True)
    bpy.context.view_layer.objects.active = objet
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=marge, margin_type='EXTEND', use_clear=True)
    n = image.size[0]
    a = np.empty(n * n * 4, np.float32)
    image.pixels.foreach_get(a)
    a = a.reshape(n, n, 4)[..., :3]
    return a @ np.array([.2126, .7152, .0722], np.float32)


def cuisson(fixe, decoupes, image_decoupes, echantillons=192):
    """Renvoie (carte COTE x COTE x 4, lumière par coin des faces de détail, tables, UV1)."""
    t, td = fixe.tableaux(), decoupes.tableaux()
    k = range_panneaux(fixe.panneaux)
    print(f'Panneaux : {len(fixe.panneaux)}, échelle {k:.2f}')
    uv1 = uv1_panneaux(t, fixe.panneaux)
    plans = [f for f in t['faces'] if t['panneau'][f[0]] >= 0]
    details = [f for f in t['faces'] if t['panneau'][f[0]] < 0]
    # Les pièces des lanternes entourent leur ampoule : éclairées à part, elles ne font pas d'ombre aux lampes.
    centres = np.array([p for p, _ in verres()])
    lanterne = np.array([np.linalg.norm(centres - t['p'][list(f)].mean(0), axis=1).min() < .46 for f in details])
    details, abat = [f for f, k in zip(details, lanterne) if not k], [f for f, k in zip(details, lanterne) if k]
    sombre = np.isin(t['mat'][:, 1], (FENETRE, VITRINE, GLACE))
    vues = dict(t, teinte=np.where(sombre[:, None], .03, t['teinte']))
    R.vide()
    im_p = bpy.data.images.new('plans', COTE * FIN, COTE * FIN, float_buffer=True)
    im_d = bpy.data.images.new('details', PLANCHE_V, PLANCHE_V, float_buffer=True)
    for i in (im_p, im_d):
        i.colorspace_settings.name = 'Non-Color'
    op = R.objet('plans', vues, plans, uv1[[i for f in plans for i in f]], [mat_cuisson('plans', im_p)])
    od = R.objet('details', vues, details, uv_blocs(details), [mat_cuisson('details', im_d)])
    R.objet('feuilles', td, td['faces'], None, [mat_feuilles(image_decoupes)])
    oa = R.objet('abat-jour', vues, abat, None, [mat_cuisson('abat-jour', None)])
    socle = plaque_lumineuse([(-300, -.5, 300), (300, -.5, 300), (300, -.5, -300), (-300, -.5, -300)], mat_cuisson('lointain', None, False, .2))
    socle.name = 'lointain'                                    # aucun ciel sous l'horizon
    for e in ecrans():
        ecran(*e)
    for e in ecrans_virage():
        ecran_virage(*e)
    print(f'Faces : {len(plans)} planes, {len(details)} de détail, {len(abat)} de lanterne')
    s = R.cycles(echantillons)
    s.cycles.max_bounces, s.cycles.diffuse_bounces, s.cycles.transparent_max_bounces = 6, 4, 12
    s.cycles.sample_clamp_indirect = 4
    monde = R.ciel(None, 1.0)
    sources = allume(t, t['faces'])
    carte, coins = np.zeros((COTE, COTE, 4), np.float32), np.zeros((len(details), 4, 4), np.float32)
    for c, nom in enumerate(ECLAIRAGES):
        monde.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.0 if nom == 'ciel' else 0.0
        for n, l in sources.items():
            for o in l:
                o.hide_render = n != nom
        oa.hide_render = nom == 'lampes'
        a = cuit(op, im_p, 2 * FIN)
        carte[..., c] = a.reshape(COTE, FIN, COTE, FIN).mean((1, 3))
        coins[..., c] = lit_blocs(cuit(od, im_d, 0), details)
        print(f'CUIT {nom:9s} plans max {a.max():.2f} moyenne {a[a > 0].mean():.3f}, détails moyenne {coins[..., c].mean():.3f}')
    coins = np.concatenate((coins, np.tile(np.array((.55, .30, .55, .12), np.float32), (len(abat), 4, 1))))
    return carte, coins, t, uv1, details + abat


def lit_blocs(a, faces):
    """Valeur à chaque coin de face : le texel du coin, adouci par ses voisins ; un coin noyé dans un mur garde un tiers de la moyenne."""
    n = PLANCHE_V // BLOC
    g = a.reshape(n, BLOC, n, BLOC).transpose(0, 2, 1, 3).reshape(-1, BLOC, BLOC)[:len(faces)]      # bloc, y, x
    out = np.zeros((len(faces), 4), np.float32)
    quatre = np.array([len(f) == 4 for f in faces])
    f = BLOC - 1
    adouci = lambda y, x, dy, dx: .5 * g[:, y, x] + .2 * (g[:, y + dy, x] + g[:, y, x + dx]) + .1 * g[:, y + dy, x + dx]
    q = np.stack((adouci(0, 0, 1, 1), adouci(0, f, 1, -1), adouci(f, f, -1, -1), adouci(f, 0, -1, 1)), 1)
    out[quatre] = np.maximum(q, g.mean((1, 2))[:, None] * .34)[quatre]
    tri = np.stack((g[:, 0, 0], g[:, 0, f - 1], g[:, f - 1, 0], g[:, 0, 0]), 1)
    out[~quatre] = tri[~quatre]
    return out
