"""Sol de la rue : trottoirs, bordures, caniveaux, chaussée bombée, passage piéton, regards, reprises d'enrobé, ruelle, virage."""
import math

import numpy as np

from rue_commun import SOL, Matiere, Repere, bois

# Profondeurs depuis la façade de la salle (m) et niveaux.
FACADE, TROTTOIR_A, BORD_A, CANIV_A, CANIV_B, BORD_B, TROTTOIR_B = 12.0, 3.2, 3.36, 3.66, 9.0, 9.3, 9.46
HAUT, FIL, BOMBE = -.02, -.155, .07
GAUCHE, DROITE, FOND = -20.5, 44.0, 52.0
RUELLE = (5.7, 10.2, 38.0)               # début, fin, profondeur du fond
VIRAGE = ((-20.5, 12.0), (-28.96, 8.92), (-35.65, 2.90), (-40.65, -5.76))      # pied des façades d'en face, à gauche

DALLE = Matiere('dalles', 0x9E9A92, 0, .05)
DALLE_B = Matiere('dalles', 0x96938C, 0, .04)
GRANIT = Matiere('enduit', 0x9A9892, 0, .08, '', .4)
PAVE = Matiere('paves', 0x77746E, 0, .08)
ENROBE = Matiere('asphalte', 0x656464, 0, .14)
PEINTURE = Matiere('asphalte', 0xBDBAB1, 0, .08)
TERRE = Matiere('ecorce', 0x5A4A38, 0, 0, '', 1.4)
A_PLAT = dict(eu=(1, 0, 0), ev=(0, 0, -1), ew=(0, 1, 0))      # panneau au sol : u, puis profondeur


def niveau(d):
    """Hauteur de la chaussée à la profondeur d : bombement parabolique."""
    t = (d - CANIV_A) / (CANIV_B - CANIV_A)
    return FIL + BOMBE * 4 * t * (1 - t) if 0 <= t <= 1 else FIL


def voie_basse(d):
    """Hauteur des facettes de la chaussée : un peu sous l'arc, entre deux lignes de sommets (même découpe que `plan`)."""
    ds = np.linspace(CANIV_A, CANIV_B, max(1, math.ceil((CANIV_B - CANIV_A) / .9)) + 1)
    return float(np.interp(d, ds, [niveau(x) for x in ds]))


def plan(m, panneau, u0, u1, d0, d1, mat, h=None, pas=None, colle=0.0, **o):
    """Rectangle de sol, découpé dans la largeur pour suivre le bombement."""
    f = (lambda d: h) if h is not None else niveau
    n = 1 if h is not None else max(1, math.ceil((d1 - d0) / .9))
    ds = np.linspace(d0, d1, n + 1)
    k = max(1, round((u1 - u0) / pas)) if pas else 1
    us = np.linspace(u0, u1, k + 1)
    for a, b in zip(us, us[1:]):
        for c, e in zip(ds, ds[1:]):
            m.face([(a, f(c) + colle, -c), (b, f(c) + colle, -c), (b, f(e) + colle, -e), (a, f(e) + colle, -e)], mat, panneau=panneau, **o)


def disque(m, panneau, u, d, r, mat, case):
    n = 20
    c = m.uv_case(case)
    centre, demi = c.mean(0), (c[2] - c[0]) / 2
    ang = np.linspace(0, math.tau, n + 1)
    for a, b in zip(ang, ang[1:]):
        pose = lambda x, z: (x, voie_basse(z) + .006, -z)
        m.face([pose(u, d), pose(u + r * math.cos(a), d + r * math.sin(a)), pose(u + r * math.cos(b), d + r * math.sin(b))], mat, panneau=panneau,
               uv=[centre, centre + demi * (math.cos(a), math.sin(a)), centre + demi * (math.cos(b), math.sin(b))])


def bordure(m, u0, u1, d0, d1, sens, long=1.0):
    """Pierres de bordure posées bout à bout. sens : +1 si la chaussée est du côté des grandes profondeurs."""
    n = round((u1 - u0) / long)
    for i in range(n):
        a, b = u0 + (u1 - u0) * i / n, u0 + (u1 - u0) * (i + 1) / n
        nu, e = m.g.uniform(.80, 1.08), m.g.uniform(-.004, .002)
        P = lambda u, v, d: (u, v + e, -d)
        ch, bas = .018, FIL - .03
        x, y = (d1, d0) if sens > 0 else (d0, d1)      # x : arête côté chaussée
        q = -ch if sens > 0 else ch
        haut = [P(a, HAUT, min(y, x + q)), P(b, HAUT, min(y, x + q)), P(b, HAUT, max(y, x + q)), P(a, HAUT, max(y, x + q))]
        m.face(haut, GRANIT, nuance=nu)
        biais = [P(a, HAUT, x + q), P(b, HAUT, x + q), P(b, HAUT - ch, x), P(a, HAUT - ch, x)]
        face = [P(a, HAUT - ch, x), P(b, HAUT - ch, x), P(b, bas, x), P(a, bas, x)]
        for f in (biais, face):
            m.face(f if sens > 0 else f[::-1], GRANIT, nuance=nu * .97)


def droit(m):
    """Partie droite, de GAUCHE à DROITE."""
    # Trottoir de la salle : trois panneaux, le plus fin devant la vitrine.
    for a, b, f, h in ((GAUCHE, -7.0, 13, None), (-7.0, 7.0, 30, None), (7.0, DROITE, 10, None)):
        p = m.ouvre(Repere((a, HAUT, 0), **A_PLAT), b - a, TROTTOIR_A, f, 'trottoir')
        plan(m, p, a, b, 0, TROTTOIR_A, DALLE, HAUT, 4)
        for u in (-3.6, 12.4, -12.6):                                  # pieds d'arbre
            if a < u < b:
                plan(m, p, u - .62, u + .62, 1.86, 3.1, TERRE, HAUT + .004)
                for q in ((u - .68, u - .62, 1.8, 3.16), (u + .62, u + .68, 1.8, 3.16), (u - .62, u + .62, 1.8, 1.86), (u - .62, u + .62, 3.1, 3.16)):
                    plan(m, p, *q, GRANIT, HAUT + .012)
    voies = [(a, b, m.ouvre(Repere((a, FIL, -BORD_A), **A_PLAT), b - a, BORD_B - BORD_A, f, 'chaussee')) for a, b, f in ((GAUCHE, -7.6, 13), (-7.6, 9.0, 21), (9.0, 27.0, 13), (27.0, DROITE, 8))]
    voie = lambda u: next(p for a, b, p in voies if a <= u <= b)
    for a, b, p in voies:
        plan(m, p, a, b, BORD_A, CANIV_A, PAVE, FIL, 8)
        plan(m, p, a, b, CANIV_A, CANIV_B, ENROBE, None, 8)
        plan(m, p, a, b, CANIV_B, BORD_B, PAVE, FIL, 8)
    # Passage piéton : bandes de 50 cm parallèles à la marche des voitures.
    for i in range(6):
        d = CANIV_A + .12 + i * .92
        plan(m, voie(4), 2.55, 5.35, d, d + .5, PEINTURE, colle=.004, nuance=m.g.uniform(.82, 1.02))
    # Places de stationnement : retours en T.
    for u in (-14.9, -9.9, -4.95, .35, 13.2, 18.2, 23.2):
        p = voie(u)
        plan(m, p, u, u + .1, 6.95, 8.9, PEINTURE, colle=.004, nuance=.8)
        plan(m, p, u - .45, u + .55, 6.88, 6.98, PEINTURE, colle=.004, nuance=.8)
    # Reprises d'enrobé, tranchée, joint coulé.
    for u0, u1, d0, d1, t in ((-9.4, -7.8, 4.1, 5.9, 0x3F3F3F), (6.4, 6.95, CANIV_A, CANIV_B, 0x464645), (-2.3, 1.6, 5.1, 5.75, 0x4B4A49), (15, 17.6, 3.9, 6.2, 0x434342), (-17, -16.4, CANIV_A, CANIV_B, 0x454545)):
        plan(m, voie(u0), u0, u1, d0, d1, Matiere('asphalte', t, 0, .16, '', 1.13), colle=.0025)
    for u, d in ((-1.1, 4.75), (8.6, 6.1), (-11.8, 6.6), (20.5, 5.4)):
        disque(m, voie(u), u, d, .36, bois('regard', 0x4C4B4A, .3), 'regard')
    for u, d in ((-6.2, 3.51), (11.6, 3.51), (-8.4, 9.15)):
        plan(m, voie(u), u - .32, u + .32, d - .13, d + .13, bois('avaloir', 0x55524E, .2), FIL + .003, uv=m.uv_case('avaloir'))
    bordure(m, GAUCHE, DROITE, TROTTOIR_A, BORD_A, 1)
    bordure(m, GAUCHE, RUELLE[0] + .5, BORD_B, TROTTOIR_B, -1)
    bordure(m, RUELLE[1] - .5, DROITE, BORD_B, TROTTOIR_B, -1)
    # Trottoir d'en face, coupé par la ruelle.
    for a, b in ((GAUCHE, RUELLE[0] + .5), (RUELLE[1] - .5, DROITE)):
        q = m.ouvre(Repere((a, HAUT, -TROTTOIR_B), **A_PLAT), b - a, FACADE - TROTTOIR_B, 14, 'trottoir-b')
        plan(m, q, a, b, TROTTOIR_B, FACADE, DALLE_B, HAUT, 5)
    a, b, fin = RUELLE
    for u, s in ((a + .5, 1), (b - .5, -1)):                           # chants du trottoir de part et d'autre de la ruelle
        f = [(u, FIL - .02, -BORD_B), (u, FIL - .02, -FACADE), (u, HAUT, -FACADE), (u, HAUT, -BORD_B)]
        m.face(f if s > 0 else f[::-1], GRANIT)
    q = m.ouvre(Repere((a, FIL, -BORD_B), **A_PLAT), b - a, fin - BORD_B, 9, 'ruelle')
    pente = lambda d: FIL + .14 * min(1, max(0, (d - BORD_B) / 2.7))      # au pied des murs, au niveau du trottoir
    mi = (a + b) / 2
    for d0, d1 in ((BORD_B, FACADE), (FACADE, 20), (20, 29), (29, fin)):
        for u0, u1, c0, c1 in ((a, mi, 0, -.05), (mi, b, -.05, 0)):      # fil d'eau central
            u0, u1 = (u0 + .5 if d1 <= FACADE and u0 == a else u0), (u1 - .5 if d1 <= FACADE and u1 == b else u1)
            m.face([(u0, pente(d0) + c0, -d0), (u1, pente(d0) + c1, -d0), (u1, pente(d1) + c1, -d1), (u0, pente(d1) + c0, -d1)], PAVE, panneau=q)


def rive(ecart):
    """Ligne parallèle au pied des façades du virage, décalée de `ecart` mètres vers la rue : points (u, d)."""
    pts, coins = coins_virage()
    return [tuple(pts[i + 1] + coins[i] * ecart) for i in range(len(VIRAGE))]


def coins_virage():
    pts = np.array([(DROITE, 12.0), *VIRAGE], float)
    dire = np.diff(pts, axis=0)
    dire /= np.linalg.norm(dire, axis=1, keepdims=True)
    nor = np.stack((dire[:, 1], -dire[:, 0]), 1)                       # vers l'intérieur de la rue
    nor *= np.sign(nor @ np.array((0, -1.0)))[:, None]
    coins = []
    for i in range(1, len(pts)):
        n = nor[i - 1] + nor[min(i, len(nor) - 1)]
        coins.append(n / (n @ nor[i - 1]))
    return pts, coins


def virage(m):
    """Partie courbe à gauche : bandes parallèles au pied des façades."""
    pts, coins = coins_virage()
    p = m.ouvre(Repere((-42, HAUT, 6.5), **A_PLAT), 22, 19, 7, 'virage')
    bandes = ((0, FACADE - TROTTOIR_B, DALLE_B, HAUT), (FACADE - TROTTOIR_B, FACADE - BORD_B, GRANIT, HAUT), (FACADE - BORD_B, FACADE - CANIV_B, PAVE, FIL),
              (FACADE - CANIV_B, FACADE - CANIV_A, ENROBE, FIL + .03), (FACADE - CANIV_A, FACADE - BORD_A, PAVE, FIL), (FACADE - BORD_A, FACADE - TROTTOIR_A, GRANIT, HAUT),
              (FACADE - TROTTOIR_A, FACADE, DALLE, HAUT))
    for i in range(len(VIRAGE) - 1):
        A, B = pts[i + 1], pts[i + 2]
        for a, b, mat, h in bandes:
            q = [A + coins[i] * a, B + coins[i + 1] * a, B + coins[i + 1] * b, A + coins[i] * b]
            m.face([(x[0], h, -x[1]) for x in q], mat, panneau=p)
            if h == HAUT and mat is GRANIT:
                c = b if a < 5 else a
                f = [A + coins[i] * c, B + coins[i + 1] * c]
                s = [(f[0][0], h, -f[0][1]), (f[0][0], FIL - .02, -f[0][1]), (f[1][0], FIL - .02, -f[1][1]), (f[1][0], h, -f[1][1])]
                m.face(s[::-1] if a < 5 else s, GRANIT)


def bout(m):
    """Débouché de droite : chaussée transversale et petite place."""
    p = m.ouvre(Repere((DROITE, FIL, 10), **A_PLAT), FOND - DROITE, 42, 6, 'bout')
    plan(m, p, DROITE, FOND - 2.4, -10, 32, ENROBE, FIL + .02)
    plan(m, p, FOND - 2.4, FOND, -10, 32, DALLE_B, HAUT)
    m.face([(FOND - 2.4, FIL, 10), (FOND - 2.4, HAUT, 10), (FOND - 2.4, HAUT, -32), (FOND - 2.4, FIL, -32)], GRANIT)
    for d0, d1 in ((TROTTOIR_A, BORD_A), (0, TROTTOIR_A), (BORD_B, FACADE)):
        m.face([(DROITE, FIL, -d0), (DROITE, FIL, -d1), (DROITE, HAUT, -d1), (DROITE, HAUT, -d0)], GRANIT)


def sol(m):
    droit(m)
    virage(m)
    bout(m)
    # Seuil sous la vitrine : plus d'espace vide entre la salle et le trottoir.
    m.face([(-9, HAUT + .001, .3), (9, HAUT + .001, .3), (9, HAUT + .001, 0), (-9, HAUT + .001, 0)], GRANIT, nuance=.6)


__all__ = ['sol', 'SOL']
