"""Finitions des voitures et des passants de la rue : optiques taillées dans la carrosserie, poignées, rétroviseurs lisses, plaques sans texte,
repères de vitrage pour l'habitacle deviné, formes rondes. Repère d'une voiture : rue_voiture.py."""
import math

import numpy as np

from rue_commun import GLACE, Matiere, normales_nappe, peint

OMBRE = peint(0x070708, .05)
COQUE = peint(0x141517, .3)
MIROIR = Matiere('menuiseries', 0x20262A, GLACE, 1, 'uni')
PLAQUE = Matiere('menuiseries', 0xFFFFFF, 0, .15, 'plaque')
LONG, HAUT = 6.0, 2.0                    # m couverts par une unité d'UV des vitres (js/ui/street-shader.js, cabin)
COTE, BOUT = .5, .25                     # valeur du hasard : vitre latérale, pare-brise ou lunette


def uv_vitres(g, phis):
    """Place de chaque point du vitrage dans la voiture : le programme de rendu y dessine sièges et vitres d'en face."""
    uv = np.zeros((*g.shape[:2], 2))
    for j, p in enumerate(phis):
        bout = p < 45.5 or p > 134.5
        uv[:, j, 0] = (g[:, j, 2] + 1.2) / LONG if bout else (g[:, j, 0] + LONG / 2) / LONG
        uv[:, j, 1] = g[:, j, 1] / HAUT
    return uv


def optique(m, r, v, nappe, zone, case, matiere, p0, p1, bas, haut, bombe=.012, ns=4, np_=9):
    """Bloc optique bombé, posé dans une découpe sombre qui suit la tôle. p0 à p1 : du flanc vers le bout de la voiture. bas, haut : rangs
    de la pile (flanc, bout) : le bloc s'affine vers le flanc."""
    pile = v[zone]
    q = m.uv_case(case)
    for c in (1, -1):
        for marge, creux in ((.09, True), (0, False)):
            lignes = 1 if creux else ns
            a = np.linspace(-marge * .35 if creux else 0, 1 + (marge * .35 if creux else 0), np_ + 1)
            g, n = np.zeros((lignes + 1, np_ + 1, 3)), np.zeros((lignes + 1, np_ + 1, 3))
            uv = np.zeros((lignes + 1, np_ + 1, 2))
            for j, t in enumerate(a):
                f = np.clip(t, 0, 1) ** .75
                s0, s1 = bas[0] + (bas[1] - bas[0]) * f, haut[0] + (haut[1] - haut[0]) * f
                b = np.linspace(s0 - marge, s1 + marge, lignes + 1)
                colonne, normale = nappe(pile, v['milieu'], b, [p0 + (p1 - p0) * t], c)
                k = np.linspace(0, 1, lignes + 1)
                dome = .0035 if creux else .004 + bombe * np.sqrt(np.clip(np.sin(math.pi * k), 0, 1)) * math.sqrt(max(0, math.sin(math.pi * min(1, max(0, .06 + .9 * t)))))
                g[:, j] = colonne[:, 0] + normale[:, 0] * np.reshape(np.broadcast_to(dome, k.shape), (-1, 1))
                n[:, j] = normale[:, 0]
                uv[:, j] = [q[0] + (q[1] - q[0]) * np.clip(t, 0, 1) + (q[3] - q[0]) * x for x in k]
            if creux:
                _pose(m, r, g, n, OMBRE)
                continue
            lisse = normales_nappe(g)
            lisse = np.where((lisse * n).sum(2, keepdims=True) < 0, -lisse, lisse)
            _pose(m, r, g, lisse, matiere, uv)


def _pose(m, r, g, n, mat, uv=None, **o):
    """Nappe orientée d'après ses normales."""
    P, N = np.array([[r.p(*q) for q in l] for l in g]), n @ r.m
    for i in range(g.shape[0] - 1):
        for j in range(g.shape[1] - 1):
            ids = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
            if np.cross(P[ids[1]] - P[ids[0]], P[ids[3]] - P[ids[0]]) @ N[ids[0]] < 0:
                ids = ids[::-1]
            m.face([P[k] for k in ids], mat, normales=[N[k] for k in ids], uv=None if uv is None else [uv[k] for k in ids], alea=.5, **o)


def galet(m, r, centre, demi, mat, lignes=8, cotes=16, carre=.72, uv=None):
    """Volume rond un peu carré (super-ellipsoïde), normales lisses : rétroviseur, sac à dos."""
    ce, de = np.array(centre, float), np.array(demi, float)
    e = lambda x: np.sign(x) * np.abs(x) ** carre
    a, b = np.linspace(-math.pi / 2, math.pi / 2, lignes + 1), np.linspace(0, math.tau, cotes + 1)
    s = np.array([[(e(math.cos(x)) * e(math.cos(y)), e(math.sin(x)), e(math.cos(x)) * e(math.sin(y))) for y in b] for x in a])
    n = np.array([[(math.cos(x) * math.cos(y), math.sin(x), math.cos(x) * math.sin(y)) for y in b] for x in a]) / de
    _pose(m, r, ce + s * de, n / np.linalg.norm(n, axis=2, keepdims=True), mat, uv)


def retroviseurs(m, r, contour, v, peinture):
    x, y, z = contour(v['cabine'][0], v['milieu'], 56)
    for c in (1, -1):
        f = r.dans(x + .01, y + .075, c * (z + .125))
        galet(m, f, (0, 0, 0), (.062, .062, .098), peinture, 6, 12)
        galet(m, f, (.002, -.03, 0), (.063, .040, .097), COQUE, 4, 12)
        m.boite(f, -.03, .02, -.06, -.035, -c * .075 - .05, -c * .075 + .05, COQUE, 'dfghrb')
        _disque(m, f, -.0645, .046, .078, MIROIR)


def _disque(m, r, x, haut, large, mat):
    """Glace du rétroviseur, tournée vers l'arrière."""
    b = np.linspace(0, math.tau, 13)
    pts = [r.p(x, haut * abs(math.sin(t)) ** .7 * np.sign(math.sin(t)), large * abs(math.cos(t)) ** .7 * np.sign(math.cos(t))) for t in b]
    o = r.p(x, 0, 0)
    for p, q in zip(pts, pts[1:]):
        t = [o, p, q]
        if np.cross(p - o, q - o) @ (r.p(-1, 0, 0) - r.p(0, 0, 0)) < 0:
            t = t[::-1]
        m.face(t, mat, uv=[(.2, .5)] * 3, alea=.9)


def poignee(m, r, v, plaque, p, s, peinture):
    """Coupelle sombre, puis barrette de la couleur de la caisse, avec son ombre."""
    plaque(m, r, v, 'contours', s - .20, s + .13, p - 2.1, p + 2.1, OMBRE, .0035, None, 2, 4)
    plaque(m, r, v, 'contours', s - .05, s + .09, p - 1.95, p + 1.95, peinture, .024, None, 2, 4)
    plaque(m, r, v, 'contours', s - .075, s - .05, p - 1.95, p + 1.95, OMBRE, .020, None, 1, 4)


def plaques(m, r, v, hauteurs):
    """Plaques d'immatriculation avant et arrière : traits flous, rien de lisible."""
    pile, mil = v['contours'], v['milieu']
    from rue_voiture import lisse
    for sens, (bas, haut), phi in ((1, hauteurs[0], .02), (-1, hauteurs[1], 179.98)):
        a, b = lisse(pile, mil, bas, phi), lisse(pile, mil, haut, phi)
        x = max(a[0], b[0]) + .012 if sens > 0 else min(a[0], b[0]) - .012
        y = (a[1] + b[1]) / 2
        q = [r.p(x, y - .055, .26 * sens), r.p(x, y - .055, -.26 * sens), r.p(x, y + .055, -.26 * sens), r.p(x, y + .055, .26 * sens)]
        if np.cross(q[1] - q[0], q[3] - q[0]) @ (r.p(sens, 0, 0) - r.p(0, 0, 0)) < 0:
            q = [q[1], q[0], q[3], q[2]]
        m.face(q, PLAQUE, alea=.5)
        e = [r.p(x - sens * .006, y + v2, w) for v2, w in ((-.063, .268), (-.063, -.268), (.063, -.268), (.063, .268))]
        m.face(e if np.cross(e[1] - e[0], e[3] - e[0]) @ (r.p(sens, 0, 0) - r.p(0, 0, 0)) > 0 else e[::-1], OMBRE, alea=.5)
