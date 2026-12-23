"""Mobilier et arbres de la rue : lampadaire, lanternes murales, banc, potelets, corbeille, coffret, panneau sans texte, tilleuls."""
import math

import numpy as np

from rue_cases import DECOUPES
from rue_commun import LAMPE, SOL, Matiere, coins, peint
from rue_sol import FACADE, HAUT

FONTE = peint(0x20262A, .25)
ALU = peint(0x8C9196, .35)
LATTE = peint(0x6A5646, .14)
VERRE_LAMPE = peint(0xFFE9C8, 0, LAMPE)
ECORCE = Matiere('ecorce', 0x6E6353, 0, .02)

# Lanternes (u, v, d) : centre du verre des lampadaires ; pied sur le mur des appliques (le verre est à 62 cm, 13 cm plus haut).
LAMPADAIRES = ((3.35, 4.59, 2.72), (-16.8, 4.59, 2.72), (22.5, 4.59, 2.72))
APPLIQUES = ((-8.55, 4.35, FACADE), (9.9 + 5.9, 4.3, FACADE), (-24.5, 4.4, 10.55), (33.6, 4.3, FACADE))
RUELLE_LAMPE = (6.3, 4.35, 22.0)


def lanterne(m, r, v):
    """Lanterne à quatre pans : pied en v, 55 cm de haut."""
    c = lambda q, h: [(-q, h, q), (q, h, q), (q, h, -q), (-q, h, -q)]
    bas, haut, toit, som = c(.10, v + .06), c(.17, v + .42), c(.21, v + .43), c(.05, v + .60)
    for i in range(4):
        j = (i + 1) % 4
        m.face([r.p(*bas[i]), r.p(*bas[j]), r.p(*haut[j]), r.p(*haut[i])], VERRE_LAMPE)
        m.face([r.p(*toit[i]), r.p(*toit[j]), r.p(*som[j]), r.p(*som[i])], FONTE)
        a, b = np.array(bas[i]), np.array(haut[i])
        m.tube(r.p(*a), r.p(*b), .012, .012, 4, FONTE)
    m.tourne(r, [(.0, v - .02), (.06, v), (.12, v + .05), (.12, v + .07)], 8, FONTE)
    m.tourne(r, [(.035, v + .58), (.05, v + .62), (.012, v + .70), (0, v + .74)], 6, FONTE)


def lampadaire(m, u, d):
    r = SOL.dans(u, HAUT, -d)
    m.tourne(r, [(.17, 0), (.17, .10), (.13, .16), (.13, .55), (.10, .62), (.075, .75), (.06, 1.0), (.045, 2.6), (.055, 2.62), (.055, 2.70), (.04, 2.72), (.036, 4.0), (.05, 4.05), (.05, 4.12), (.03, 4.16), (.03, 4.36)], 12, FONTE)
    m.boite(r, -.30, .30, 3.72, 3.75, -.012, .012, FONTE)
    lanterne(m, r, 4.36)


def applique(m, u, v, d, lacet=0):
    """Lanterne sur console, accrochée à une façade."""
    r = SOL.dans(u, 0, -d, lacet)
    m.boite(r, -.05, .05, v - .75, v - .1, 0, .03, FONTE)
    pts = [(v - .68, .02), (v - .45, .28), (v - .22, .52), (v - .14, .62)]
    for (a, b), (c, e) in zip(pts, pts[1:]):
        m.tube(r.p(0, a, b), r.p(0, c, e), .016, .016, 6, FONTE)
    m.tube(r.p(0, v - .14, .0), r.p(0, v - .14, .62), .014, .014, 6, FONTE)
    lanterne(m, r.dans(0, 0, .62), v - .12)


def banc(m, u, d, lacet=0):
    """Banc public à lattes et pieds en fonte, dossier côté chaussée : on le voit de face depuis la salle."""
    r = SOL.dans(u, HAUT, -d, lacet)
    for x in (-.78, .78):
        for a, b in (((x, 0, .20), (x, .40, .17)), ((x, 0, -.24), (x, .42, -.17)), ((x, .40, .20), (x, .42, -.17)), ((x, .42, -.17), (x, .84, -.31))):
            m.tube(r.p(*a), r.p(*b), .024, .02, 6, FONTE)
        m.tube(r.p(x, .62, -.23), r.p(x, .62, .16), .018, .018, 6, FONTE)
        m.tube(r.p(x, .62, .16), r.p(x, .41, .18), .018, .018, 6, FONTE)
    for i, w in enumerate((.17, .075, -.02, -.115)):
        m.boite(r, -.92, .92, .425, .46, w - .04, w + .04, LATTE, 'dhgrf', nuance=m.g.uniform(.72, 1.15))
    f = r.dans(0, .45, -.18, 0, -18)
    for v in (.08, .19, .30):
        m.boite(f, -.92, .92, v, v + .085, -.03, .005, LATTE, 'dhgrbf', nuance=m.g.uniform(.72, 1.15))


def potelet(m, u, d):
    r = SOL.dans(u, HAUT, -d)
    m.tourne(r, [(.055, 0), (.055, .04), (.04, .06), (.04, .86)], 10, FONTE)
    m.tourne(r, [(.041, .86), (.041, .98)], 10, peint(0xD9D7D0, .2))
    m.tourne(r, [(.04, .98), (.04, 1.05), (.03, 1.09), (0, 1.11)], 10, FONTE)


def corbeille(m, u, d):
    r = SOL.dans(u, HAUT, -d)
    m.tourne(r, [(.05, 0), (.05, .22), (.20, .24), (.23, .82), (.25, .84), (.25, .88), (.20, .89)], 14, peint(0x454D4A, .15))
    m.tourne(r, [(.20, .89), (.19, .60)], 14, peint(0x101112))


def coffret(m, u, v, l, h, d=FACADE):
    m.boite(SOL.dans(0, HAUT, -d), u, u + l, v, v + h, 0, .06, peint(0xCFCBC0, .1), 'dghrb')


def panneau(m, dec, u, d):
    """Stationnement interdit : un disque sans texte, vu de dos ou de face selon le côté."""
    r = SOL.dans(u, HAUT, -d, -62)
    m.tube(r.p(0, 0, 0), r.p(0, 2.75, 0), .03, .03, 8, ALU, True)
    dec.panneau_decoupe(r, -.30, .30, 2.12, 2.72, .04, 'panneau', 1, 0xFFFFFF)


def tilleul(m, dec, u, d, graine, cartes=420, haut=7.6):
    """Tronc, charpentières et rameaux ; le feuillage est porté par des rameaux photographiés (rue_planches.py).

    Sert à la cuisson : son ombre reste sur le trottoir et les façades. tools/rue-sans-arbres.mjs le retire ensuite du fichier livré ; le jeu
    dessine ses platanes au même pied (js/ui/street-tree-shape.js, TREES : mêmes places, x = -u)."""
    g = np.random.default_rng(graine)
    pied = np.array((u, HAUT, -d))
    centre, rayon = pied + (0, haut * .635, 0), np.array((2.25, haut * .345, 2.05)) * (haut / 7.6)
    t = pied + (g.uniform(-.06, .06), 2.25, g.uniform(-.06, .06))
    m.tube(pied - (0, .05, 0), pied + (0, .22, 0), .185, .135, 12, ECORCE, tours=1)
    m.tube(pied + (0, .22, 0), t, .135, .11, 12, ECORCE, tours=1)
    bouts = []
    n = 7
    for i in range(n):
        a = math.tau * (i + g.uniform(-.25, .25)) / n
        el = g.uniform(.55, 1.05) if i else 1.45
        long = g.uniform(1.5, 2.1)
        p = t + (0, g.uniform(-.15, .35), 0)
        q = p + long * np.array((math.cos(a) * math.cos(el), math.sin(el), math.sin(a) * math.cos(el)))
        m.tube(p, (p + q) / 2 + (0, -.05, 0), .062, .045, 7, ECORCE)
        m.tube((p + q) / 2 + (0, -.05, 0), q, .045, .026, 6, ECORCE)
        for _ in range(4):
            b = p + (q - p) * g.uniform(.45, 1)
            v = g.normal(size=3) + (q - p) / long * 1.2 + (0, .25, 0)
            c = dans_couronne(b, b + v / np.linalg.norm(v) * g.uniform(.6, 1.15), centre, rayon)
            k = (b + c) / 2 + g.normal(size=3) * .05 - (0, .04, 0)          # légère courbure
            m.tube(b, k, .022, .015, 4, ECORCE)
            m.tube(k, c, .015, .007, 4, ECORCE)
            bouts.append((b, c))
    for b, c in bouts:      # aucune branche nue : deux rameaux à chaque extrémité, dans le prolongement
        v = (c - centre) / rayon
        for recul in (0, .28):
            carte(dec, g, c - (c - b) * recul + g.normal(size=3) * .05, v / max(np.linalg.norm(v), 1e-6), min(1.0, float(np.linalg.norm(v))), centre, rayon)
    for i in range(cartes):
        # Dans l'enveloppe, plutôt en périphérie ; un peu de vide entre les masses.
        v = g.normal(size=3)
        v /= np.linalg.norm(v)
        ray = g.uniform(.35, 1) ** .55
        bosse = 1 + .16 * math.sin(3 * math.atan2(v[2], v[0]) + graine) + .1 * math.sin(5 * v[1] + 2 * graine)
        p = centre + v * rayon * ray * bosse
        if p[1] < 2.35 + HAUT:
            p[1] = 2.35 + HAUT + g.uniform(0, .4)
        carte(dec, g, p, v, ray, centre, rayon)
    return centre, rayon


def dans_couronne(b, c, centre, rayon, part=.93):
    """Raccourcit la branche b-c pour que son bout reste sous le feuillage."""
    for _ in range(12):
        if np.linalg.norm((c - centre) / rayon) <= part:
            return c
        c = b + (c - b) * .86
    return c


def carte(dec, g, p, v, ray, centre, rayon):
    """Un rameau : rectangle orienté vers l'extérieur et un peu retombant, normales arrondies autour de la couronne."""
    axe = v * (.8, .35, .8) + (0, .15, 0) + g.normal(size=3) * .45
    axe /= np.linalg.norm(axe)
    cote = np.cross(axe, g.normal(size=3))
    cote /= np.linalg.norm(cote)
    t = g.uniform(.62, .95)
    a = p - axe * t * .5
    q = [a - cote * t / 2, a + cote * t / 2, a + cote * t / 2 + axe * t, a - cote * t / 2 + axe * t]
    x, y, l, h = DECOUPES['rameau-a' if g.random() < .5 else 'rameau-b']
    uv = coins(x, y, l, h)
    nor = []
    for k in q:
        s = (k - centre) / rayon
        nor.append(s / max(np.linalg.norm(s), 1e-6) * .85 + (0, .25, 0))
    vent = .25 + .75 * ray
    ombre = .42 + .58 * ray ** 2 * (.72 + .28 * (v[1] * .5 + .5))
    dec.lumieres[len(dec.f)] = (centre, rayon, ombre)
    jaune = g.uniform(0, 1) ** 3
    teinte = (int(0xC4 + 0x38 * jaune) << 16) | (int(0xC8 + 0x18 * jaune) << 8) | int(0xC0 - 0x30 * jaune)
    dec.face(q, Matiere('menuiseries', teinte, 0, vent, 'uni'), uv=uv, normales=nor, nuance=g.uniform(.85, 1.15))


def jardiniere(m, dec, g, u, v, w, l=.8):
    """Bac fleuri posé sur un appui ou un balcon : feuillage retombant et fleurs rouges ou roses."""
    r = SOL.dans(u, v, w)
    m.boite(r, -l / 2, l / 2, 0, .15, -.09, .09, peint(0x7A4A38, .05), 'dghrbf')
    x, y, a, b = DECOUPES['rameau-a']
    for i in range(int(l * 16)):
        fleur = i % 3 == 0
        t = g.uniform(.20, .30) if fleur else g.uniform(.26, .40)
        c = np.array((g.uniform(-l / 2, l / 2), .16 + (.12 if fleur else .05) + g.uniform(-.04, .06), g.uniform(-.03, .10)))
        f = r.dans(*c, lacet=g.uniform(-60, 60), tangage=g.uniform(-35, 25))
        teinte = int(g.choice((0xB0303A, 0xC4586A, 0xB8262C))) if fleur else 0xA9B48A
        k = g.uniform(0, .45)
        uv = coins(x + a * k, y + b * .1, a * .5, b * .5)
        dec.face([f.p(-t / 2, -t / 2), f.p(t / 2, -t / 2), f.p(t / 2, t / 2), f.p(-t / 2, t / 2)], Matiere('menuiseries', teinte, 0, .03, 'uni'), uv=uv, nuance=2.0 if fleur else 1.0)


# Trois feuilles isolées de la planche des découpes, en pixels : x, y, largeur, hauteur.
FEUILLES = ((386, 189, 31, 33), (320, 206, 20, 36), (430, 179, 23, 28))


def feuilles_mortes(dec, g):
    """Feuilles tombées : au pied des arbres, contre la bordure et dans le caniveau."""
    for i in range(170):
        pied = (-3.6, 12.4, -12.6)[i % 3] if i % 4 else g.uniform(-8, 8)
        u = pied + g.normal() * 1.6
        d, h = (g.uniform(1.0, 3.12), HAUT + .010) if i % 5 < 3 else (g.uniform(3.38, 3.60), -.150)
        t, an = g.uniform(.035, .055), g.uniform(0, math.tau)
        c, s = math.cos(an) * t, math.sin(an) * t
        x, y, a, b = FEUILLES[i % 3]
        k = b / a
        coin = lambda i, j: (u + i * c - j * k * s, h + g.uniform(0, .016), -d - i * s - j * k * c)
        dec.face([coin(-1, -1), coin(1, -1), coin(1, 1), coin(-1, 1)], Matiere('menuiseries', int(g.choice((0xE0B468, 0xC08C50, 0xB9A25C, 0x9C6A3C))), 0, 0, 'uni'), uv=coins(x, y, a, b), nuance=g.uniform(1.3, 2.2))


def verres():
    """Centre de chaque lanterne et force relative : (point (u, v, w), force)."""
    return [*(((u, v, -d), 1.0) for u, v, d in LAMPADAIRES), *(((u, v + .13, .62 - d), .62) for u, v, d in APPLIQUES), ((RUELLE_LAMPE[0], RUELLE_LAMPE[1], -RUELLE_LAMPE[2]), .55)]


def mobilier(m, dec):
    dec.lumieres = {}
    for u, _, d in LAMPADAIRES:
        lampadaire(m, u, d)
    applique(m, -8.55, 4.35, FACADE), applique(m, 15.8, 4.3, FACADE), applique(m, 33.6, 4.3, FACADE), applique(m, -24.5, 4.4, 10.55, 20)
    r = SOL.dans(5.7, 0, -22.0, 90)
    m.tube(r.p(0, 4.1, 0), r.p(0, 4.16, .6), .016, .016, 6, FONTE)
    lanterne(m, r.dans(0, 0, .6), 4.1)
    banc(m, .55, 2.62), banc(m, -9.4, 2.6)
    for u in (2.0, 5.9, 7.3, 8.7, -5.2, -6.6, -8.0, 10.1):
        potelet(m, u, 2.98)
    for u in (1.9, 5.9, 11.3, 12.7, 14.1):
        potelet(m, u, FACADE - 2.28)
    corbeille(m, 4.35, 2.66)
    panneau(m, dec, 6.35, 2.9), panneau(m, dec, -15.9, FACADE - 2.2)
    coffret(m, -12.1, .55, .42, .62), coffret(m, 19.6, .5, .5, .7), coffret(m, 3.45 - 4.5 + .02, 1.0, .3, .42)
    tilleul(m, dec, -3.6, 2.48, 3, 470), tilleul(m, dec, 12.4, 2.48, 8, 300, 7.2), tilleul(m, dec, -12.6, 2.48, 5, 300, 7.0)
    g = np.random.default_rng(31)
    for u, v, w, l in ((-.55, 3.99, -FACADE + .5, 1.1), (1.75, 3.99, -FACADE + .5, 1.1), (-8.45, 4.05, -FACADE + .0, .85), (-6.0, 4.05, -FACADE + .0, .85), (11.65, 3.98, -FACADE + .0, .8)):
        jardiniere(m, dec, g, u, v, w, l)
    feuilles_mortes(dec, g)
    for u, d, k in ((47.0, 21.0, 12), (47.2, 3.0, 13)):
        tilleul(m, dec, u, d, k, 110, 8.4)
