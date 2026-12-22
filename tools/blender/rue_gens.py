"""Passant lointain : une silhouette articulée unique, habillée à l'exécution (js/ui/street-life.js). Repère : u vers l'avant, v en haut.

Chaque face porte dans `alea` la partie habillée (0 peau, 1 haut, 2 pantalon, 3 chaussures, 4 cheveux, 5 sac) et dans `membre` son os :
0 tronc, 1 et 2 cuisse et jambe gauches, 3 et 4 droites, 5 et 6 bras et avant-bras gauches, 7 et 8 droits."""
import math

import numpy as np

from rue_commun import SOL, Maille, normales_nappe, peint
from rue_finitions import galet

GRISE = peint(0xFFFFFF, .05)
PEAU, VESTE, PANTALON, CHAUSSURE, CHEVEUX, SAC = range(6)
HANCHE, GENOU, EPAULE, COUDE = .93, .50, 1.42, 1.13


def manchon(m, anneaux, partie, membre, cotes=8, ferme=(True, True)):
    """Tube lisse passant par des anneaux elliptiques (hauteur, rayon avant, rayon côté, centre avant, centre côté)."""
    ang = np.linspace(0, math.tau, cotes + 1)
    g = np.array([[(cx + rx * math.cos(a), y, cz + rz * math.sin(a)) for a in ang] for y, rx, rz, cx, cz in anneaux])
    n = normales_nappe(g)
    n[:, 0] = n[:, -1] = (n[:, 0] + n[:, -1]) / 2
    centre = g[:, :-1].mean(1, keepdims=True)
    n = np.where(((n * (g - centre)).sum(2, keepdims=True)) < 0, -n, n)
    bas = anneaux[0][0] > anneaux[-1][0]
    for i in range(len(anneaux) - 1):
        for j in range(cotes):
            k = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
            k = k if bas else k[::-1]
            m.membre += [membre] * 4
            m.face([g[q] for q in k], GRISE, normales=[n[q] for q in k], alea=partie / 8)
    for bout, i in zip(ferme, (0, len(anneaux) - 1)):
        if bout:
            c, haut = centre[i, 0], g[i][0][1] >= centre[:, 0, 1].mean()
            for j in range(cotes):
                t = [c, g[i, j + 1], g[i, j]] if haut else [c, g[i, j], g[i, j + 1]]
                m.membre += [membre] * 3
                m.face(t, GRISE, uv=m.uv_case('uni', 3), normales=[(0, 1.0 if haut else -1.0, 0)] * 3, alea=partie / 8)


def rond(m, centre, demi, partie, lignes, cotes):
    """Volume rond du tronc, dans la partie habillée donnée."""
    avant = len(m.p)
    galet(m, SOL, centre, demi, GRISE, lignes, cotes, .85)
    m.membre += [0] * (len(m.p) - avant)
    m.mat[avant:] = [(a, b, c, partie / 8) for a, b, c, _ in m.mat[avant:]]


def passant():
    m = Maille(7)
    m.membre = []
    # Tête, cheveux, cou
    manchon(m, [(1.755, .02, .02, .0, 0), (1.74, .065, .055, .005, 0), (1.69, .095, .078, .008, 0), (1.62, .100, .080, .012, 0), (1.56, .085, .066, .018, 0), (1.52, .055, .045, .02, 0)], PEAU, 0, 10)
    manchon(m, [(1.775, .03, .03, -.012, 0), (1.755, .088, .078, -.012, 0), (1.70, .110, .092, -.018, 0), (1.64, .088, .088, -.038, 0), (1.57, .060, .070, -.050, 0)], CHEVEUX, 0, 10)
    manchon(m, [(1.54, .052, .050, .0, 0), (1.44, .058, .062, -.01, 0)], PEAU, 0, 8, (False, False))
    # Manteau jusqu'à mi-cuisse, écharpe
    manchon(m, [(1.485, .065, .075, -.01, 0), (1.455, .090, .150, -.012, 0), (1.40, .112, .205, -.010, 0), (1.28, .128, .205, .0, 0), (1.12, .118, .178, .005, 0), (1.00, .124, .178, .004, 0), (.90, .135, .188, .0, 0), (.76, .145, .192, .0, 0)], VESTE, 0, 12)
    manchon(m, [(1.52, .07, .072, .005, 0), (1.47, .088, .092, .01, 0), (1.43, .075, .08, .02, 0)], SAC, 0, 8)
    for c, (cu, ja, br, av) in ((1, (1, 2, 5, 6)), (-1, (3, 4, 7, 8))):
        z = c * .092
        manchon(m, [(.95, .092, .088, .0, z), (.75, .083, .080, .006, z), (.50, .060, .058, .010, z)], PANTALON, cu, 8, (False, True))
        manchon(m, [(.53, .060, .058, .010, z), (.34, .060, .056, -.008, z), (.08, .050, .048, -.012, z)], PANTALON, ja, 8, (True, True))
        manchon(m, [(.10, .050, .044, -.01, z), (.055, .095, .046, .03, z), (.0, .130, .050, .055, z)], CHAUSSURE, ja, 8)
        x = c * .235
        manchon(m, [(1.445, .05, .045, -.01, c * .20), (1.38, .060, .055, -.01, x), (1.12, .048, .046, -.005, c * .245)], VESTE, br, 7)
        manchon(m, [(1.15, .048, .046, -.005, c * .245), (.92, .040, .038, .010, c * .240)], VESTE, av, 7)
        manchon(m, [(.93, .030, .024, .012, c * .238), (.86, .040, .022, .016, c * .236), (.78, .028, .018, .02, c * .234)], PEAU, av, 6)
    rond(m, (-.175, 1.19, 0), (.085, .19, .145), SAC, 5, 10)      # sac à dos souple
    rond(m, (-.225, 1.13, 0), (.045, .085, .105), SAC, 4, 8)      # sa poche
    rond(m, (.108, 1.625, 0), (.022, .026, .014), PEAU, 4, 6)      # nez
    for c in (1, -1):
        rond(m, (.004, 1.63, c * .082), (.018, .030, .012), PEAU, 3, 6)      # oreilles
    return m
