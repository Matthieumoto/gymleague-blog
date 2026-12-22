"""Voitures génériques : carrosserie tendue sur une pile de contours, sans marque, plaques sans texte. Repère local : u vers l'avant, v vers le haut,
w vers la gauche du véhicule ; origine au sol, au milieu.

Un contour = (avant, arrière, demi-largeur, hauteur à l'avant, au milieu, à l'arrière, exposant). Du bas de caisse au pavillon."""
import math

import numpy as np

from rue_commun import CARROSSERIE, FEU, GLACE, PHARE, Matiere, bois, peint
from rue_finitions import BOUT, COTE, optique, plaques, poignee, retroviseurs, uv_vitres

NOIR = peint(0x17181A, .22)
JOINT = peint(0x08090A, .05)
VITRE = peint(0x20262A, 1, GLACE)
SOUS = peint(0x0C0C0D, 0)

CAISSE = {
    'citadine': dict(roues=(1.24, -1.27), rayon=.305, milieu=-.22, contours=[
        (1.86, -1.88, .78, .20, .19, .24, 5), (1.95, -1.94, .84, .25, .23, .28, 5), (2.01, -1.99, .872, .40, .40, .42, 4.6), (2.015, -2.00, .882, .53, .55, .56, 4.4), (1.97, -1.985, .88, .66, .70, .70, 4.2),
        (1.89, -1.965, .866, .755, .855, .86, 4), (1.80, -1.93, .835, .80, .905, .95, 4), (1.45, -1.88, .800, .885, .93, .975, 4), (1.00, -1.82, .775, .955, .945, .985, 4.4)],
        cabine=[(1.00, -1.82, .775, .955, .945, .985, 4.4), (.74, -1.76, .735, 1.12, 1.11, 1.14, 4.6), (.45, -1.66, .69, 1.29, 1.28, 1.29, 4.8), (.24, -1.54, .645, 1.395, 1.395, 1.385, 4.8), (.10, -1.44, .57, 1.438, 1.44, 1.425, 4), (-.10, -1.25, .36, 1.462, 1.47, 1.45, 3), (-.35, -.95, .02, 1.468, 1.475, 1.462, 2)]),
    # Familiale haute, 4,33 m : passages de roue et vitrage hauts, porte-à-faux courts.
    'break': dict(roues=(1.33, -1.33), rayon=.345, milieu=-.15, contours=[
        (1.98, -2.03, .81, .25, .24, .30, 5), (2.07, -2.09, .865, .30, .28, .34, 5), (2.13, -2.145, .900, .46, .46, .50, 4.6), (2.135, -2.155, .910, .60, .62, .64, 4.4), (2.09, -2.145, .906, .74, .78, .80, 4.2),
        (2.00, -2.13, .892, .84, .94, .97, 4), (1.90, -2.105, .862, .885, .99, 1.035, 4), (1.50, -2.07, .826, .985, 1.015, 1.065, 4), (1.02, -2.03, .80, 1.055, 1.03, 1.075, 4.4)],
        cabine=[(1.02, -2.03, .80, 1.055, 1.03, 1.075, 4.4), (.74, -1.97, .76, 1.23, 1.215, 1.24, 4.8), (.44, -1.86, .715, 1.41, 1.40, 1.405, 5), (.21, -1.74, .67, 1.525, 1.525, 1.515, 5), (.06, -1.65, .59, 1.575, 1.578, 1.562, 4), (-.14, -1.45, .37, 1.60, 1.605, 1.588, 3), (-.38, -1.18, .02, 1.607, 1.611, 1.595, 2)]),
    'fourgonnette': dict(roues=(1.36, -1.42), rayon=.325, milieu=.05, contours=[
        (2.00, -2.16, .82, .22, .21, .27, 6), (2.09, -2.19, .87, .28, .25, .32, 6), (2.15, -2.21, .90, .44, .42, .46, 5.4), (2.155, -2.21, .91, .60, .58, .60, 5), (2.11, -2.205, .91, .74, .74, .74, 5),
        (2.02, -2.20, .90, .85, .93, .92, 5), (1.92, -2.195, .885, .91, 1.0, 1.02, 5), (1.66, -2.19, .87, .98, 1.03, 1.06, 5.4), (1.34, -2.185, .86, 1.05, 1.05, 1.08, 6)],
        cabine=[(1.34, -2.185, .86, 1.05, 1.05, 1.08, 6), (1.10, -2.17, .84, 1.27, 1.26, 1.28, 6), (.84, -2.15, .82, 1.50, 1.49, 1.50, 6.4), (.62, -2.13, .795, 1.68, 1.68, 1.68, 6.4), (.45, -2.06, .72, 1.775, 1.785, 1.775, 5), (.15, -1.85, .45, 1.81, 1.82, 1.81, 3), (-.2, -1.5, .02, 1.815, 1.825, 1.815, 2)]),
}


def contour(c, milieu, q):
    """Point du contour au repère q : 0 = milieu de l'avant, 45 = coin avant, 90 = milieu du flanc, 135 = coin arrière, 180 = arrière.
    Entre deux coins, q avance à pas égaux le long de la face."""
    av, ar, w, ya, ym, yr, n = c
    coin = .5 ** (1 / n)
    if 45 <= q <= 135:
        x = coin * (90 - q) / 45
        co = math.copysign(abs(x) ** (n / 2), x)
        si = math.sqrt(max(0, 1 - co * co))
    else:
        z = coin * min(q, 180 - q) / 45
        si = z ** (n / 2)
        co = math.copysign(math.sqrt(1 - si * si), 90 - q)
    x = milieu + ((av - milieu) if co > 0 else (milieu - ar)) * math.copysign(abs(co) ** (2 / n), co)
    t = abs(co) ** 1.5
    return np.array((x, ym + ((ya if co > 0 else yr) - ym) * t, w * abs(si) ** (2 / n)))


def lisse(pile, milieu, s, phi):
    """Point de la peau : s = rang réel dans la pile, interpolé par Catmull-Rom."""
    i = min(int(s), len(pile) - 2)
    t = s - i
    q = [contour(pile[min(max(k, 0), len(pile) - 1)], milieu, phi) for k in (i - 1, i, i + 1, i + 2)]
    if i == 0:
        q[0] = 2 * q[1] - q[2]
    if i == len(pile) - 2:
        q[3] = 2 * q[2] - q[1]
    return .5 * (2 * q[1] + (q[2] - q[0]) * t + (2 * q[0] - 5 * q[1] + 4 * q[2] - q[3]) * t * t + (3 * q[1] - q[0] - 3 * q[2] + q[3]) * t ** 3)


def nappe(pile, milieu, ss, phis, cote, ecart=0.0):
    """Morceau de peau et ses normales vers l'extérieur ; cote : +1 gauche, -1 droite."""
    g = np.array([[lisse(pile, milieu, s, p) for p in phis] for s in ss])
    e = .02
    n = np.zeros_like(g)
    for i, s in enumerate(ss):
        for j, p in enumerate(phis):
            a = lisse(pile, milieu, min(s + e, len(pile) - 1), p) - lisse(pile, milieu, max(s - e, 0), p)
            q0, q1 = max(p - .5, .02), min(p + .5, 179.98)
            b = lisse(pile, milieu, s, q1) - lisse(pile, milieu, s, q0)
            v = np.cross(a, b)
            n[i, j] = v / max(np.linalg.norm(v), 1e-9)
    g = g + n * ecart
    if cote < 0:
        g, n = g * (1, 1, -1), n * (1, 1, -1)
    return g, n


def pose(m, r, g, n, mat, cote, uv=None, saute=None, **o):
    """Ajoute la nappe au maillage, orientée vers l'extérieur."""
    P, N = np.array([[r.p(*q) for q in l] for l in g]), n @ r.m
    for i in range(g.shape[0] - 1):
        for j in range(g.shape[1] - 1):
            if saute and saute(i, j):
                continue
            ids = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
            f = np.cross(P[ids[1]] - P[ids[0]], P[ids[3]] - P[ids[0]])
            if f @ N[ids[0]] < 0:
                ids = ids[::-1]
            m.face([P[k] for k in ids], mat, normales=[N[k] for k in ids], uv=None if uv is None else [uv[k] for k in ids], **o)


def plaque(m, r, v, zone, s0, s1, p0, p1, mat, ecart=.004, case=None, ns=2, np_=4, cotes=(1, -1), **o):
    """Pièce rapportée épousant la peau (feux, joints, baguettes) entre deux rangs et deux angles."""
    pile = v[zone]
    ss, ph = np.linspace(s0, s1, ns + 1), np.linspace(p0, p1, np_ + 1)
    for c in cotes:
        g, n = nappe(pile, v['milieu'], ss, ph, c, ecart)
        uv = None
        if case:
            q = m.uv_case(case)
            uv = np.array([[q[0] + (q[1] - q[0]) * (j / np_ if c > 0 else 1 - j / np_) + (q[3] - q[0]) * i / ns for j in range(np_ + 1)] for i in range(ns + 1)])
        pose(m, r, g, n, mat, c, uv, alea=.5, **o)


PHIS = [0, 12, 24, 33, 40, 44, 47, 51, 57, 65, 73, 81, 89, 91.5, 99, 107, 115, 123, 129, 133, 136, 140, 147, 157, 168, 180]
PHIS_LOIN = [0, 18, 33, 42, 48, 58, 74, 89, 92, 106, 122, 132, 138, 150, 180]


def voiture(m, r, modele, teinte, fin=True):
    """Dessine un véhicule dans le repère r (u vers l'avant). `fin` : version proche."""
    v = CAISSE[modele]
    mil, phis = v['milieu'], PHIS if fin else PHIS_LOIN
    peinture = peint(teinte, 1, CARROSSERIE)
    n = len(v['contours']) - 1
    ss = np.linspace(0, n, n * (2 if fin else 1) + 1)
    for c in (1, -1):
        g, no = nappe(v['contours'], mil, ss, phis, c)
        bas = 2 if fin else 1
        pose(m, r, g[:bas + 1], no[:bas + 1], NOIR, c, alea=.5)
        pose(m, r, g[bas:], no[bas:], peinture, c, alea=.5)
        # Cabine : vitres entre les montants, pavillon peint.
        sc = [0, .5, 1, 1.5, 2, 2.6, 3, 3.5, 4, 5, 6] if fin else [0, 1, 2, 2.7, 3.4, 4.5, 6]
        g, no = nappe(v['cabine'], mil, sc, phis, c)
        haut = sc.index(2.6 if fin else 2.7)
        plein = modele == 'fourgonnette'

        def vitre(i, j):
            a, b = phis[j], phis[j + 1]
            if i >= haut:
                return False
            if plein and a >= 73:                        # tôle derrière les portes avant
                return False
            montants = ((44, 47), (89, 91.5), (129, 136)) if fin else ((42, 48), (89, 92), (132, 138))
            return not any(a >= x - .1 and b <= y + .1 for x, y in montants)

        central = lambda j: not plein and phis[j] == 89
        pose(m, r, g, no, peinture, c, saute=lambda i, j: vitre(i, j) or (central(j) and i < haut), alea=.5)
        pose(m, r, g, no, NOIR, c, saute=lambda i, j: vitre(i, j) or not (central(j) and i < haut), alea=.5)
        uv, bout = uv_vitres(g, phis), lambda j: phis[j + 1] < 45.5 or phis[j] > 134.5
        pose(m, r, g, no, VITRE, c, uv, saute=lambda i, j: not vitre(i, j) or bout(j), alea=COTE)
        pose(m, r, g, no, VITRE, c, uv, saute=lambda i, j: not vitre(i, j) or not bout(j), alea=BOUT)
    # Dessous
    b = np.array([contour(v['contours'][0], mil, p) for p in phis])
    for p, q in zip(b, b[1:]):
        m.face([r.p(p[0], p[1], -p[2]), r.p(q[0], q[1], -q[2]), r.p(q[0], q[1], q[2]), r.p(p[0], p[1], p[2])], SOUS)
    accessoires(m, r, v, modele, peinture, fin)
    for x in v['roues']:
        for c in (1, -1):
            roue(m, r, v, x, c, fin, peinture)


def accessoires(m, r, v, modele, peinture, fin):
    ph, fe = Matiere('menuiseries', 0xFFFFFF, PHARE, 1, 'phare'), Matiere('menuiseries', 0xF4F4F4, FEU, .9, 'optique')
    camion = modele == 'fourgonnette'
    grain = (4, 9) if fin else (2, 4)
    optique(m, r, v, nappe, 'contours', 'phare', ph, 50, 25, (4.75, 4.0), (5.3, 5.0), .010, *grain)
    if camion:
        optique(m, r, v, nappe, 'contours', 'optique', fe, 131.5, 142, (4.6, 4.3), (7.1, 7.3), .012, *grain)
    elif modele == 'break':
        optique(m, r, v, nappe, 'contours', 'optique', fe, 124, 156, (5.75, 4.95), (6.55, 6.35), .012, *grain)
    else:
        optique(m, r, v, nappe, 'contours', 'optique', fe, 127, 151, (5.3, 4.35), (6.5, 6.1), .014, *grain)
    plaques(m, r, v, ((2.75, 3.2), (3.3, 3.75) if not camion else (3.6, 4.05)))
    plaque(m, r, v, 'contours', 1.5, 2.6, 0, 24, bois('calandre', 0x9A9A9A, .2), .006, 'calandre', 1, 4)
    plaque(m, r, v, 'contours', 4.15, 4.7, 0, 22, NOIR, .006, None, 1, 4)
    if not fin:
        return
    # Joints de portes, de capot et de hayon ; baguette ; poignées ; joncs de vitres.
    avant, milieu, arriere = (68, 88, 112) if camion else (68, 90.2, 114)
    for p in (avant, milieu, arriere):
        plaque(m, r, v, 'contours', 1.6, 7.9, p - .13, p + .13, JOINT, .003, None, 8, 1)
    plaque(m, r, v, 'contours', 1.55, 1.62, avant, arriere, JOINT, .003, None, 1, 8)
    plaque(m, r, v, 'contours', 5.5, 5.56, 0, 44, JOINT, .003, None, 1, 8)
    plaque(m, r, v, 'contours', 2.75, 2.95, 62, 116, NOIR, .008, None, 1, 8)
    for p in (milieu - 3.4, arriere - 3.4):
        poignee(m, r, v, plaque, p, 5.35 if not camion else 5.6, peinture)
    fin_vitre = 91.5 if camion else 129
    plaque(m, r, v, 'cabine', .02, .12, 47, fin_vitre, JOINT, .004, None, 1, 14)
    plaque(m, r, v, 'cabine', 2.52, 2.62, 47, fin_vitre, JOINT, .004, None, 1, 14)
    # Rétroviseurs
    retroviseurs(m, r, contour, v, peinture)


def roue(m, r, v, x, c, fin, peinture):
    """Passage de roue noir, lèvre d'aile, pneu et jante photographiée à plat."""
    ra = v['rayon']
    k = 18 if fin else 12
    w = contour(v['contours'][2], v['milieu'], 90)[2]
    f = r.dans(x, ra, 0)
    z = lambda y, e: c * (w + e)
    ang = np.linspace(-.16, math.pi + .16, k + 1)
    R = ra * 1.16
    pt = lambda a, q, e: f.p(q * math.cos(a), q * math.sin(a), z(0, e))
    for a, b in zip(ang, ang[1:]):
        t = [f.p(0, 0, z(0, .008)), pt(a, R, .008), pt(b, R, .008)]
        m.face(t if c > 0 else t[::-1], JOINT, uv=m.uv_case('uni', 3))
        q = [pt(a, R, .010), pt(a, R * 1.075, .001), pt(b, R * 1.075, .001), pt(b, R, .010)]
        no = [np.array((math.cos(s) * .5, math.sin(s) * .5, c * .8)) @ r.m for s in (a, a, b, b)]
        m.face(q if c > 0 else q[::-1], peinture, normales=no if c > 0 else no[::-1], alea=.5)
    n = 24 if fin else 14
    an = np.linspace(0, math.tau, n + 1)
    e, ca = .022, m.uv_case('jante')
    ce, de = ca.mean(0), (ca[2] - ca[0]) / 2 * .985
    ja = bois('jante', 0xC2C4C6, .25)
    for a, b in zip(an, an[1:]):
        t, u = [f.p(0, 0, z(0, e)), pt(a, ra, e), pt(b, ra, e)], [ce, ce + de * (math.cos(a), math.sin(a)), ce + de * (math.cos(b), math.sin(b))]
        m.face(t if c > 0 else t[::-1], ja, uv=u if c > 0 else u[::-1], alea=.5)
        q = [pt(a, ra, e), pt(a, ra, e - .2), pt(b, ra, e - .2), pt(b, ra, e)]
        m.face(q if c > 0 else q[::-1], JOINT)
